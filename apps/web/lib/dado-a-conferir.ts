/** Textos do gasto com pessoal em período `dado_a_conferir` (home e /pessoal), num lugar só para a revisão de linguagem. */
export const TEXTOS_DADO_A_CONFERIR = {
  /** Vai no lugar do percentual: com a receita suspeita, o percentual não é confiável. */
  manchete: "Dado a conferir",
  nota: "Os valores enviados ao Tesouro Nacional para este período e para os períodos próximos são inconsistentes entre si. Por isso não mostramos o percentual do limite. O que aparece é o que foi enviado; o gasto em reais pode estar correto.",
  /** Célula de tabela ou série no lugar do número. */
  celula: "a conferir",
  valoresEnviados: (gasto: string, receita: string, periodo: string) =>
    `Gasto com pessoal de ${gasto} nos 12 meses até o fim do ${periodo}, para uma receita corrente líquida informada de ${receita}.`,
} as const;

/** Período de ano anterior ao recente com valores inconsistentes: o número não aparece e o motivo ocupa o lugar dele. */
export const TEXTOS_PERIODO_OCULTO = {
  manchete: "Período não mostrado",
  /** Célula de tabela ou série no lugar do número. */
  celula: "não mostrado",
  motivo:
    "Não mostramos este período: os valores enviados ao Tesouro Nacional são inconsistentes entre si. Os outros períodos continuam disponíveis.",
  /** Uma vez por página, com a contagem dos períodos que a página deixou de mostrar. */
  resumo: (quantidade: number) =>
    quantidade === 1
      ? "Não mostramos 1 período de anos anteriores: os valores enviados ao Tesouro Nacional são inconsistentes entre si."
      : `Não mostramos ${quantidade} períodos de anos anteriores: os valores enviados ao Tesouro Nacional são inconsistentes entre si.`,
  /** Indicador 3.1 de saúde (SUS) em ano anterior: só ele some, os outros indicadores do ano continuam. */
  indicadorSaude:
    "Não mostramos este indicador neste ano: duas consultas ao governo federal deram números diferentes. Os outros indicadores do ano continuam disponíveis.",
} as const;

/** Quantos dos períodos que a página usaria ficaram ocultos por ano anterior (o resumo da página usa este número). */
export const contarPeriodosOcultos = (
  periodos: ReadonlyArray<
    { ocultoPorAnoAnterior?: boolean } | null | undefined
  >,
): number => periodos.filter((periodo) => periodo?.ocultoPorAnoAnterior).length;
