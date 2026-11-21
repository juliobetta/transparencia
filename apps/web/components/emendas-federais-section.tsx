import {
  AlertBox,
  DenseTable,
  fmtCompact,
  fmtCurrency,
} from "@transparencia/ui";
import type { EmendasFederaisViewModel } from "@/app/[portalSlug]/emendas/view-model";
import { DetalhesRecolhiveis } from "./detalhes-recolhiveis";
import { EmendasFederaisTable } from "./emendas-federais-table";
import { HeroDoisValores } from "./hero-dois-valores";
import { SectionWithHeader } from "./section-with-header";

export interface EmendasFederaisSectionProps {
  viewModel: EmendasFederaisViewModel;
  /** Na página da cidade a seção nasce recolhida, com o resumo numérico sempre visível. */
  recolhida?: boolean;
}

const SEM_VALOR = "—";

const intervaloDoPeriodo = (
  periodo: { anoMin: number; anoMax: number } | null,
): string => {
  if (!periodo) return "";
  return periodo.anoMin === periodo.anoMax
    ? ` (${periodo.anoMin})`
    : ` (${periodo.anoMin}–${periodo.anoMax})`;
};

const quantidadeEmendas = (quantidade: number): string =>
  `${quantidade} ${quantidade === 1 ? "emenda" : "emendas"}`;

/** Emendas federais da cidade: o que chegou e o que a União diz ter pago, lado a lado. */
export function EmendasFederaisSection({
  viewModel,
  recolhida = false,
}: EmendasFederaisSectionProps) {
  const {
    emendas,
    linhas,
    entesMunicipais,
    favorecidos,
    semRecebido,
    semEmendas,
    selectedYear,
  } = viewModel;
  const { totais, rotulos, periodo } = emendas;

  const resumoRecolhida = semRecebido
    ? `Nenhum valor recebido ainda · ${quantidadeEmendas(totais.quantidadeEmendas)}`
    : `${fmtCompact(totais.recebidoFavorecido)} recebidos · ${quantidadeEmendas(totais.quantidadeChegou)}`;

  if (semEmendas) {
    return (
      <SectionWithHeader
        id="emendas-federais"
        title="Quanto dinheiro de emendas federais chegou à cidade, e para quem?"
        summary={
          recolhida && selectedYear !== undefined
            ? `Nenhuma emenda paga em ${selectedYear}`
            : undefined
        }
      >
        <p className="caption">
          {SEM_VALOR}{" "}
          {selectedYear === undefined
            ? "O arquivo da União não traz emendas para esta cidade."
            : `Nenhuma emenda federal foi paga à cidade em ${selectedYear}. Escolha outro ano para ver os demais pagamentos.`}
        </p>
      </SectionWithHeader>
    );
  }

  return (
    <SectionWithHeader
      id="emendas-federais"
      title={`Quanto dinheiro de emendas federais chegou à cidade, e para quem?${intervaloDoPeriodo(periodo)}`}
      description={`${emendas.notaConciliacao}`}
      summary={recolhida ? resumoRecolhida : undefined}
    >
      <div className="space-y-6">
        <HeroDoisValores
          primeiro={{
            testId: "emendas-destaque-recebido",
            pergunta: "Quanto de emendas federais chegou à cidade?",
            valor: semRecebido
              ? undefined
              : fmtCompact(totais.recebidoFavorecido),
            legenda: semRecebido
              ? "Nenhuma emenda aparece como recebida pela Prefeitura ou por um fundo municipal."
              : `Recebido pela Prefeitura e pelos fundos municipais, em ${quantidadeEmendas(totais.quantidadeChegou)}. Receber não é o mesmo que gastar.`,
          }}
          segundo={{
            testId: "emendas-destaque-pago",
            pergunta: "Quanto a União diz ter pago?",
            valor: fmtCompact(totais.pagoEmenda),
            legenda:
              selectedYear === undefined
                ? "Soma do que a União diz ter pago em cada emenda."
                : `Soma do que a União diz ter pago nessa emenda, não só em ${selectedYear}.`,
          }}
        />

        <p className="caption">
          Recebido e pago usam critérios diferentes e não se somam.
        </p>

        {emendas.avisoConferencia && (
          <AlertBox type="info" title="Valores não conferidos com a Prefeitura">
            {emendas.avisoConferencia}
          </AlertBox>
        )}

        {entesMunicipais.length > 0 && (
          <div className="space-y-2">
            <h3>Quem recebeu na Prefeitura</h3>
            <DenseTable
              data={entesMunicipais}
              rowKey="documentoFavorecido"
              enableExportCsv={false}
              columns={[
                {
                  header: "Prefeitura ou fundo",
                  accessorKey: "nomeExibicao",
                  footer: "Total",
                },
                {
                  header: "Recebido",
                  accessorKey: "recebidoFavorecido",
                  align: "right",
                  format: "currency",
                  footer: fmtCurrency(
                    entesMunicipais.reduce(
                      (total, ente) => total + ente.recebidoFavorecido,
                      0,
                    ),
                  ),
                },
              ]}
            />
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
            O recebido soma os pagamentos feitos a quem recebeu na cidade, no
            mês em que o dinheiro foi pago, mesmo anos depois da emenda. O pago
            vem do registro da emenda na União, que usa outro critério: pode ser
            R$ 0,00 mesmo quando a cidade já recebeu, e em emenda de vários
            municípios ele não aparece. Por isso os dois números não batem e não
            se somam.
          </p>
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
