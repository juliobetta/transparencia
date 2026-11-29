import { fmtCompact, fmtDate } from "@transparencia/ui";
import type { EmendasFederaisViewModel } from "@/app/[portalSlug]/emendas/view-model";
import { FONTES_OFICIAIS } from "@/lib/constants/fontes-oficiais";
import { EmendasFederaisTable } from "./emendas-federais-table";
import { LeiLink, LinhaLeiEFonte } from "./lei-e-fonte";
import { QuemRecebeuEmendasTable } from "./quem-recebeu-emendas-table";
import { SectionWithHeader } from "./section-with-header";

export interface FiscalizacaoFederalAreaProps {
  /** Nome da área em minúsculas, como entra nas perguntas: "saúde" ou "educação". */
  area: string;
  selectedYear: number;
  /** Emendas federais da função da área no ano; nulo quando a consulta falhou. */
  emendas: EmendasFederaisViewModel | null;
  /** Mostra "quem recebeu" das emendas da área (só empresas e entidades). */
  mostrarQuemRecebeu?: boolean;
}

const pluralizar = (quantidade: number, singular: string, plural: string) =>
  `${quantidade} ${quantidade === 1 ? singular : plural}`;

/** Há algo a mostrar: sem emenda da área, a seção inteira some (sem texto de lacuna). */
export const temFiscalizacaoFederal = ({
  emendas,
}: Pick<FiscalizacaoFederalAreaProps, "emendas">) =>
  emendas !== null && !emendas.semEmendas;

/** Linha de resumo de "Para fiscalizar" quando só há dados federais. */
export const resumirFiscalizacaoFederal = ({
  emendas,
}: Pick<FiscalizacaoFederalAreaProps, "emendas">) =>
  [
    emendas && !emendas.semEmendas
      ? `${pluralizar(emendas.emendas.totais.quantidadeEmendas, "emenda federal", "emendas federais")}`
      : null,
  ].filter((parte): parte is string => parte !== null);

/** "Para fiscalizar" de uma área na cidade sem portal municipal: emendas federais da área. */
export function FiscalizacaoFederalArea({
  area,
  selectedYear,
  emendas,
  mostrarQuemRecebeu = false,
}: FiscalizacaoFederalAreaProps) {
  if (!temFiscalizacaoFederal({ emendas })) return null;
  const emendasDaArea = emendas && !emendas.semEmendas ? emendas : null;
  const quemRecebeu =
    emendasDaArea?.linhas.flatMap((linha) => linha.fornecedores) ?? [];

  return (
    <div id="para-fiscalizar" className="scroll-mt-20 space-y-4">
      {emendasDaArea && (
        <SectionWithHeader
          id="emendas-federais-area"
          eyebrow="Para fiscalizar"
          title={`Que emendas federais da ${area} chegaram à cidade em ${selectedYear}?`}
          summary={`${pluralizar(emendasDaArea.emendas.totais.quantidadeEmendas, "emenda", "emendas")} · ${fmtCompact(emendasDaArea.emendas.totais.recebidoFavorecido)} recebidos pela Prefeitura e pelos fundos`}
        >
          <EmendasFederaisTable
            emendas={emendasDaArea.linhas}
            rotuloRecebido={emendasDaArea.emendas.rotulos.recebidoFavorecido}
            rotuloPago={emendasDaArea.emendas.rotulos.pagoEmenda}
            rotuloNaoInformado={
              emendasDaArea.emendas.rotulos.naoInformadoPorMunicipio
            }
          />
          <LinhaLeiEFonte
            source={
              <LeiLink
                label={FONTES_OFICIAIS.cguEmendas.nome}
                url={FONTES_OFICIAIS.cguEmendas.url}
              />
            }
            extra={
              emendasDaArea.emendas.dataArquivo
                ? `Dados de ${fmtDate(emendasDaArea.emendas.dataArquivo)}`
                : undefined
            }
          />
          <p className="caption">
            Emendas que atendem vários municípios não entram aqui: a União não
            informa a área de cada cidade.
          </p>
        </SectionWithHeader>
      )}

      {mostrarQuemRecebeu && emendasDaArea && quemRecebeu.length > 0 && (
        <SectionWithHeader
          id="quem-recebeu-emendas-area"
          eyebrow="Para fiscalizar"
          title={`Quem recebeu das emendas federais da ${area} em ${selectedYear}?`}
          summary={`${pluralizar(quemRecebeu.length, "pagamento", "pagamentos")} a empresas e entidades`}
        >
          <QuemRecebeuEmendasTable fornecedores={quemRecebeu} />
          <p className="caption">
            Segundo o Portal da Transparência da União. Só empresas e entidades
            (pessoa jurídica). Não é o total que a {area} pagou: mostra apenas o
            que veio das emendas federais da área.
          </p>
        </SectionWithHeader>
      )}
    </div>
  );
}
