import { CollapsibleSection, fmtCompact, fmtPercent } from "@transparencia/ui";
import {
  type LrfDividaEntrada,
  montarBlocoDivida,
  PERGUNTA_DIVIDA,
} from "@/lib/situacao-cidade";
import { BlocoDivida, CLASSE_LINK_LEI } from "./medidor-limite";

const periodoRotulo = (divida: LrfDividaEntrada) =>
  `${divida.periodo}º ${divida.periodicidade === "semestral" ? "semestre" : "quadrimestre"} de ${divida.ano}`;

/** Composição da dívida (Anexo 02): só existe fora do demonstrativo simplificado. */
function DetalhesDivida({ divida }: { divida: LrfDividaEntrada }) {
  const composicao = [
    ["Dívida consolidada", divida.dividaConsolidada],
    [
      "Deduções (dinheiro em caixa e valores a receber)",
      divida.deducoesDividaConsolidada,
    ],
    ["Dívida consolidada líquida", divida.dividaConsolidadaLiquida],
  ] as const;
  const percentualReceita =
    divida.statusDivida === "dado_a_conferir"
      ? null
      : (divida.percentualDividaLiquidaReceita ?? null);
  return (
    <CollapsibleSection id="divida-detalhes" title="Ver detalhes">
      <p>
        A dívida consolidada líquida é a dívida menos o dinheiro e os valores a
        receber que a Prefeitura tem.
      </p>
      <table>
        <thead>
          <tr>
            <th scope="col">Item</th>
            <th scope="col" className="numeric">
              {periodoRotulo(divida)}
            </th>
          </tr>
        </thead>
        <tbody>
          {composicao.map(([rotulo, valor]) => (
            <tr key={rotulo}>
              <th scope="row">{rotulo}</th>
              <td className="numeric">
                {valor === null || valor === undefined
                  ? "Não informado"
                  : fmtCompact(valor)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {percentualReceita !== null && (
        <p className="caption">
          Cálculo do portal: a dívida líquida equivale a{" "}
          {fmtPercent(percentualReceita)} da receita corrente líquida do
          período.
        </p>
      )}
    </CollapsibleSection>
  );
}

/**
 * Seção "A dívida da Prefeitura passou do limite?" de `/pessoal`: resposta com a régua do limite, a base legal
 * e, fora do demonstrativo simplificado, a composição em "Ver detalhes". Sem dívida publicada, diz que não há dado
 * e nunca que está dentro do limite.
 */
export function SecaoDividaLrf({
  divida,
}: {
  divida: LrfDividaEntrada | null;
}) {
  const bloco = montarBlocoDivida(divida);
  const temComposicao =
    divida !== null &&
    divida.origemAnexo === "divida_consolidada" &&
    bloco !== null;
  return (
    <section className="space-y-3" id="divida" data-testid="pessoal-divida">
      <h2>{PERGUNTA_DIVIDA}</h2>
      <p>
        O Senado fixa um teto para o que os municípios podem dever a prazo
        longo.
      </p>
      {bloco ? (
        <BlocoDivida divida={bloco} comEyebrow={false} />
      ) : (
        <p>
          Ainda não temos a dívida deste período no Tesouro. Isso não quer dizer
          que esteja dentro do limite.
        </p>
      )}
      {temComposicao && divida && <DetalhesDivida divida={divida} />}
      {divida?.baseLegalLimite?.urlBaseLegal && temComposicao && (
        <a
          href={divida.baseLegalLimite.urlBaseLegal}
          target="_blank"
          rel="noopener noreferrer"
          className={`caption ${CLASSE_LINK_LEI}`}
        >
          Definição de dívida consolidada líquida: Res. SF 40/2001, art. 1º,
          §1º, V
        </a>
      )}
    </section>
  );
}
