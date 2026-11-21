import {
  AlertBox,
  fmtCurrency,
  Indicator,
  IndicatorPanel,
} from "@transparencia/ui";
import type { EmendasFederaisViewModel } from "@/app/[portalSlug]/emendas/view-model";
import { DetalhesRecolhiveis } from "./detalhes-recolhiveis";
import { EmendasFederaisTable } from "./emendas-federais-table";
import { SectionWithHeader } from "./section-with-header";

export interface EmendasFederaisSectionProps {
  viewModel: EmendasFederaisViewModel;
}

const SEM_VALOR = "—";

/** Emendas federais da cidade sem portal municipal: o que chegou e o que a União diz ter pago, lado a lado. */
export function EmendasFederaisSection({
  viewModel,
}: EmendasFederaisSectionProps) {
  const {
    emendas,
    linhas,
    entesMunicipais,
    favorecidos,
    semRecebido,
    semEmendas,
  } = viewModel;
  const { totais, rotulos, periodo } = emendas;
  const intervalo = periodo ? ` (${periodo.anoMin}–${periodo.anoMax})` : "";

  if (semEmendas) {
    return (
      <SectionWithHeader
        id="emendas-federais"
        title="Quanto dinheiro de emendas federais chegou à cidade, e para quem?"
      >
        <p className="caption">
          {SEM_VALOR} O arquivo da União não traz emendas para esta cidade.
        </p>
      </SectionWithHeader>
    );
  }

  return (
    <SectionWithHeader
      id="emendas-federais"
      title={`Quanto dinheiro de emendas federais chegou à cidade, e para quem?${intervalo}`}
      description={`${emendas.notaConciliacao}`}
    >
      <div className="space-y-6">
        {periodo && (
          <p className="caption">
            O período é o do pagamento; a coluna Ano da emenda mostra quando a
            emenda foi criada.
          </p>
        )}
        <IndicatorPanel>
          <Indicator
            label={rotulos.recebidoFavorecido}
            value={
              semRecebido ? SEM_VALOR : fmtCurrency(totais.recebidoFavorecido)
            }
            note={
              semRecebido
                ? "Nenhuma emenda aparece como recebida pela Prefeitura ou por um fundo municipal."
                : `Em ${totais.quantidadeChegou} ${totais.quantidadeChegou === 1 ? "emenda" : "emendas"}. Receber não é o mesmo que gastar.`
            }
          />
          <Indicator
            label={rotulos.pagoEmenda}
            value={fmtCurrency(totais.pagoEmenda)}
            note="Valor informado pela União em cada emenda, que não é somado ao recebido."
          />
        </IndicatorPanel>

        <p className="caption">
          O recebido soma os pagamentos feitos a quem recebeu na cidade, no mês
          em que o dinheiro foi pago, mesmo anos depois da emenda. O pago vem do
          registro da emenda na União, que usa outro critério: pode ser R$ 0,00
          mesmo quando a cidade já recebeu, e em emenda de vários municípios ele
          não aparece. Por isso os dois números não batem e não se somam.
        </p>

        {emendas.avisoConferencia && (
          <AlertBox type="info" title="Valores não conferidos com a Prefeitura">
            {emendas.avisoConferencia}
          </AlertBox>
        )}

        {entesMunicipais.length > 0 && (
          <div className="space-y-2">
            <h3>Quem recebeu na Prefeitura</h3>
            <ul>
              {entesMunicipais.map((ente) => (
                <li
                  key={ente.documentoFavorecido}
                  className="border-line flex justify-between gap-4 border-b py-2"
                >
                  <span>{ente.nomeExibicao}</span>
                  <span className="numeric">
                    {fmtCurrency(ente.recebidoFavorecido)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="space-y-2">
          <h3>Emendas</h3>
          <EmendasFederaisTable
            emendas={linhas}
            rotuloRecebido={rotulos.recebidoFavorecido}
            rotuloPago={rotulos.pagoEmenda}
            rotuloNaoInformado={rotulos.naoInformadoPorMunicipio}
          />
        </div>

        <DetalhesRecolhiveis>
          <p>
            {rotulos.recebidoOutrosFavorecidos}:{" "}
            {fmtCurrency(totais.recebidoOutrosFavorecidos)}
            {favorecidos
              ? ` em ${favorecidos.totais.quantidadeFornecedores} ${favorecidos.totais.quantidadeFornecedores === 1 ? "repasse" : "repasses"} a empresas e entidades. Clique no número da emenda na lista para ver quem recebeu.`
              : ". A lista de empresas e entidades não pôde ser carregada agora."}
          </p>
        </DetalhesRecolhiveis>
      </div>
    </SectionWithHeader>
  );
}
