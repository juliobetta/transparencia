import type { RgfDividaAnoDTO } from "@transparencia/db";
import { fmtCompact, fmtPercent } from "@transparencia/ui";
import { urlLegislacao } from "@/lib/constants/legislacao";
import { TEXTOS_PERIODO_OCULTO } from "@/lib/dado-a-conferir";
import type { MedidorLimiteModel, SegmentoTexto } from "@/lib/situacao-cidade";

/** Textos da dívida da Prefeitura (`/orcamento#divida` e card da home), num lugar só para a revisão de linguagem e jurídica. */
export const TEXTOS_DIVIDA = {
  eyebrow: "Dívida",
  pergunta: "A Prefeitura deve mais do que tem?",
  descricao:
    "Quanto a Prefeitura deve, depois de descontar o que tem em caixa e a receber, comparado ao limite da lei.",
  rotuloMedidor: "Dívida",
  rotuloLimite: "Limite",
  notaPercentual:
    "O percentual é cálculo nosso: a dívida, já descontados o caixa e os valores a receber, dividida pelo limite em reais. Fonte: Siconfi (RGF).",
  notaAcima: "Merece atenção; vale conferir o relatório no Siconfi.",
  notaCredor: (periodo: string) =>
    `No fim do ${periodo}, a Prefeitura tinha em caixa e a receber mais do que devia.`,
  notaDadoAConferir:
    "Esses valores são inconsistentes entre si. Mostramos o que foi enviado ao Tesouro Nacional e não calculamos o percentual do limite. Vale conferir no Siconfi.",
  notaSemestral: "Esta Prefeitura publica o relatório a cada seis meses.",
  notaSimplificado:
    "A Prefeitura enviou a versão simplificada do relatório, que traz só o total da dívida e o limite, sem o detalhe.",
  /** Usada só junto do link oficial abaixo, quando o seed não traz a base legal do limite. */
  baseLegalLimiteFallback: {
    texto: "Resolução do Senado Federal nº 40/2001",
    url: "https://www2.camara.leg.br/legin/fed/ressen/2001/resolucao-40-20-dezembro-2001-429320-normaatualizada-pl.html",
  },
  linkLrfArt31: "O que a lei diz: Lei de Responsabilidade Fiscal, art. 31",
  linkLrfArt59:
    "O que a lei diz: Lei de Responsabilidade Fiscal, art. 59, §1º, III",
  detalhes: {
    titulo: "Ver detalhes",
    explicacao:
      "A dívida consolidada líquida é a dívida menos o dinheiro e os valores a receber que a Prefeitura tem.",
    colunaItem: "Item",
    rotuloDivida: "Dívida consolidada",
    rotuloDeducoes: "Dinheiro em caixa e valores a receber",
    rotuloLiquida: "Dívida consolidada líquida",
    naoInformado: "Não informado",
    linkDefinicao:
      "Definição de dívida consolidada líquida: Res. SF 40/2001, art. 1º, §1º, V",
  },
  manchetes: {
    abaixoDoAlerta: (percentual: string) => `${percentual} do limite legal`,
    pertoDoLimite: (percentual: string) =>
      `Perto do limite: ${percentual} do que a lei permite.`,
    acimaDoLimite: (percentual: string) =>
      `Acima do limite legal: ${percentual} do limite.`,
    credor: (valor: string) => `${valor} a mais do que devia`,
  },
  linhaReais: (valor: string, periodo: string): SegmentoTexto[] => [
    { texto: "A Prefeitura devia " },
    { texto: valor, destaque: true },
    {
      texto: `, já descontados o caixa e os valores a receber, no fim do ${periodo}.`,
    },
  ],
  linhaReaisInformada: (periodo: string) =>
    `Valor informado pela Prefeitura ao Tesouro no fim do ${periodo}.`,
  limiteMedidor: (percentual: string) =>
    `dívida de até ${percentual} da receita`,
  percentualDaReceita: (percentual: string) =>
    `Cálculo nosso: a dívida líquida equivale a ${percentual} da receita corrente líquida dos últimos 12 meses.`,
} as const;

