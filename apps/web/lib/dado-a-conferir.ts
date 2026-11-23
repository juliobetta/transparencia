/** Textos do gasto com pessoal em período `dado_a_conferir` (home e /pessoal), num lugar só para a revisão de linguagem. */
export const TEXTOS_DADO_A_CONFERIR = {
  /** Vai no lugar do percentual: com a receita suspeita, o percentual não é confiável. */
  manchete: "Dado a conferir",
  nota: "A receita informada ao Tesouro parece inconsistente, então o percentual não é confiável. Mostramos os valores enviados, sem calcular o limite.",
  /** Célula de tabela ou série no lugar do número. */
  celula: "a conferir",
  valoresEnviados: (gasto: string, receita: string, periodo: string) =>
    `Gasto com pessoal de ${gasto} e receita informada ao Tesouro de ${receita}, no ${periodo}.`,
} as const;
