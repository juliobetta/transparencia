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
} as const;

/**
 * Composição do caixa em percentuais, só quando faz sentido: livres entre 0 e o total e vinculados dentro do total.
 * Com livres negativos ou vinculados acima do total, os percentuais perdem o sentido (ex.: -272% e 372%): vira `null`
 * e a tela mostra os três valores em reais com uma frase, sem barra proporcional.
 */
export function composicaoDoCaixa(
  total: number,
  livres: number,
  vinculados: number,
): ComposicaoCaixa {
  if (total <= 0) {
    return {
      percentualLivres: 0,
      percentualVinculados: 0,
      fraseVinculadosSuperam: null,
    };
  }
  if (livres < 0 || vinculados > total || vinculados < 0) {
    return {
      percentualLivres: null,
      percentualVinculados: null,
      fraseVinculadosSuperam:
        livres < 0 || vinculados > total
          ? TEXTOS_COMPOSICAO_CAIXA.vinculadosSuperam(
              fmtCompact(vinculados),
              fmtCompact(total),
              fmtCompact(livres),
            )
          : null,
    };
  }
  return {
    percentualLivres: (livres / total) * 100,
    percentualVinculados: (vinculados / total) * 100,
    fraseVinculadosSuperam: null,
  };
}