/** Último RGF com a dívida consolidada líquida do ano, como o `@transparencia/db` entrega; a tela só escolhe o que mostrar. */
export interface LrfDividaEntrada {
  ano: number;
  periodo: number;
  periodicidade: "quadrimestral" | "semestral";
  origemAnexo: "divida_consolidada" | "simplificado";
  /** Composição do Anexo 02; `null` no demonstrativo simplificado, que não traz o detalhe. */
  dividaConsolidada?: number | null;
  deducoesDividaConsolidada?: number | null;
  dividaConsolidadaLiquida: number;
  /** Dívida líquida ÷ receita corrente líquida ajustada, em %; só para "Ver detalhes". */
  percentualDividaLiquidaReceita?: number | null;
  limiteDividaReais: number | null;
  limitePercentualReceita: number | null;
  alertaPercentualDoLimite: number | null;
  /** Dívida líquida ÷ limite legal em reais (cálculo do portal); `null` com dívida líquida negativa ou sem limite. */
  percentualDoLimite: number | null;
  statusDivida:
    | "abaixo_do_alerta"
    | "perto_do_limite"
    | "acima_do_limite"
    | "divida_liquida_negativa"
    | "dado_a_conferir"
    | "sem_limite_cadastrado";
  /** Período marcado de ano anterior ao recente: a seção não mostra o número e explica o motivo. */
  ocultoPorAnoAnterior?: boolean;
  /** Base legal do limite (do seed); `null` sem cadastro. */
  baseLegalLimite: {
    baseLegal: string | null;
    urlBaseLegal: string | null;
  } | null;
}

/** Converte a dívida do ano do `@transparencia/db` na entrada da seção; sem RGF no ano, não há seção. */
export const lrfDividaEntrada = (
  dadosAno: RgfDividaAnoDTO | null | undefined,
): LrfDividaEntrada | null =>
  dadosAno?.rgf
    ? {
        ano: dadosAno.ano,
        ...dadosAno.rgf,
        baseLegalLimite: dadosAno.baseLegalLimite,
      }
    : null;

export interface LinkLegalModel {
  texto: string;
  url: string;
}

export interface DetalhesDividaModel {
  explicacao: string;
  periodoRotulo: string;
  linhas: Array<{ rotulo: string; valorTexto: string }>;
  /** Dívida líquida em % da receita corrente líquida; `null` quando o dado precisa de conferência. */
  percentualReceitaTexto: string | null;
  linkDefinicao: LinkLegalModel;
}

/** Seção "A Prefeitura deve mais do que tem?": número-chave, régua do limite, notas em `caption` e composição. */
export interface SecaoDividaModel {
  estado: "barra" | "credor" | "dado_a_conferir" | "oculto_por_ano_anterior";
  /** Perto ou acima do limite: o card da home só existe nesses casos. */
  emAlerta: boolean;
  manchete: string;
  linhaReais: SegmentoTexto[] | null;
  /** Régua com o par "Dívida / Limite legal"; `null` sem percentual confiável (credor líquido ou dado a conferir). */
  medidor: MedidorLimiteModel | null;
  /** O percentual é cálculo do portal e diz que é; `null` quando não há percentual. */
  notaPercentual: string | null;
  /** Observações em `caption`, na ordem de leitura. */
  notas: string[];
  links: LinkLegalModel[];
  /** Composição do Anexo 02; `null` no demonstrativo simplificado. */
  detalhes: DetalhesDividaModel | null;
}

/** Nome da base legal sempre com o link oficial (regra de links para normas): sem o link do seed, vale o par da Res. SF 40/2001. */
const baseLegalDoLimite = (
  divida: LrfDividaEntrada,
): { baseLegal: string; urlBaseLegal: string } => {
  const { baseLegalLimite } = divida;
  if (baseLegalLimite?.urlBaseLegal) {
    return {
      baseLegal:
        baseLegalLimite.baseLegal ??
        TEXTOS_DIVIDA.baseLegalLimiteFallback.texto,
      urlBaseLegal: baseLegalLimite.urlBaseLegal,
    };
  }
  return {
    baseLegal: TEXTOS_DIVIDA.baseLegalLimiteFallback.texto,
    urlBaseLegal: TEXTOS_DIVIDA.baseLegalLimiteFallback.url,
  };
};

const periodoRotulo = (divida: LrfDividaEntrada): string =>
  `${divida.periodo}º ${divida.periodicidade === "semestral" ? "semestre" : "quadrimestre"} de ${divida.ano}`;

