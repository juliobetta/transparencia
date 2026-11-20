import { fmtCurrency, fmtDate } from "@transparencia/ui";
import type { ContratosTceViewModel } from "@/app/[portalSlug]/licitacoes/view-model-tce";
import {
  rotuloModalidade,
  rotuloSituacaoCompra,
} from "@/lib/rotulos-contratacao";
import { SectionWithHeader } from "./section-with-header";

export interface LicitacoesPncpSectionProps {
  pncp: ContratosTceViewModel["pncp"];
  semCompras: boolean;
  selectedYear: number;
}

const SEM_VALOR = "—";

/** Compras do PNCP: fonte própria, em lista separada do Tribunal de Contas, sem total conjunto. */
export function LicitacoesPncpSection({
  pncp,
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
          <div className="overflow-x-auto">
            <table>
              <thead>
                <tr>
                  <th>Compra</th>
                  <th>Modalidade</th>
                  <th>Situação</th>
                  <th>Publicação</th>
                  <th className="text-right">Valor estimado</th>
                  <th className="text-right">Valor homologado</th>
                </tr>
              </thead>
              <tbody>
                {pncp.compras.map((compra) => (
                  <tr key={compra.numeroControlePncp}>
                    <td>
                      <span className="flex flex-col">
                        <span>
                          {compra.linkSistemaOrigem ? (
                            <a
                              href={compra.linkSistemaOrigem}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              {compra.numeroCompra ?? compra.numeroControlePncp}
                            </a>
                          ) : (
                            (compra.numeroCompra ?? compra.numeroControlePncp)
                          )}
                        </span>
                        {compra.objeto && (
                          <span className="caption">{compra.objeto}</span>
                        )}
                      </span>
                    </td>
                    <td>{rotuloModalidade(compra.modalidade)}</td>
                    <td>{rotuloSituacaoCompra(compra.situacaoCompra)}</td>
                    <td>
                      {compra.dataPublicacao
                        ? fmtDate(compra.dataPublicacao)
                        : SEM_VALOR}
                    </td>
                    <td className="numeric text-right">
                      {compra.valorEstimado === null
                        ? SEM_VALOR
                        : fmtCurrency(compra.valorEstimado)}
                    </td>
                    <td className="numeric text-right">
                      {compra.valorHomologado === null
                        ? SEM_VALOR
                        : fmtCurrency(compra.valorHomologado)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
