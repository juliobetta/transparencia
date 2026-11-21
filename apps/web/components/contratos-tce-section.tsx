import {
  AlertBox,
  fmtCurrency,
  Indicator,
  IndicatorPanel,
} from "@transparencia/ui";
import type { ContratosTceViewModel } from "@/app/[portalSlug]/licitacoes/view-model-tce";
import { urlLegislacao } from "@/lib/constants/legislacao";
import { ContratosTceTable } from "./contratos-tce-table";
import { DetalhesRecolhiveis } from "./detalhes-recolhiveis";
import { LeiLink } from "./lei-e-fonte";
import { LicitacoesTceTable } from "./licitacoes-tce-table";
import { SectionWithHeader } from "./section-with-header";

export interface ContratosTceSectionProps {
  viewModel: ContratosTceViewModel;
}

const SEM_VALOR = "—";

/** Contratos e licitações que a Prefeitura declara ao Tribunal de Contas do Estado, só o que o db entrega. */
export function ContratosTceSection({ viewModel }: ContratosTceSectionProps) {
  const {
    selectedYear,
    doisTotais,
    tce,
    semContratos,
    semLicitacoes,
    completudeParcial,
  } = viewModel;
  const { totais, completude } = tce;

  return (
    <SectionWithHeader
      id="contratos-tce"
      title="Quais contratos e licitações a Prefeitura declarou ao Tribunal de Contas do Estado?"
      description={`Dados declarados pela própria Prefeitura ao Tribunal de Contas do Estado em ${selectedYear}. Este site mostra o que foi declarado, sem conferir.`}
    >
      <div className="space-y-6">
        <IndicatorPanel>
          <Indicator
            label="Contratos declarados"
            value={semContratos ? SEM_VALOR : totais.quantidadeContratos}
            note={
              semContratos ? "Nenhum contrato declarado neste ano." : undefined
            }
          />
          <Indicator
            label="Valor pago nos contratos"
            value={semContratos ? SEM_VALOR : fmtCurrency(totais.pagoContrato)}
            note={
              semContratos
                ? "Sem contratos neste ano."
                : "Soma do que a Prefeitura declarou ter pago."
            }
          />
          {doisTotais && (
            <Indicator
              label="Valor pago, sem os contratos em conferência"
              value={fmtCurrency(totais.pagoContratoSemConferir)}
              note={
                totais.quantidadeValorAConferir === 1
                  ? "Deixa de fora 1 contrato com valor em conferência."
                  : `Deixa de fora ${totais.quantidadeValorAConferir} contratos com valor em conferência.`
              }
            />
          )}
          <Indicator
            label="Licitações declaradas"
            value={semLicitacoes ? SEM_VALOR : totais.quantidadeLicitacoes}
            note={
              semLicitacoes
                ? "Nenhuma licitação declarada neste ano."
                : `Valor estimado antes das licitações: ${fmtCurrency(totais.valorEstimadoLicitacoes)}, sem as de orçamento sigiloso.`
            }
          />
        </IndicatorPanel>

        {doisTotais && (
          <AlertBox type="info" title="Valores em conferência">
            Alguns valores pagos estão muito acima do valor do contrato. Isso
            não indica irregularidade: é um sinal para conferir o registro.
            Mostramos o total com e sem eles para você comparar.
            <DetalhesRecolhiveis>
              <ul>
                {viewModel.contratosEmConferencia.map((contrato) => (
                  <li key={contrato.idRegistro}>
                    Contrato {contrato.numeroExibicao}: valor do contrato{" "}
                    {fmtCurrency(contrato.valorContrato)}, pago{" "}
                    {fmtCurrency(contrato.pagoContrato)}
                  </li>
                ))}
              </ul>
            </DetalhesRecolhiveis>
          </AlertBox>
        )}

        {totais.quantidadeLicitacoesSigilosas > 0 && (
          <AlertBox type="info" title="Orçamento sigiloso">
            {totais.quantidadeLicitacoesSigilosas === 1
              ? "1 licitação com orçamento sigiloso"
              : `${totais.quantidadeLicitacoesSigilosas} licitações com orçamento sigiloso`}
            , valor não exibido. A lei permite, desde que justificado, que o
            valor estimado fique em sigilo{" "}
            <span className="whitespace-nowrap">
              (
              <LeiLink
                label="Lei 14.133/2021, art. 24"
                url={urlLegislacao("lei14133", "art24")}
              />
              ).
            </span>
          </AlertBox>
        )}

        {completudeParcial && (
          <AlertBox type="info" title="A lista pode estar incompleta">
            Neste ano, menos órgãos e fundos da Prefeitura enviaram contratos do
            que licitações, então pode faltar contrato nesta lista. Isto é uma
            estimativa.
            <DetalhesRecolhiveis>
              <p>{completude.explicacao}</p>
              <ul>
                {completude.anos.map((item) => (
                  <li key={item.ano}>
                    {item.ano}: {item.unidadesContratos} órgão(s) ou fundo(s)
                    com contratos e {item.unidadesLicitacoes} com licitações
                  </li>
                ))}
              </ul>
            </DetalhesRecolhiveis>
          </AlertBox>
        )}

        {!semContratos && (
          <div className="space-y-2">
            <h3>Contratos</h3>
            <ContratosTceTable contratos={viewModel.contratos} />
            {tce.contratosTruncados && (
              <p className="caption">
                Lista parcial: mostramos os primeiros contratos, e os totais
                cobrem todos.
              </p>
            )}
          </div>
        )}

        {!semLicitacoes && (
          <div className="space-y-2">
            <h3>Licitações</h3>
            <LicitacoesTceTable licitacoes={viewModel.licitacoes} />
            {tce.licitacoesTruncadas && (
              <p className="caption">
                Lista parcial: mostramos as primeiras licitações, e o total
                cobre todas.
              </p>
            )}
          </div>
        )}
      </div>
    </SectionWithHeader>
  );
}
