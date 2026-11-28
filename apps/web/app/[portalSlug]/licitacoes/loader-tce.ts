import {
  type CompraPncpDTO,
  type ComprasPncpDTO,
  type ContratosLicitacoesTceDTO,
  getComprasPncp,
  getContratosLicitacoesTce,
  getOpcoesFiltroComprasPncp,
  getPrimeiroAnoComprasPncp,
  type OpcoesFiltroComprasPncpDTO,
} from "@transparencia/db";
import { createCachedDataLoader } from "@/lib/cache";
import {
  type ComprasPncpFiltros,
  type ComprasPncpSearchParams,
  PURCHASES_PER_PAGE,
  parseComprasPncpFiltros,
} from "@/lib/compras-pncp-filtros";
import { getPostHogServer } from "@/posthog-server";
import { type LicitacoesSearchParams, parseLicitacoesContext } from "./loader";

/** Os contratos do Tribunal de Contas mostram até este número de linhas; os totais cobrem todos. */
export const LIMITE_LISTA_FONTE = 100;

export interface RawContratosTceData {
  portalSlug: string;
  selectedYear: number;
  /** Nulo quando a consulta falhou: a página vira a página neutra. */
  tce: ContratosLicitacoesTceDTO | null;
  /** Nulo quando a consulta falhou: a lista do PNCP mostra a causa e o TCE segue. */
  pncp: ComprasPncpDTO | null;
  /** Filtros e página lidos da URL; a lista do PNCP foi consultada com eles. */
  filtrosPncp: ComprasPncpFiltros;
  /** Primeiro ano com compras no PNCP, para o aviso de cobertura; nulo se a consulta falhou ou não há compras. */
  primeiroAnoPncp: number | null;
  /** Modalidades e situações existentes no ano, para os filtros. */
  opcoesFiltroPncp: OpcoesFiltroComprasPncpDTO;
  /** Compra pedida por `?compra=` (deep link do Radar), mesmo fora da página atual; nula sem o parâmetro ou se não existe. */
  compraEmDestaque: CompraPncpDTO | null;
  /** `?compra=` veio na URL e a consulta não achou a compra; a tela avisa e limpa o parâmetro. */
  compraNaoEncontrada: boolean;
}

// Cache por consulta: a falha é lançada (não é cacheada) e tratada fora do cache.
const loadTceCached = createCachedDataLoader(
  getContratosLicitacoesTce,
  "licitacoes-tce",
);
const loadPncpCached = createCachedDataLoader(
  getComprasPncp,
  "licitacoes-pncp",
);

const loadPrimeiroAnoCached = createCachedDataLoader(
  getPrimeiroAnoComprasPncp,
  "licitacoes-pncp-primeiro-ano",
);
const loadOpcoesCached = createCachedDataLoader(
  getOpcoesFiltroComprasPncp,
  "licitacoes-pncp-opcoes",
);

const SEM_OPCOES: OpcoesFiltroComprasPncpDTO = {
  modalidades: [],
  situacoes: [],
};

const reportFailure =
  (route: string) =>
  (erro: unknown): null => {
    getPostHogServer()?.captureException(erro as Error, undefined, { route });
    return null;
  };

export async function loadContratosTceData(
  portalSlug: string,
  searchParams: LicitacoesSearchParams &
    ComprasPncpSearchParams & { compra?: string | string[] },
): Promise<RawContratosTceData> {
  const tenantSlug = portalSlug.trim();
  const { selectedYear } = parseLicitacoesContext(searchParams);
  const filtrosPncp = parseComprasPncpFiltros(searchParams);
  const purchaseFromUrl = Array.isArray(searchParams.compra)
    ? searchParams.compra[0]
    : searchParams.compra;
  const highlightedControlNumber = purchaseFromUrl?.trim() || undefined;
  const queryPage = (pagina: number) =>
    loadPncpCached({
      portalSlug: tenantSlug,
      ano: selectedYear,
      limit: PURCHASES_PER_PAGE,
      offset: (pagina - 1) * PURCHASES_PER_PAGE,
      busca: filtrosPncp.busca,
      modalidade: filtrosPncp.modalidade,
      situacao: filtrosPncp.situacao,
      valorMinimo: filtrosPncp.valorMinimo,
      valorMaximo: filtrosPncp.valorMaximo,
    });
  const [tce, requestedPncp, primeiroAnoPncp, opcoesFiltroPncp, destaque] =
    await Promise.all([
      loadTceCached({
        portalSlug: tenantSlug,
        ano: selectedYear,
        limit: LIMITE_LISTA_FONTE,
      }).catch(reportFailure("licitacoes:tce")),
      queryPage(filtrosPncp.pagina).catch(reportFailure("licitacoes:pncp")),
      loadPrimeiroAnoCached(tenantSlug).catch(
        reportFailure("licitacoes:pncp-primeiro-ano"),
      ),
      loadOpcoesCached(tenantSlug, selectedYear).catch(
        reportFailure("licitacoes:pncp-opcoes"),
      ),
      highlightedControlNumber
        ? loadPncpCached({
            portalSlug: tenantSlug,
            numeroControlePncp: highlightedControlNumber,
            limit: 1,
          }).catch(reportFailure("licitacoes:pncp-compra"))
        : Promise.resolve(null),
    ]);
  // Página além do fim (URL antiga ou filtro novo): mostra a última página que existe, nunca "nenhuma compra".
  const pageCount = Math.ceil(
    (requestedPncp?.totais.quantidadeCompras ?? 0) / PURCHASES_PER_PAGE,
  );
  const pastTheEnd =
    requestedPncp !== null &&
    requestedPncp.compras.length === 0 &&
    pageCount > 0 &&
    filtrosPncp.pagina > pageCount;
  const pncp = pastTheEnd
    ? await queryPage(pageCount).catch(reportFailure("licitacoes:pncp"))
    : requestedPncp;
  return {
    portalSlug: tenantSlug,
    selectedYear,
    tce,
    pncp,
    filtrosPncp: pastTheEnd
      ? { ...filtrosPncp, pagina: pageCount }
      : filtrosPncp,
    primeiroAnoPncp,
    opcoesFiltroPncp: opcoesFiltroPncp ?? SEM_OPCOES,
    compraEmDestaque: destaque?.compras[0] ?? null,
    compraNaoEncontrada:
      highlightedControlNumber !== undefined &&
      destaque !== null &&
      destaque.compras.length === 0,
  };
}
