import {
  DenseTable,
  fmtCompact,
  fmtCpfCnpj,
  fmtCurrency,
} from "@transparencia/ui";
import type { EmendasFederaisViewModel } from "@/app/[portalSlug]/emendas/view-model";
import type { LicitacaoTceLinha } from "@/app/[portalSlug]/licitacoes/view-model-tce";
import { EmendasFederaisTable } from "./emendas-federais-table";
import { LicitacoesTceTable } from "./licitacoes-tce-table";
import { SectionWithHeader } from "./section-with-header";

export interface FiscalizacaoFederalAreaProps {
  /** Nome da área em minúsculas, como entra nas perguntas: "saúde" ou "educação". */
  area: string;
  selectedYear: number;
  licitacoes: LicitacaoTceLinha[];
  quantidadeLicitacoes: number;
  /** Emendas federais da função da área no ano; nulo quando a consulta falhou. */
  emendas: EmendasFederaisViewModel | null;
  /** Mostra "quem recebeu" das emendas da área (só empresas e entidades). */
  mostrarQuemRecebeu?: boolean;
}

const pluralizar = (quantidade: number, singular: string, plural: string) =>
  `${quantidade} ${quantidade === 1 ? singular : plural}`;

/** Há algo a mostrar: sem licitação nem emenda da área, a seção inteira some (sem texto de lacuna). */
export const temFiscalizacaoFederal = ({
  quantidadeLicitacoes,
  emendas,
}: Pick<FiscalizacaoFederalAreaProps, "quantidadeLicitacoes" | "emendas">) =>
  quantidadeLicitacoes > 0 || (emendas !== null && !emendas.semEmendas);

/** Linha de resumo de "Para fiscalizar" quando só há dados federais e do Tribunal de Contas. */
export const resumirFiscalizacaoFederal = ({
  quantidadeLicitacoes,
  emendas,
}: Pick<FiscalizacaoFederalAreaProps, "quantidadeLicitacoes" | "emendas">) =>
  [
    quantidadeLicitacoes > 0
      ? `${pluralizar(quantidadeLicitacoes, "licitação declarada", "licitações declaradas")} ao Tribunal de Contas`
      : null,
    emendas && !emendas.semEmendas
      ? `${pluralizar(emendas.emendas.totais.quantidadeEmendas, "emenda federal", "emendas federais")}`
      : null,
  ].filter((parte): parte is string => parte !== null);

/** "Para fiscalizar" de uma área na cidade sem portal municipal: licitações do Tribunal de Contas e emendas federais da área. */
export function FiscalizacaoFederalArea({
  area,
  selectedYear,
  licitacoes,
  quantidadeLicitacoes,
  emendas,
  mostrarQuemRecebeu = false,
}: FiscalizacaoFederalAreaProps) {
  if (!temFiscalizacaoFederal({ quantidadeLicitacoes, emendas })) return null;
  const emendasDaArea = emendas && !emendas.semEmendas ? emendas : null;
  const quemRecebeu =
    emendasDaArea?.linhas.flatMap((linha) => linha.fornecedores) ?? [];

  return (
    <div id="para-fiscalizar" className="scroll-mt-20 space-y-2">
      <SectionWithHeader
        title="Para fiscalizar"
        description={`O que a ${area} declarou ao Tribunal de Contas do Estado e as emendas federais que chegaram à cidade para a ${area}.`}
      >
        <div className="space-y-2">
          {quantidadeLicitacoes > 0 && (
            <SectionWithHeader
              id="licitacoes-area"
              title={`Quais licitações da ${area} a Prefeitura declarou ao Tribunal de Contas do Estado em ${selectedYear}?`}
              summary={`${pluralizar(quantidadeLicitacoes, "licitação", "licitações")} · declaradas pela Prefeitura, sem conferência deste site`}
            >
              <LicitacoesTceTable licitacoes={licitacoes} />
              <p className="caption">
                A área é identificada pelo nome do órgão que declarou (por
                exemplo, o fundo de {area}); licitações de outros órgãos podem
                não aparecer aqui.
              </p>
              {quantidadeLicitacoes > licitacoes.length && (
                <p className="caption">
                  Lista parcial: mostramos as primeiras licitações.
                </p>
              )}
            </SectionWithHeader>
          )}

          {emendasDaArea && (
            <SectionWithHeader
              id="emendas-federais-area"
              title={`Que emendas federais da ${area} chegaram à cidade em ${selectedYear}?`}
              summary={`${pluralizar(emendasDaArea.emendas.totais.quantidadeEmendas, "emenda", "emendas")} · ${fmtCompact(emendasDaArea.emendas.totais.recebidoFavorecido)} recebidos pela Prefeitura e pelos fundos`}
            >
              <EmendasFederaisTable
                emendas={emendasDaArea.linhas}
                rotuloRecebido={
                  emendasDaArea.emendas.rotulos.recebidoFavorecido
                }
                rotuloPago={emendasDaArea.emendas.rotulos.pagoEmenda}
                rotuloNaoInformado={
                  emendasDaArea.emendas.rotulos.naoInformadoPorMunicipio
                }
              />
              <p className="caption">
                Emendas que atendem vários municípios não entram aqui: a União
                não informa a área de cada cidade.
              </p>
            </SectionWithHeader>
          )}

          {mostrarQuemRecebeu && emendasDaArea && quemRecebeu.length > 0 && (
            <SectionWithHeader
              id="quem-recebeu-emendas-area"
              title={`Quem recebeu das emendas federais da ${area} em ${selectedYear}?`}
              summary={`${pluralizar(quemRecebeu.length, "pagamento", "pagamentos")} a empresas e entidades`}
            >
              <DenseTable
                data={quemRecebeu}
                rowKey="documentoFavorecido"
                enableExportCsv={false}
                columns={[
                  {
                    header: "Empresa ou entidade",
                    accessorKey: "nomeExibicao",
                    renderCell: (linha) => (
                      <span>
                        {linha.nomeExibicao}
                        <span className="caption numeric block">
                          {linha.categoriaRotulo} ·{" "}
                          {fmtCpfCnpj(linha.documentoFavorecido)}
                        </span>
                      </span>
                    ),
                  },
                  { header: "Emenda", accessorKey: "codigoEmenda" },
                  {
                    header: "Recebido",
                    accessorKey: "recebidoFavorecido",
                    align: "right",
                    renderCell: (linha) =>
                      fmtCurrency(linha.recebidoFavorecido),
                  },
                ]}
              />
              <p className="caption">
                Segundo o Portal da Transparência da União. Só empresas e
                entidades (pessoa jurídica). Não é o total que a {area} pagou:
                mostra apenas o que veio das emendas federais da área.
              </p>
            </SectionWithHeader>
          )}
        </div>
      </SectionWithHeader>
    </div>
  );
}
