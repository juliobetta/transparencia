import { AlertBox, fmtNumber } from "@transparencia/ui";
import Link from "next/link";
import type { ContratosTceViewModel } from "@/app/[portalSlug]/licitacoes/view-model-tce";
import { TEXTOS_SEM_DADO_NO_ANO } from "@/lib/ano-padrao-secao";
import { PNCP_SEARCH_URL } from "./compra-pncp-modal";
import { ComprasPncpErro } from "./compras-pncp-erro";
import { ComprasPncpLista } from "./compras-pncp-lista";
import { SectionWithHeader } from "./section-with-header";

export interface LicitacoesPncpSectionProps {
  pncp: ContratosTceViewModel["pncp"];
  compras: ContratosTceViewModel["comprasPncp"];
  semCompras: boolean;
  selectedYear: number;
  portalSlug?: string;
  ultimoAnoComCompras?: number | null;
  /** Primeiro ano da série e compra do deep link. */
  primeiroAno: number | null;
  compraEmDestaque: ContratosTceViewModel["compraEmDestaque"];
  compraNaoEncontrada?: boolean;
}

function LinkPncp({ children }: { children: string }) {
  return (
    <a href={PNCP_SEARCH_URL} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

const TEXTO_SEM_COMPRAS_COMPRASGOV =
  "Não encontramos compras da Prefeitura nem de órgãos municipais publicadas pelo ComprasGov neste período.";

/** Compras do PNCP: fonte própria, em lista separada do Tribunal de Contas, sem total conjunto. */
export function LicitacoesPncpSection({
  pncp,
  compras,
  semCompras,
  selectedYear,
  portalSlug,
  ultimoAnoComCompras = null,
  primeiroAno,
  compraEmDestaque,
  compraNaoEncontrada = false,
}: LicitacoesPncpSectionProps) {
  const semComprasNoAno = semCompras;
  const outroAnoComCompras = semComprasNoAno && ultimoAnoComCompras !== null;
  const nenhumaCompra = semComprasNoAno && ultimoAnoComCompras === null;
  const somenteComprasgov = pncp?.coberturaCompras === "somente_comprasgov";
  const avisoCoberturaCompras = pncp?.avisoCoberturaCompras ?? null;
  const descricao = somenteComprasgov
    ? `Compras que órgãos municipais (Prefeitura, fundos, autarquias e Câmara) publicaram pelo ComprasGov, o sistema de compras do governo federal, em ${selectedYear}. Fonte própria, separada do Tribunal de Contas: as duas listas não são somadas nem comparadas.`
    : `Fonte própria, separada do Tribunal de Contas: as duas listas não são somadas nem comparadas. Dados declarados pela Prefeitura em ${selectedYear}.`;
  return (
    <SectionWithHeader
      id="compras-pncp"
      title="Quais compras a Prefeitura publicou no Portal Nacional de Contratações Públicas (PNCP)?"
      description={descricao}
    >
      {pncp === null && <ComprasPncpErro />}
      {somenteComprasgov && avisoCoberturaCompras !== null && (
        <AlertBox type="info" title="Esta lista pode estar incompleta">
          <p data-testid="aviso-somente-comprasgov">{avisoCoberturaCompras}</p>
        </AlertBox>
      )}
      {primeiroAno !== null && !somenteComprasgov && (
        <p className="caption" data-testid="aviso-cobertura-pncp">
          Esta lista começa em {primeiroAno}, o primeiro ano em que encontramos
          compras desta Prefeitura no PNCP. Compras de anos anteriores não
          aparecem aqui.
        </p>
      )}
      {outroAnoComCompras && (
        <div className="space-y-1">
          <p>
            Não há compras desta Prefeitura em {selectedYear} no Portal Nacional
            de Contratações Públicas (PNCP).
          </p>
          <p>
            <Link
              href={`/${portalSlug ?? ""}/licitacoes?ano=${ultimoAnoComCompras}#compras-pncp`}
            >
              {TEXTOS_SEM_DADO_NO_ANO.verUltimoAno(ultimoAnoComCompras)}
            </Link>
          </p>
        </div>
      )}
      {nenhumaCompra && (
        <div className="space-y-1">
          <p data-testid="sem-compras-nenhum-ano">
            {somenteComprasgov
              ? TEXTO_SEM_COMPRAS_COMPRASGOV
              : "Não encontramos compras desta Prefeitura no Portal Nacional de Contratações Públicas (PNCP)."}
          </p>
          <p>
            <LinkPncp>Consultar no PNCP</LinkPncp>
          </p>
        </div>
      )}
      {pncp && !semComprasNoAno && (
        <div className="space-y-2">
          {pncp.comprasTruncadas && (
            <p className="caption" data-testid="aviso-lista-compras-cortada">
              Esta lista mostra as {fmtNumber(compras.length)} compras mais
              recentes de {selectedYear}. No ano há{" "}
              {fmtNumber(pncp.totais.quantidadeCompras)} compras; para ver as
              demais, consulte o PNCP.
            </p>
          )}
          <ComprasPncpLista
            compras={compras}
            compraEmDestaque={compraEmDestaque}
            compraNaoEncontrada={compraNaoEncontrada}
          />
          <p className="caption">
            A busca por fornecedor só encontra compras já homologadas, isto é,
            com resultado aprovado e vencedor registrado.
          </p>
          <p className="caption">
            Abertura das propostas é quando começa a disputa. Dispensas e
            inexigibilidades não têm disputa, e por isso mostramos a data em que
            a compra foi publicada.
          </p>
          {pncp.coberturaCompras === "pncp_completo" &&
            avisoCoberturaCompras !== null && (
              <p
                className="caption"
                data-testid="aviso-compras-pncp-e-comprasgov"
              >
                {avisoCoberturaCompras}
              </p>
            )}
          <p className="caption" data-testid="rodape-fonte-compras">
            {somenteComprasgov
              ? "Dados publicados pelos órgãos municipais no ComprasGov, que os envia ao Portal Nacional de Contratações Públicas (PNCP); este site não os confere. "
              : "Dados declarados pela Prefeitura no Portal Nacional de Contratações Públicas (PNCP); este site não os confere. "}
            <LinkPncp>Consultar no PNCP</LinkPncp>
          </p>
        </div>
      )}
    </SectionWithHeader>
  );
}