const montarDetalhes = (
  divida: LrfDividaEntrada,
): DetalhesDividaModel | null => {
  if (divida.origemAnexo !== "divida_consolidada") return null;
  const { detalhes } = TEXTOS_DIVIDA;
  const valorTexto = (valor: number | null | undefined) =>
    valor === null || valor === undefined
      ? detalhes.naoInformado
      : fmtCompact(valor);
  const percentualReceita =
    divida.statusDivida === "dado_a_conferir"
      ? null
      : (divida.percentualDividaLiquidaReceita ?? null);
  return {
    explicacao: detalhes.explicacao,
    periodoRotulo: periodoRotulo(divida),
    linhas: [
      {
        rotulo: detalhes.rotuloDivida,
        valorTexto: valorTexto(divida.dividaConsolidada),
      },
      {
        rotulo: detalhes.rotuloDeducoes,
        valorTexto: valorTexto(divida.deducoesDividaConsolidada),
      },
      {
        rotulo: detalhes.rotuloLiquida,
        valorTexto: valorTexto(divida.dividaConsolidadaLiquida),
      },
    ],
    percentualReceitaTexto:
      percentualReceita === null
        ? null
        : TEXTOS_DIVIDA.percentualDaReceita(fmtPercent(percentualReceita)),
    linkDefinicao: {
      texto: detalhes.linkDefinicao,
      url: baseLegalDoLimite(divida).urlBaseLegal,
    },
  };
};

interface ParametrosMedidor {
  percentual: number;
  /** Percentual já formatado para o texto, com casas a mais perto de um corte. */
  percentualTexto: string;
  limitePercentualReceita: number;
  emAlerta: boolean;
}

const montarMedidor = (
  divida: LrfDividaEntrada,
  {
    percentual,
    percentualTexto,
    limitePercentualReceita,
    emAlerta,
  }: ParametrosMedidor,
): MedidorLimiteModel => {
  const aplicadoTexto = `${percentualTexto} do limite`;
  const limiteTexto = TEXTOS_DIVIDA.limiteMedidor(
    fmtPercent(
      limitePercentualReceita,
      Number.isInteger(limitePercentualReceita) ? 0 : 2,
    ),
  );
  return {
    pergunta: TEXTOS_DIVIDA.pergunta,
    texto: `${TEXTOS_DIVIDA.rotuloMedidor}: ${aplicadoTexto}; ${TEXTOS_DIVIDA.rotuloLimite}: ${limiteTexto}.`,
    aplicadoTexto,
    limiteTexto,
    barraPercentual: Math.min(Math.max(percentual, 0), 100),
    tracoLimitePercentual: 100,
    emAlerta,
    eyebrow: null,
    linhaStatus: null,
    exibirPar: true,
    rotuloAplicado: TEXTOS_DIVIDA.rotuloMedidor,
    rotuloLimite: TEXTOS_DIVIDA.rotuloLimite,
    valoresSegmentos: null,
    ...baseLegalDoLimite(divida),
  };
};

/** Casas decimais a mais que o percentual pode precisar para não parecer igual a um corte (limite ou alerta) que ele já passou. */
const CORTE_LIMITE_PERCENTUAL = 100;
const CASAS_DECIMAIS_MAXIMAS = 6;
const PROXIMIDADE_DO_CORTE = 0.05;

/**
 * Percentual do limite com 2 casas; perto de um corte (limite ou alerta) que o valor já ultrapassou, mostra mais casas
 * até a diferença aparecer, para a tela nunca dizer "100,00%" e "acima do limite" ao mesmo tempo.
 */
export const formatarPercentualDoLimite = (
  percentual: number,
  cortes: Array<number | null | undefined>,
): string => {
  const proximos = cortes.filter(
    (corte): corte is number =>
      typeof corte === "number" &&
      corte !== percentual &&
      Math.abs(percentual - corte) < PROXIMIDADE_DO_CORTE,
  );
  const casas = Array.from(
    { length: CASAS_DECIMAIS_MAXIMAS - 2 },
    (_, indice) => indice + 3,
  ).find((candidata) =>
    proximos.every(
      (corte) => percentual.toFixed(candidata) !== corte.toFixed(candidata),
    ),
  );
  return fmtPercent(
    percentual,
    proximos.length === 0 ? 2 : (casas ?? CASAS_DECIMAIS_MAXIMAS),
  );
};

/** Valor da dívida líquida sem sinal de menos: negativo vira a frase do credor ("a mais do que devia"). */
const mancheteDoValorInformado = (dividaConsolidadaLiquida: number): string =>
  dividaConsolidadaLiquida < 0
    ? TEXTOS_DIVIDA.manchetes.credor(fmtCompact(-dividaConsolidadaLiquida))
    : fmtCompact(dividaConsolidadaLiquida);

