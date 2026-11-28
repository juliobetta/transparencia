import {
  AlertBox,
  fmtCompact,
  fmtCurrency,
  Indicator,
  IndicatorPanel,
} from "@transparencia/ui";
import type { ContratosTceViewModel } from "@/app/[portalSlug]/licitacoes/view-model-tce";
import { ContratosTceTable } from "./contratos-tce-table";
import { DetalhesRecolhiveis } from "./detalhes-recolhiveis";
import { SectionWithHeader } from "./section-with-header";

export interface ContratosTceSectionProps {
  viewModel: ContratosTceViewModel;
}

/** Contratos que a Prefeitura declara ao Tribunal de Contas do Estado, só o que o db entrega. */
export function ContratosTceSection({ viewModel }: ContratosTceSectionProps) {
  const { selectedYear, doisTotais, tce, semContratos, completudeParcial } =
    viewModel;
  const { totais, completude } = tce;

  return (
    <SectionWithHeader
      id="contratos-tce"
      title="Quais contratos a Prefeitura declarou ao Tribunal de Contas do Estado?"
      description={`Dados declarados pela própria Prefeitura ao Tribunal de Contas do Estado em ${selectedYear}. Este site mostra o que foi declarado, sem conferir.`}
    >
      <div className="space-y-6">
        <IndicatorPanel>
          <Indicator
            label={`Quanto a Prefeitura declarou ter pago em contratos em ${selectedYear}?`}
            value={semContratos ? "—" : fmtCompact(totais.pagoContrato)}
            note={
              semContratos
                ? `Nenhum contrato declarado em ${selectedYear}.`
                : "Soma do que a Prefeitura declarou ter pago."
            }
            data-testid="tce-destaque-pago"
          />
        </IndicatorPanel>

        {doisTotais && (
          <IndicatorPanel>
            <Indicator
              label="Valor pago, sem os contratos em conferência"
              value={fmtCurrency(totais.pagoContratoSemConferir)}
              note={
                totais.quantidadeValorAConferir === 1
                  ? "Deixa de fora 1 contrato com valor em conferência."
                  : `Deixa de fora ${totais.quantidadeValorAConferir} contratos com valor em conferência.`
              }
            />
          </IndicatorPanel>
        )}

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
            {tce.contratosTruncados && (
              <p className="caption" data-testid="aviso-lista-contratos">
                Mostrando {tce.contratos.length} de {totais.quantidadeContratos}{" "}
                contratos (os primeiros da lista); os totais cobrem todos.
              </p>
            )}
            <ContratosTceTable contratos={viewModel.contratos} />
          </div>
        )}
      </div>
    </SectionWithHeader>
  );
}
