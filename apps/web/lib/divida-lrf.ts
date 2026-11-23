import type { RgfDividaAnoDTO } from "@transparencia/db";
import { fmtCompact, fmtPercent } from "@transparencia/ui";
import { urlLegislacao } from "@/lib/constants/legislacao";
import type { MedidorLimiteModel } from "@/lib/situacao-cidade";

/** Textos da dívida da Prefeitura (`/orcamento#divida` e card da home), num lugar só para a revisão de linguagem e jurídica. */
export const TEXTOS_DIVIDA = {
  eyebrow: "Dívida",
  pergunta: "A Prefeitura deve mais do que tem?",
  descricao:
    "Quanto a Prefeitura deve, descontado o dinheiro e os valores a receber, comparado ao limite da lei.",
  rotuloMedidor: "Dívida",
  rotuloLimite: "Limite legal",
  notaPercentual:
    "O percentual é calculado por nós: dívida líquida dividida pelo limite em reais. Fonte: Siconfi (RGF).",
  notaAcima: "Merece atenção; vale conferir o relatório no Siconfi.",
  notaCredor:
    "No fim do período, a Prefeitura tinha mais dinheiro e valores a receber do que dívidas.",
  notaDadoAConferir:
    "Esses valores parecem inconsistentes com os períodos vizinhos. Vale conferir no Siconfi.",
  notaSemestral: "Esta Prefeitura publica o relatório a cada seis meses.",
  notaSimplificado:
    "Relatório simplificado: só mostra a dívida líquida e o limite, sem o detalhe.",
  baseLegalLimiteFallback: "Resolução do Senado Federal nº 40/2001",
  linkLrfArt31: "Lei de Responsabilidade Fiscal, art. 31",
  linkLrfArt59: "Lei de Responsabilidade Fiscal, art. 59, §1º, III",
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
      `Perto do limite: ${percentual} do limite legal.`,
    acimaDoLimite: (percentual: string) =>
      `Acima do limite legal: ${percentual} do limite.`,
    credor: (valor: string) => `${valor} a mais do que devia`,
  },
  linhaReais: (valor: string, periodo: string) =>
    `Dívida líquida de ${valor} no fim do ${periodo}`,
  linhaReaisInformada: (periodo: string) =>
    `Dívida líquida informada pela Prefeitura ao Tesouro no fim do ${periodo}`,
  percentualDaReceita: (percentual: string) =>
    `Cálculo do portal: a dívida líquida equivale a ${percentual} da receita corrente líquida do período.`,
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
  linkDefinicao: LinkLegalModel | null;
}

/** Seção "A Prefeitura deve mais do que tem?": número-chave, régua do limite, notas em `caption` e composição. */
export interface SecaoDividaModel {
  estado: "barra" | "credor" | "dado_a_conferir";
  /** Perto ou acima do limite: o card da home só existe nesses casos. */
  emAlerta: boolean;
  manchete: string;
  linhaReais: string | null;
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
    linkDefinicao: divida.baseLegalLimite?.urlBaseLegal
      ? {
          texto: detalhes.linkDefinicao,
          url: divida.baseLegalLimite.urlBaseLegal,
        }
      : null,
  };
};

interface ParametrosMedidor {
  percentual: number;
  limitePercentualReceita: number;
  emAlerta: boolean;
}

const montarMedidor = (
  divida: LrfDividaEntrada,
  { percentual, limitePercentualReceita, emAlerta }: ParametrosMedidor,
): MedidorLimiteModel => {
  const aplicadoTexto = `${fmtPercent(percentual)} do limite`;
  const limiteTexto = `${fmtPercent(limitePercentualReceita)} da receita`;
  return {
    pergunta: TEXTOS_DIVIDA.pergunta,
    texto: `${TEXTOS_DIVIDA.rotuloMedidor}: ${aplicadoTexto}; ${TEXTOS_DIVIDA.rotuloLimite}: ${limiteTexto}.`,
    aplicadoTexto,
    limiteTexto,
    barraPercentual: Math.min(Math.max(percentual, 0), 100),
    tracoLimitePercentual: 100,
    emAlerta,
    rotuloAplicado: TEXTOS_DIVIDA.rotuloMedidor,
    valoresTexto: null,
    baseLegal:
      divida.baseLegalLimite?.baseLegal ??
      TEXTOS_DIVIDA.baseLegalLimiteFallback,
    urlBaseLegal: divida.baseLegalLimite?.urlBaseLegal ?? null,
  };
};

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

  if (divida.statusDivida === "dado_a_conferir") {
    return {
      ...base,
      estado: "dado_a_conferir",
      manchete: fmtCompact(divida.dividaConsolidadaLiquida),
      linhaReais: TEXTOS_DIVIDA.linhaReaisInformada(periodo),
      notas: [TEXTOS_DIVIDA.notaDadoAConferir, ...notasRelatorio],
    };
  }
  if (divida.statusDivida === "divida_liquida_negativa") {
    return {
      ...base,
      estado: "credor",
      manchete: TEXTOS_DIVIDA.manchetes.credor(
        fmtCompact(Math.abs(divida.dividaConsolidadaLiquida)),
      ),
      linhaReais: TEXTOS_DIVIDA.notaCredor,
      notas: notasRelatorio,
    };
  }
  if (
    divida.percentualDoLimite === null ||
    divida.limitePercentualReceita === null
  ) {
    return null;
  }

  const percentual = fmtPercent(divida.percentualDoLimite);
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
      limitePercentualReceita: divida.limitePercentualReceita,
      emAlerta: acima || perto,
    }),
    notaPercentual: TEXTOS_DIVIDA.notaPercentual,
    notas: [...(acima ? [TEXTOS_DIVIDA.notaAcima] : []), ...notasRelatorio],
    links: linkLei ? [linkLei] : [],
  };
};