/** Manchete e lei citada de cada estado com percentual; só perto e acima do limite citam a LRF. */
const textoEstadoComPercentual = (
  status: LrfDividaEntrada["statusDivida"],
  percentual: string,
): { manchete: string; linkLei: LinkLegalModel | null } => {
  if (status === "acima_do_limite") {
    return {
      manchete: TEXTOS_DIVIDA.manchetes.acimaDoLimite(percentual),
      linkLei: {
        texto: TEXTOS_DIVIDA.linkLrfArt31,
        url: urlLegislacao("lrf", "art31"),
      },
    };
  }
  if (status === "perto_do_limite") {
    return {
      manchete: TEXTOS_DIVIDA.manchetes.pertoDoLimite(percentual),
      linkLei: {
        texto: TEXTOS_DIVIDA.linkLrfArt59,
        url: urlLegislacao("lrf", "art59"),
      },
    };
  }
  return {
    manchete: TEXTOS_DIVIDA.manchetes.abaixoDoAlerta(percentual),
    linkLei: null,
  };
};

/**
 * Seção da dívida: o percentual do limite é cálculo do portal e diz que é cálculo; sem limite cadastrado, sem
 * percentual ou com o dado a conferir, nunca há "dentro do limite". Sem dívida publicada no ano, não há seção.
 */
export const montarSecaoDivida = (
  divida: LrfDividaEntrada | null | undefined,
): SecaoDividaModel | null => {
  if (!divida || divida.statusDivida === "sem_limite_cadastrado") return null;
  const periodo = periodoRotulo(divida);
  const notasRelatorio: string[] = [
    ...(divida.periodicidade === "semestral"
      ? [TEXTOS_DIVIDA.notaSemestral]
      : []),
    ...(divida.origemAnexo === "simplificado"
      ? [TEXTOS_DIVIDA.notaSimplificado]
      : []),
  ];
  const detalhes = montarDetalhes(divida);
  const base = {
    emAlerta: false,
    medidor: null,
    notaPercentual: null,
    links: [],
    detalhes,
  };

  if (divida.ocultoPorAnoAnterior) {
    return {
      ...base,
      detalhes: null,
      estado: "oculto_por_ano_anterior",
      manchete: TEXTOS_PERIODO_OCULTO.manchete,
      linhaReais: null,
      notas: [TEXTOS_PERIODO_OCULTO.motivo],
    };
  }
  if (divida.statusDivida === "dado_a_conferir") {
    return {
      ...base,
      estado: "dado_a_conferir",
      manchete: mancheteDoValorInformado(divida.dividaConsolidadaLiquida),
      linhaReais: [{ texto: TEXTOS_DIVIDA.linhaReaisInformada(periodo) }],
      notas: [TEXTOS_DIVIDA.notaDadoAConferir, ...notasRelatorio],
    };
  }
  if (divida.statusDivida === "divida_liquida_negativa") {
    return {
      ...base,
      estado: "credor",
      manchete: mancheteDoValorInformado(divida.dividaConsolidadaLiquida),
      linhaReais: [{ texto: TEXTOS_DIVIDA.notaCredor(periodo) }],
      notas: notasRelatorio,
    };
  }
  if (
    divida.percentualDoLimite === null ||
    divida.limitePercentualReceita === null
  ) {
    return null;
  }

  const percentual = formatarPercentualDoLimite(divida.percentualDoLimite, [
    CORTE_LIMITE_PERCENTUAL,
    divida.alertaPercentualDoLimite,
  ]);
  const acima = divida.statusDivida === "acima_do_limite";
  const perto = divida.statusDivida === "perto_do_limite";
  const { manchete, linkLei } = textoEstadoComPercentual(
    divida.statusDivida,
    percentual,
  );
  return {
    ...base,
    estado: "barra",
    emAlerta: acima || perto,
    manchete,
    linhaReais: TEXTOS_DIVIDA.linhaReais(
      fmtCompact(divida.dividaConsolidadaLiquida),
      periodo,
    ),
    medidor: montarMedidor(divida, {
      percentual: divida.percentualDoLimite,
      percentualTexto: percentual,
      limitePercentualReceita: divida.limitePercentualReceita,
      emAlerta: acima || perto,
    }),
    notaPercentual: TEXTOS_DIVIDA.notaPercentual,
    notas: [...(acima ? [TEXTOS_DIVIDA.notaAcima] : []), ...notasRelatorio],
    links: linkLei ? [linkLei] : [],
  };
};
