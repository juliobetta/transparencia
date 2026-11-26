import {
  AlertBox,
  fmtCompact,
  fmtCurrency,
  fmtNumber,
  Indicator,
  IndicatorPanel,
} from "@transparencia/ui";
import type { ContratosTceViewModel } from "@/app/[portalSlug]/licitacoes/view-model-tce";
import { urlLegislacao } from "@/lib/constants/legislacao";
import { ContratosTceTable } from "./contratos-tce-table";
import { DetalhesRecolhiveis } from "./detalhes-recolhiveis";
import { HeroDoisValores } from "./hero-dois-valores";
import { LeiLink } from "./lei-e-fonte";
import { LicitacoesTceTable } from "./licitacoes-tce-table";
import { SectionWithHeader } from "./section-with-header";

export interface ContratosTceSectionProps {
  viewModel: ContratosTceViewModel;
}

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
        <HeroDoisValores
          primeiro={{
            testId: "tce-destaque-licitacoes",
            pergunta: `Quantas licitações a Prefeitura declarou em ${selectedYear}?`,
            valor: semLicitacoes
              ? undefined
              : fmtNumber(totais.quantidadeLicitacoes),
            legenda: semLicitacoes
              ? `Nenhuma licitação declarada em ${selectedYear}.`
              : `Valor estimado antes das licitações: ${fmtCompact(totais.valorEstimadoLicitacoes)}, sem as de orçamento sigiloso.`,
          }}
          segundo={{
            testId: "tce-destaque-pago",
            pergunta: `Quanto a Prefeitura declarou ter pago em contratos em ${selectedYear}?`,
            valor: semContratos ? undefined : fmtCompact(totais.pagoContrato),
            legenda: semContratos
              ? `Nenhum contrato declarado em ${selectedYear}.`
              : "Soma do que a Prefeitura declarou ter pago.",
          }}
        />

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

        {!semLicitacoes && (
          <div className="space-y-2">
            <h3>Licitações</h3>
            {tce.licitacoesTruncadas && (
              <p className="caption" data-testid="aviso-lista-licitacoes">
                Mostrando {tce.licitacoes.length} de{" "}
                {totais.quantidadeLicitacoes} licitações (as primeiras da
                lista); os totais cobrem todas.
              </p>
            )}
            <LicitacoesTceTable licitacoes={viewModel.licitacoes} />
          </div>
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
