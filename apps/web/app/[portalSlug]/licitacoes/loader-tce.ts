import {
  type ComprasPncpDTO,
  type ContratosLicitacoesTceDTO,
  getComprasPncp,
  getContratosLicitacoesTce,
} from "@transparencia/db";
import { createCachedDataLoader } from "@/lib/cache";
import { getPostHogServer } from "@/posthog-server";
import { type LicitacoesSearchParams, parseLicitacoesContext } from "./loader";

/** Cada lista mostra até este número de linhas; os totais cobrem todas. */
export const LIMITE_LISTA_FONTE = 100;

export interface RawContratosTceData {
  portalSlug: string;
  selectedYear: number;
  /** Nulo quando a consulta falhou: a página vira a página neutra. */
  tce: ContratosLicitacoesTceDTO | null;
  /** Nulo quando a consulta falhou: a lista do PNCP mostra a causa e o TCE segue. */
  pncp: ComprasPncpDTO | null;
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

const reportFailure =
  (route: string) =>
  (erro: unknown): null => {
    getPostHogServer()?.captureException(erro as Error, undefined, { route });
    return null;
  };

export async function loadContratosTceData(
  portalSlug: string,
  searchParams: LicitacoesSearchParams,
): Promise<RawContratosTceData> {
  const tenantSlug = portalSlug.trim();
  const { selectedYear } = parseLicitacoesContext(searchParams);
  const params = {
    portalSlug: tenantSlug,
    ano: selectedYear,
    limit: LIMITE_LISTA_FONTE,
  };
  const [tce, pncp] = await Promise.all([
    loadTceCached(params).catch(reportFailure("licitacoes:tce")),
    loadPncpCached(params).catch(reportFailure("licitacoes:pncp")),
  ]);
  return { portalSlug: tenantSlug, selectedYear, tce, pncp };
}
