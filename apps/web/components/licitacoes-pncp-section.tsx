import { fmtCurrency } from "@transparencia/ui";
import type { ContratosTceViewModel } from "@/app/[portalSlug]/licitacoes/view-model-tce";
import { ComprasPncpTable } from "./compras-pncp-table";
import { SectionWithHeader } from "./section-with-header";

export interface LicitacoesPncpSectionProps {
  pncp: ContratosTceViewModel["pncp"];
  compras: ContratosTceViewModel["comprasPncp"];
  semCompras: boolean;
  selectedYear: number;
}

const SEM_VALOR = "—";

/** Compras do PNCP: fonte própria, em lista separada do Tribunal de Contas, sem total conjunto. */
export function LicitacoesPncpSection({
  pncp,
  compras,
  semCompras,
  selectedYear,
}: LicitacoesPncpSectionProps) {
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
      {semCompras && (
        <p className="caption">
          {SEM_VALOR} Nenhuma compra publicada no portal nacional para esta
          cidade neste ano.
        </p>
      )}
      {pncp && !semCompras && (
        <div className="space-y-2">
          <p className="caption">
            {pncp.totais.quantidadeCompras} compra(s) · valor estimado{" "}
            {fmtCurrency(pncp.totais.valorEstimado)}
          </p>
          <ComprasPncpTable compras={compras} />
          {pncp.comprasTruncadas && (
            <p className="caption">
              Lista parcial: mostramos as primeiras compras, e o total cobre
              todas.
            </p>
          )}
        </div>
      )}
    </SectionWithHeader>
  );
}
