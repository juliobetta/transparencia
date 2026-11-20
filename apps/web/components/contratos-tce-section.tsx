import {
  AlertBox,
  Badge,
  fmtCurrency,
  fmtDate,
  Indicator,
  IndicatorPanel,
} from "@transparencia/ui";
import type { ContratosTceViewModel } from "@/app/[portalSlug]/licitacoes/view-model-tce";
import {
  rotuloModalidade,
  rotuloTipoContrato,
} from "@/lib/rotulos-contratacao";
import { SectionWithHeader } from "./section-with-header";

export interface ContratosTceSectionProps {
  viewModel: ContratosTceViewModel;
}

const SEM_VALOR = "—";

function Fornecedor({
  contrato,
}: {
  contrato: ContratosTceViewModel["tce"]["contratos"][number];
}) {
  if (contrato.tipoFornecedor === "pessoa_fisica") {
    return <span>Pessoa física</span>;
  }
  return (
    <span className="flex flex-col">
      <span>{contrato.fornecedorNome}</span>
      {contrato.fornecedorDocumento && (
        <span className="caption numeric">{contrato.fornecedorDocumento}</span>
      )}
    </span>
  );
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
              note={`Deixa de fora ${totais.quantidadeValorAConferir} contrato(s) com valor em conferência.`}
            />
          )}
          <Indicator
            label="Licitações declaradas"
            value={semLicitacoes ? SEM_VALOR : totais.quantidadeLicitacoes}
            note={
              semLicitacoes
                ? "Nenhuma licitação declarada neste ano."
                : `Valor estimado antes das licitações: ${fmtCurrency(totais.valorEstimadoLicitacoes)}.`
            }
          />
        </IndicatorPanel>

        {doisTotais && (
          <AlertBox type="info" title="Valores em conferência">
            Alguns valores pagos estão muito acima do valor do contrato. Isso
            não indica irregularidade: é um sinal para conferir o registro.
            Mostramos o total com e sem eles para você comparar.
          </AlertBox>
        )}

        {completudeParcial && (
          <AlertBox type="info" title="A lista pode estar incompleta">
            Neste ano, menos órgãos e fundos da Prefeitura enviaram contratos do
            que licitações, então pode faltar contrato nesta lista. Isto é uma
            estimativa.
            <details className="mt-2">
              <summary>Ver detalhes</summary>
              <p className="caption">{completude.explicacao}</p>
              <ul className="caption">
                {completude.anos.map((item) => (
                  <li key={item.ano}>
                    {item.ano}: {item.unidadesContratos} órgão(s) ou fundo(s)
                    com contratos e {item.unidadesLicitacoes} com licitações
                  </li>
                ))}
              </ul>
            </details>
          </AlertBox>
        )}

        {!semContratos && (
          <div className="space-y-2">
            <h3>Contratos</h3>
            <div className="overflow-x-auto">
              <table>
                <thead>
                  <tr>
                    <th>Contrato</th>
                    <th>Fornecedor</th>
                    <th>Modalidade</th>
                    <th>Assinatura</th>
                    <th className="text-right">Valor do contrato</th>
                    <th className="text-right">Pago</th>
                    <th>Situação do valor</th>
                  </tr>
                </thead>
                <tbody>
                  {tce.contratos.map((contrato) => (
                    <tr key={contrato.idRegistro}>
                      <td>
                        <span className="flex flex-col">
                          <span>{contrato.contratoNumero ?? SEM_VALOR}</span>
                          <span className="caption">
                            {rotuloTipoContrato(contrato.tipoContrato)}
                          </span>
                        </span>
                      </td>
                      <td>
                        <Fornecedor contrato={contrato} />
                      </td>
                      <td>{rotuloModalidade(contrato.modalidade)}</td>
                      <td>
                        {contrato.dataAssinatura
                          ? fmtDate(contrato.dataAssinatura)
                          : SEM_VALOR}
                      </td>
                      <td className="numeric text-right">
                        {fmtCurrency(contrato.valorContrato)}
                      </td>
                      <td className="numeric text-right">
                        {fmtCurrency(contrato.pagoContrato)}
                      </td>
                      <td>
                        {contrato.valorAConferir && (
                          <Badge>Valor em conferência</Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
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
            <div className="overflow-x-auto">
              <table>
                <thead>
                  <tr>
                    <th>Processo</th>
                    <th>Modalidade</th>
                    <th>Publicação</th>
                    <th className="text-right">Valor estimado</th>
                  </tr>
                </thead>
                <tbody>
                  {tce.licitacoes.map((licitacao) => (
                    <tr key={licitacao.idRegistro}>
                      <td>
                        <span className="flex flex-col">
                          <span>
                            {licitacao.processoLicitatorio ??
                              licitacao.numeroEdital ??
                              SEM_VALOR}
                          </span>
                          {licitacao.objeto && (
                            <span className="caption">{licitacao.objeto}</span>
                          )}
                        </span>
                      </td>
                      <td>{rotuloModalidade(licitacao.modalidade)}</td>
                      <td>
                        {licitacao.dataPublicacao
                          ? fmtDate(licitacao.dataPublicacao)
                          : SEM_VALOR}
                      </td>
                      <td className="numeric text-right">
                        {licitacao.orcamentoSigiloso
                          ? "Orçamento sigiloso"
                          : fmtCurrency(licitacao.valorEstimado)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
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
