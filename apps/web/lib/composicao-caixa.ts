import { fmtCompact } from "@transparencia/ui";

export interface ComposicaoCaixa {
  /** `null` quando a composição não cabe em percentuais (livres negativos ou vinculados acima do total). */
  percentualLivres: number | null;
  percentualVinculados: number | null;
  /** Frase neutra quando os recursos vinculados superam o caixa; `null` quando a composição é proporcional. */
  fraseVinculadosSuperam: string | null;
}

/** Texto do caixa em que o vinculado passa do total, num lugar só para a revisão de linguagem. */
export const TEXTOS_COMPOSICAO_CAIXA = {
  vinculadosSuperam: (vinculados: string, total: string, livres: string) =>
    `Os recursos com destino obrigatório (${vinculados}) superam o dinheiro em caixa (${total}). Por isso o que sobra de uso livre aparece negativo (${livres}).`,
  naoFecha: (vinculados: string, total: string, livres: string) =>
    `Os valores enviados ao Tesouro não permitem calcular a divisão do caixa entre uso livre e destino obrigatório: caixa de ${total}, destino obrigatório de ${vinculados} e uso livre de ${livres}. Por isso não mostramos a divisão em porcentagem. Isso não quer dizer que a Prefeitura tenha errado.`,
} as const;

/** Os totais são somados em separado: diferenças de centavos por ponto flutuante não contam como diferença real. */
const TOLERANCIA = 0.005;

const entre0e100 = (percentual: number) =>
  Math.min(100, Math.max(0, percentual));

/**
 * Composição do caixa em percentuais, só quando faz sentido: livres entre 0 e o total e vinculados dentro do total.
 * Quando não fecha (ex.: -272% e 372%), os percentuais viram `null` e a tela mostra os três valores em reais com uma
 * frase, sem barra proporcional.
 */
export function composicaoDoCaixa(
  total: number,
  livres: number,
  vinculados: number,
): ComposicaoCaixa {
  const semFrase = { fraseVinculadosSuperam: null };
  const semPercentuais = (frase: string): ComposicaoCaixa => ({
    percentualLivres: null,
    percentualVinculados: null,
    fraseVinculadosSuperam: frase,
  });
  const valores = [
    fmtCompact(vinculados),
    fmtCompact(total),
    fmtCompact(livres),
  ] as const;
  if (livres < -TOLERANCIA || vinculados > total + TOLERANCIA) {
    return semPercentuais(
      TEXTOS_COMPOSICAO_CAIXA.vinculadosSuperam(...valores),
    );
  }
  if (total <= TOLERANCIA || vinculados < -TOLERANCIA) {
    const tudoZerado =
      total <= TOLERANCIA &&
      Math.abs(vinculados) <= TOLERANCIA &&
      Math.abs(livres) <= TOLERANCIA;
    if (tudoZerado) {
      return { percentualLivres: 0, percentualVinculados: 0, ...semFrase };
    }
    return semPercentuais(TEXTOS_COMPOSICAO_CAIXA.naoFecha(...valores));
  }
  return {
    percentualLivres: entre0e100((livres / total) * 100),
    percentualVinculados: entre0e100((vinculados / total) * 100),
    ...semFrase,
  };
}
