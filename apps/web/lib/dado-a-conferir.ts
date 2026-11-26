/** Textos do gasto com pessoal em período `dado_a_conferir` (home e /pessoal), num lugar só para a revisão de linguagem. */
export const TEXTOS_DADO_A_CONFERIR = {
  /** Vai no lugar do percentual: com a receita suspeita, o percentual não é confiável. */
  manchete: "Dado a conferir",
  nota: "Os valores que a Prefeitura informou ao Tesouro Nacional para este período, ou para os vizinhos, parecem inconsistentes. Por isso não mostramos o percentual do limite. O que aparece é o que foi informado; só a Prefeitura pode corrigir, reenviando o relatório. O gasto em reais pode estar correto.",
  /** Célula de tabela ou série no lugar do número. */
  celula: "a conferir",
  valoresEnviados: (gasto: string, receita: string, periodo: string) =>
    `Gasto com pessoal de ${gasto} nos 12 meses até o fim do ${periodo}, para uma receita corrente líquida informada de ${receita}.`,
} as const;
