import { fmtCurrency } from "@transparencia/ui";
import Link from "next/link";
import type { ContratosTceViewModel } from "@/app/[portalSlug]/licitacoes/view-model-tce";
import { TEXTOS_SEM_DADO_NO_ANO } from "@/lib/ano-padrao-secao";
import { ComprasPncpTable, LINK_GERAL_PNCP } from "./compras-pncp-table";
import { SectionWithHeader } from "./section-with-header";

export interface LicitacoesPncpSectionProps {
  pncp: ContratosTceViewModel["pncp"];
  compras: ContratosTceViewModel["comprasPncp"];
  semCompras: boolean;
  selectedYear: number;
  portalSlug?: string;
  ultimoAnoComCompras?: number | null;
}

const SEM_VALOR = "—";

function LinkPncp({ children }: { children: string }) {
  return (
    <a href={LINK_GERAL_PNCP} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

/** Compras do PNCP: fonte própria, em lista separada do Tribunal de Contas, sem total conjunto. */
export function LicitacoesPncpSection({
  pncp,
  compras,
  semCompras,
  selectedYear,
  portalSlug,
  ultimoAnoComCompras = null,
}: LicitacoesPncpSectionProps) {
  const outroAnoComCompras = semCompras && ultimoAnoComCompras !== null;
  const nenhumaCompra = semCompras && ultimoAnoComCompras === null;
  return (
    <SectionWithHeader
      id="compras-pncp"
      title="Quais compras a Prefeitura publicou no Portal Nacional de Contratações Públicas (PNCP)?"
      description={`Fonte própria, separada do Tribunal de Contas: as duas listas não são somadas nem comparadas. Dados declarados pela Prefeitura em ${selectedYear}.`}
    >
      {pncp === null && (
        <p className="caption">
          {SEM_VALOR} Não conseguimos carregar as compras do portal nacional
          agora.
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
          <p>
            Não encontramos compras desta Prefeitura no Portal Nacional de
            Contratações Públicas (PNCP).
          </p>
          <p>
            <LinkPncp>Consultar no PNCP</LinkPncp>
          </p>
        </div>
      )}
      {pncp && !semCompras && (
        <div className="space-y-2">
          <p className="caption">
            {pncp.totais.quantidadeCompras} compra(s) · valor estimado{" "}
            {fmtCurrency(pncp.totais.valorEstimado)}
          </p>
          {pncp.comprasTruncadas && (
            <p className="caption" data-testid="aviso-lista-compras">
              Mostrando {pncp.compras.length} de {pncp.totais.quantidadeCompras}{" "}
              compras (as primeiras da lista); o total cobre todas.
            </p>
          )}
          <ComprasPncpTable compras={compras} />
          <p className="caption">
            Abertura das propostas é quando começa a disputa. Dispensas e
            inexigibilidades não têm disputa, e por isso mostramos a data em que
            a compra foi publicada.
          </p>
          <p className="caption">
            Dados declarados pela Prefeitura no Portal Nacional de Contratações
            Públicas (PNCP); este site não os confere.{" "}
            <LinkPncp>Consultar no PNCP</LinkPncp>
          </p>
        </div>
      )}
    </SectionWithHeader>
  );
}
