import type {
  MotivoAtencaoArea,
  ResumoObrasDTO,
  RgfDividaAnoDTO,
  SituacaoAreaDTO,
  SituacaoHomeDTO,
} from "@transparencia/db";
import { fmtCompact, fmtDate, fmtNumber, fmtPercent } from "@transparencia/ui";
import type { EducacaoResumoCardData } from "@/components/educacao-resumo-card";
import {
  FONTES_OFICIAIS,
  type FonteOficial,
} from "@/lib/constants/fontes-oficiais";
import { urlLegislacao } from "@/lib/constants/legislacao";
import { temEducacaoDestaque } from "@/lib/educacao-destaque";

export type AreaSituacao = "saude" | "obras" | "educacao" | "lrf" | "emendas";
export type StatusFarmaciaCard = "conforme" | "apagao" | "indisponivel";
export type TomCardSituacao = "neutro" | "atencao";
export type EstadoApoioMinimo = "normal" | "parcial" | "abaixo";
export type SentidoVariacao = "subiu" | "caiu";

export interface MinimoLegalEntrada {
  limite: number | null;
  percentualAplicado: number | null;
  baseLegal: string | null;
  urlBaseLegal: string | null;
}

/** Linha de apoio com a régua legal (mínimo exigido) que sustenta a manchete. */
export interface ApoioMinimoModel {
  pergunta: string;
  estado: EstadoApoioMinimo;
  texto: string;
  /** Percentuais já formatados, para o par "Aplicado / Exigido por lei" acima da barra. */
  aplicadoTexto: string;
  limiteTexto: string;
  /** Largura da barra aplicada, em escala de 0 a 100%. */
  barraPercentual: number;
  /** Posição do traço do mínimo, em escala de 0 a 100%. */
  tracoMinimoPercentual: number;
  baseLegal: string | null;
  urlBaseLegal: string | null;
}

/** Emendas federais da cidade no ano do pagamento, como o `@transparencia/db` entrega; o card só escolhe o que mostrar. */
export interface EmendasResumoEntrada {
  ano: number;
  recebidoFavorecido: number;
  pagoEmenda: number;
  quantidadeEmendas: number;
  quantidadeChegou: number;
  /** Data (aaaa-mm-dd) do Portal da Transparência da União de onde vêm os valores; nulo se a fonte não informa. */
  dataArquivo?: string | null;
}

/** Último RGF de despesa com pessoal do ano, como o `@transparencia/db` entrega; o card só escolhe o que mostrar. */
export interface LrfPessoalEntrada {
  periodo: number;
  periodicidade: "quadrimestral" | "semestral";
  ano: number;
  percentualDespesaPessoal: number;
  /** Despesa com pessoal dos 12 meses até o fim do período, em reais, como no RGF. */
  despesaPessoal12Meses: number;
  /** Receita corrente líquida ajustada do RGF, em reais. */
  receitaCorrenteLiquidaAjustada: number;
  statusLrf: "normal" | "alerta" | "prudencial" | "excedido" | null;
  limites: { maximo: number; prudencial: number; alerta: number } | null;
  /** A receita do período foge dos períodos vizinhos (indício de erro do ente na fonte): sem barra e sem veredito. */
  dadoAConferir?: boolean;
}

/** Último RGF com a dívida consolidada líquida do ano, como o `@transparencia/db` entrega; o card só escolhe o que mostrar. */
export interface LrfDividaEntrada {
  ano: number;
  periodo: number;
  periodicidade: "quadrimestral" | "semestral";
  origemAnexo: "divida_consolidada" | "simplificado";
  /** Composição do Anexo 02; `null` no demonstrativo simplificado, que não traz o detalhe. */
  dividaConsolidada?: number | null;
  deducoesDividaConsolidada?: number | null;
  dividaConsolidadaLiquida: number;
  /** Dívida líquida ÷ receita corrente líquida ajustada, em %; cálculo do portal, só para "Ver detalhes". */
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

/** Converte a dívida do ano do `@transparencia/db` na entrada do bloco; sem RGF no ano, não há bloco. */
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

/** Bloco "Dívida da Prefeitura": barra só quando há percentual do limite e o dado é confiável. */
export interface DividaCardModel {
  estado: "barra" | "sem_barra" | "dado_a_conferir";
  pergunta: string;
  /** Rótulo do estado, em linguagem comum. */
  texto: string;
  barra: {
    aplicadoTexto: string;
    limiteTexto: string;
    barraPercentual: number;
    tracoLimitePercentual: number;
    /** `warn` perto do limite e acima dele; `brand` abaixo do alerta. */
    tom: "brand" | "warn";
  } | null;
  /** Valores em reais do mesmo RGF, em uma frase. */
  valoresTexto: string | null;
  /** Observações em `caption`, na ordem de leitura. */
  notas: string[];
  links: LinkLegalModel[];
}

/** Barra do limite máximo (ex.: gasto com pessoal): o par "Aplicado / Limite legal" e os valores em reais que a sustentam. */
export interface MedidorLimiteModel {
  pergunta: string;
  texto: string;
  aplicadoTexto: string;
  limiteTexto: string;
  barraPercentual: number;
  tracoLimitePercentual: number;
  /** Acima do limite legal a barra muda de tom; abaixo, segue neutra. */
  acimaDoLimite: boolean;
  /** Valores em reais do mesmo RGF, em uma frase; `null` quando não há. */
  valoresTexto: string | null;
  baseLegal: string;
  urlBaseLegal: string;
}

export interface SituacaoCidadeCardModel {
  area: AreaSituacao;
  eyebrow: string;
  pergunta: string;
  /** Resposta curta em `stat-value`; `null` quando o card só tem a linha de apoio. */
  manchete: string | null;
  /** Complemento da manchete (ex.: "era 5,4"); `null` quando não há. */
  complemento: string | null;
  /** Sentido da variação, desenhado como seta ao lado do complemento. */
  sentidoComplemento: SentidoVariacao | null;
  fontes: FonteOficial[];
  /** Observação depois das fontes (ex.: a meta do Ideb); `null` quando não há. */
  notaOrigem: string | null;
  /** Linha de texto simples logo abaixo da manchete (ex.: posição no estado); `null` quando não há. */
  linhaComplementar: string | null;
  /** Aviso de que a manchete não é do ano escolhido; `null` quando é. */
  notaPeriodo: string | null;
  apoio: ApoioMinimoModel | null;
  /** Barra do limite legal máximo à direita do card; `null` quando não há. */
  medidorLimite: MedidorLimiteModel | null;
  /** Dívida da Prefeitura, abaixo da barra de pessoal na coluna direita; `null` sem dívida publicada. */
  dividaCard: DividaCardModel | null;
  /** Motivo escrito da etiqueta "Merece atenção"; `null` = sem etiqueta. */
  motivoAtencao: string | null;
  tom: TomCardSituacao;
  detailUrl: string;
  /** Âncora do card na página (`#id`); `null` quando não há. */
  ancora: string | null;
}

export interface BuildSituacaoCidadeParams {
  situacao: SituacaoHomeDTO;
  ano: number;
  farmaciaStatus: StatusFarmaciaCard;
  /** Data (ISO) da posição de estoque mais recente divulgada. */
  farmaciaDataPosicao: string | null;
  isCurrentYear: boolean;
  minimoSaude: MinimoLegalEntrada | null;
  resumoObras: ResumoObrasDTO | null;
  educacaoResumo: EducacaoResumoCardData | null;
  minimoEducacao: MinimoLegalEntrada | null;
  saudeDetailUrl: string;
  obrasDetailUrl: string;
  educacaoDetailUrl: string;
  /** Sem RGF no ano, o card da LRF não existe. */
  lrfPessoal?: LrfPessoalEntrada | null;
  /** Sem dívida publicada no ano, o bloco da dívida não aparece (nunca "dentro do limite" sem dado). */
  lrfDivida?: LrfDividaEntrada | null;
  lrfDetailUrl?: string;
  /** Sem emendas federais para a cidade (ou consulta que falhou), o card não existe. */
  emendasResumo?: EmendasResumoEntrada | null;
  emendasDetailUrl?: string;
}

const MOTIVO_TEXTO_FIXO: Record<
  Exclude<MotivoAtencaoArea, "obra_paralisada">,
  string
> = {
  abaixo_minimo: "Aplicou menos que o mínimo exigido no ano.",
};

const textoMotivoObras = (paralisadas: number): string =>
  paralisadas === 1
    ? "1 obra está parada."
    : `${fmtNumber(paralisadas)} obras estão paradas.`;

const textoMotivo = (
  situacao: SituacaoAreaDTO,
  paralisadas: number,
): string | null => {
  if (!situacao.emAtencao || !situacao.motivo) return null;
  if (situacao.motivo === "obra_paralisada") {
    return textoMotivoObras(paralisadas);
  }
  return MOTIVO_TEXTO_FIXO[situacao.motivo];
};

const montarApoioMinimo = (
  pergunta: string,
  situacao: SituacaoAreaDTO,
  minimo: MinimoLegalEntrada | null,
): ApoioMinimoModel | null => {
  const { estado } = situacao;
  if (estado !== "normal" && estado !== "parcial" && estado !== "abaixo") {
    return null;
  }
  const aplicado = minimo?.percentualAplicado;
  const limite = minimo?.limite;
  if (!minimo || aplicado == null || limite == null) return null;
  const aplicadoTexto = fmtPercent(aplicado, 1);
  const limiteTexto = fmtPercent(limite, 1);
  const textos: Record<EstadoApoioMinimo, string> = {
    normal: `Sim: ${aplicadoTexto} aplicados (mínimo de ${limiteTexto}).`,
    parcial: `Em andamento: ${aplicadoTexto} aplicados até agora (mínimo de ${limiteTexto} no ano).`,
    abaixo: `Ainda não: ${aplicadoTexto} aplicados (mínimo de ${limiteTexto}).`,
  };
  return {
    pergunta,
    estado,
    texto: textos[estado],
    aplicadoTexto,
    limiteTexto,
    barraPercentual: Math.min(Math.max(aplicado, 0), 100),
    tracoMinimoPercentual: Math.min(Math.max(limite, 0), 100),
    baseLegal: minimo.baseLegal,
    urlBaseLegal: minimo.urlBaseLegal,
  };
};

const tomDoCard = (
  motivoAtencao: string | null,
  apoio: ApoioMinimoModel | null,
): TomCardSituacao => {
  if (motivoAtencao || apoio?.estado === "abaixo") return "atencao";
  return "neutro";
};

const FONTES_SAUDE: FonteOficial[] = [
  FONTES_OFICIAIS.bnafar,
  FONTES_OFICIAIS.siops,
];
const FONTES_LRF: FonteOficial[] = [FONTES_OFICIAIS.siconfi];
const FONTES_EMENDAS: FonteOficial[] = [FONTES_OFICIAIS.cguEmendas];
const FONTES_OBRAS: FonteOficial[] = [FONTES_OFICIAIS.obrasgov];
const FONTES_EDUCACAO: FonteOficial[] = [
  FONTES_OFICIAIS.ideb,
  FONTES_OFICIAIS.siope,
];

const PERGUNTA_SAUDE = "Tem remédio no posto de saúde?";
const PERGUNTA_OBRAS = "As obras da cidade estão andando?";
const PERGUNTA_EDUCACAO = "A educação da cidade está melhorando?";
const PERGUNTA_LRF = "A Prefeitura respeita o limite de gasto com pessoal?";
const PERGUNTA_EMENDAS = "Quanto dinheiro de emendas federais chegou à cidade?";

const mancheteSaude = (
  status: StatusFarmaciaCard,
  dataPosicao: string | null,
): string | null => {
  if (status === "conforme" && dataPosicao)
    return `Estoque atualizado em ${fmtDate(dataPosicao)}`;
  if (status === "conforme") return "Estoque divulgado em dia";
  if (status === "apagao") return "Sem informação de estoque";
  return null;
};

/**
 * Card de saúde. Com a farmácia `indisponivel` o mínimo vira a manchete única do card
 * (proposta da Story 27.2); sem mínimo também, o card some.
 */
const montarCardSaude = (
  params: BuildSituacaoCidadeParams,
): SituacaoCidadeCardModel | null => {
  const {
    situacao,
    farmaciaStatus,
    farmaciaDataPosicao,
    minimoSaude,
    saudeDetailUrl,
  } = params;
  const apoio = montarApoioMinimo(
    "A Prefeitura aplica o mínimo exigido em saúde?",
    situacao.saude,
    minimoSaude,
  );
  const manchete = mancheteSaude(farmaciaStatus, farmaciaDataPosicao);
  if (!manchete && !apoio) return null;
  const motivoAtencao = textoMotivo(situacao.saude, 0);
  return {
    area: "saude",
    eyebrow: "Saúde",
    pergunta: manchete ? PERGUNTA_SAUDE : (apoio?.pergunta ?? PERGUNTA_SAUDE),
    manchete: manchete ?? apoio?.texto ?? null,
    complemento: null,
    sentidoComplemento: null,
    // Sem farmácia o card vem só do mínimo, que é do SIOPS: BNAFAR e Hórus não entram.
    fontes: manchete ? FONTES_SAUDE : [FONTES_OFICIAIS.siops],
    notaOrigem: null,
    linhaComplementar: null,
    // O estoque é sempre o de hoje: em ano encerrado o card avisa.
    notaPeriodo:
      manchete && !params.isCurrentYear
        ? `Situação atual, não de ${params.ano}.`
        : null,
    apoio,
    medidorLimite: null,
    dividaCard: null,
    motivoAtencao,
    tom:
      farmaciaStatus === "apagao" ? "neutro" : tomDoCard(motivoAtencao, apoio),
    detailUrl: saudeDetailUrl,
    ancora: null,
  };
};

const contagemObras = (
  quantidade: number,
  singular: string,
  plural: string,
): string =>
  quantidade === 1 ? `1 ${singular}` : `${fmtNumber(quantidade)} ${plural}`;

/**
 * Manchete do card de obras. Com obra andando ou parada, a manchete é o que está
 * em andamento; sem nenhuma das duas, mostra as não iniciadas (ou as concluídas)
 * em vez de um "0 em andamento" vazio.
 */
const mancheteObras = (
  resumo: ResumoObrasDTO,
  temEtiqueta: boolean,
): { manchete: string; complemento: string | null } => {
  const { emExecucao, paralisadas, cadastradas, concluidas } = resumo;
  if (emExecucao > 0 || paralisadas > 0) {
    const paradas =
      paralisadas === 0
        ? "nenhuma parada"
        : contagemObras(paralisadas, "parada", "paradas");
    return {
      manchete: `${fmtNumber(emExecucao)} em andamento`,
      // Com a etiqueta, o motivo já diz quantas estão paradas; não repetir.
      complemento: temEtiqueta ? null : paradas,
    };
  }
  const concluidasTexto =
    concluidas > 0
      ? contagemObras(concluidas, "concluída", "concluídas")
      : null;
  if (cadastradas > 0) {
    return {
      manchete: contagemObras(cadastradas, "não iniciada", "não iniciadas"),
      complemento: concluidasTexto,
    };
  }
  return {
    manchete: concluidasTexto ?? "Nenhuma obra em andamento",
    complemento: null,
  };
};

const montarCardObras = (
  params: BuildSituacaoCidadeParams,
): SituacaoCidadeCardModel | null => {
  const { situacao, resumoObras, obrasDetailUrl } = params;
  if (!resumoObras || resumoObras.totalObras <= 0) return null;
  const { paralisadas } = resumoObras;
  const motivoAtencao = textoMotivo(situacao.obras, paralisadas);
  const { manchete, complemento } = mancheteObras(
    resumoObras,
    motivoAtencao !== null,
  );
  return {
    area: "obras",
    eyebrow: "Obras",
    pergunta: PERGUNTA_OBRAS,
    manchete,
    complemento,
    sentidoComplemento: null,
    fontes: FONTES_OBRAS,
    notaOrigem: null,
    linhaComplementar: null,
    notaPeriodo: null,
    apoio: null,
    medidorLimite: null,
    dividaCard: null,
    motivoAtencao,
    tom: tomDoCard(motivoAtencao, null),
    detailUrl: obrasDetailUrl,
    ancora: null,
  };
};

const complementoIdeb = (resumo: EducacaoResumoCardData): string | null => {
  const anterior = resumo.notaAnteriorValorTexto;
  if (!anterior) return null;
  if (resumo.evolucaoTom === "neutro") return `Era ${anterior}`;
  return `era ${anterior}`;
};

const sentidoIdeb = (
  resumo: EducacaoResumoCardData,
): SentidoVariacao | null => {
  if (!resumo.notaAnteriorValorTexto) return null;
  if (resumo.evolucaoTom === "atencao") return "caiu";
  if (resumo.evolucaoTom === "destaque") return "subiu";
  return null;
};

export const ROTULO_SENTIDO: Record<SentidoVariacao, string> = {
  subiu: "subiu",
  caiu: "caiu",
};

const montarCardEducacao = (
  params: BuildSituacaoCidadeParams,
): SituacaoCidadeCardModel | null => {
  const { situacao, educacaoResumo, minimoEducacao, educacaoDetailUrl } =
    params;
  if (!temEducacaoDestaque(educacaoResumo)) return null;
  const apoio = montarApoioMinimo(
    "A Prefeitura aplica o mínimo exigido em educação?",
    situacao.educacao,
    minimoEducacao,
  );
  const motivoAtencao = textoMotivo(situacao.educacao, 0);
  const manchete = `Ideb ${educacaoResumo.notaIdebTexto}`;
  const complemento = complementoIdeb(educacaoResumo);
  const sentidoComplemento = sentidoIdeb(educacaoResumo);
  return {
    area: "educacao",
    eyebrow: "Educação",
    pergunta: PERGUNTA_EDUCACAO,
    manchete,
    complemento,
    sentidoComplemento,
    fontes: FONTES_EDUCACAO,
    notaOrigem: educacaoResumo.metaTexto
      ? `${educacaoResumo.metaTexto}.`
      : null,
    linhaComplementar: educacaoResumo.rankingFraseEstado ?? null,
    notaPeriodo: null,
    apoio,
    medidorLimite: null,
    dividaCard: null,
    motivoAtencao,
    tom: tomDoCard(motivoAtencao, apoio),
    detailUrl: educacaoDetailUrl,
    ancora: null,
  };
};

const textoSituacaoLrf = (lrf: LrfPessoalEntrada): string | null => {
  const { limites, statusLrf } = lrf;
  if (lrf.dadoAConferir) return NOTA_DADO_A_CONFERIR;
  if (!limites) return null;
  const maximo = fmtPercent(limites.maximo);
  if (statusLrf === "excedido") return `Acima do limite legal de ${maximo}.`;
  if (statusLrf === "prudencial")
    return `Acima do limite prudencial (${fmtPercent(limites.prudencial)}); o limite legal é ${maximo}.`;
  if (statusLrf === "alerta")
    return `Acima do limite de alerta (${fmtPercent(limites.alerta)}); o limite legal é ${maximo}.`;
  if (statusLrf === "normal") return `Dentro do limite legal de ${maximo}.`;
  return null;
};

const periodoLrf = (lrf: {
  periodo: number;
  periodicidade: "quadrimestral" | "semestral";
  ano: number;
}): string =>
  `${lrf.periodo}º ${lrf.periodicidade === "semestral" ? "semestre" : "quadrimestre"} de ${lrf.ano}`;

export const PERGUNTA_DIVIDA = "A dívida da Prefeitura passou do limite?";

/** Aviso quando a receita do período foge dos vizinhos: mostra o valor oficial, sem barra e sem veredito. */
export const NOTA_DADO_A_CONFERIR =
  "O valor informado pela Prefeitura ao Tesouro para este período parece inconsistente com os períodos vizinhos. Por isso não o comparamos com o limite. Vale conferir o relatório no Siconfi.";

const textoEstadoDivida = (
  divida: LrfDividaEntrada,
  percentual: number,
): { texto: string; nota: string | null; linkExtra: LinkLegalModel | null } => {
  const percentualTexto = fmtPercent(percentual);
  if (divida.statusDivida === "acima_do_limite") {
    return {
      texto: `Acima do limite legal: ${percentualTexto} do limite.`,
      nota: "A dívida passou do limite no fim deste período. A lei dá três quadrimestres para voltar ao limite. Merece atenção; vale conferir o relatório no Siconfi.",
      linkExtra: {
        texto: "Lei de Responsabilidade Fiscal, art. 31",
        url: urlLegislacao("lrf", "art31"),
      },
    };
  }
  if (divida.statusDivida === "perto_do_limite") {
    const alerta = fmtPercent(divida.alertaPercentualDoLimite ?? 0);
    return {
      texto: `Perto do limite: ${percentualTexto} do limite legal.`,
      nota: `A dívida está perto do limite (mais de ${alerta}). Nesse nível o Tribunal de Contas costuma avisar a Prefeitura.`,
      linkExtra: {
        texto: "Lei de Responsabilidade Fiscal, art. 59, §1º, III",
        url: urlLegislacao("lrf", "art59"),
      },
    };
  }
  return {
    texto: `${percentualTexto} do limite legal.`,
    nota: null,
    linkExtra: null,
  };
};

/**
 * Bloco da dívida: percentual do limite é cálculo do portal e diz que é cálculo; sem dado, sem limite
 * cadastrado ou com o dado a conferir, nunca há "dentro do limite".
 */
export const montarBlocoDivida = (
  divida: LrfDividaEntrada | null | undefined,
): DividaCardModel | null => {
  if (!divida || divida.statusDivida === "sem_limite_cadastrado") return null;
  const periodo = periodoLrf(divida);
  const notaRelatorio = [
    divida.periodicidade === "semestral"
      ? "Esta Prefeitura publica o relatório a cada seis meses."
      : null,
    divida.origemAnexo === "simplificado"
      ? "Relatório simplificado: só mostra a dívida líquida e o limite, sem o detalhe."
      : null,
  ].filter((nota): nota is string => nota !== null);
  const valorInformado = `Dívida líquida informada: ${fmtCompact(divida.dividaConsolidadaLiquida)} no fim do ${periodo}.`;
  const base = { pergunta: PERGUNTA_DIVIDA, barra: null, links: [] };

  if (divida.statusDivida === "dado_a_conferir") {
    return {
      ...base,
      estado: "dado_a_conferir",
      texto: valorInformado,
      valoresTexto: null,
      notas: [NOTA_DADO_A_CONFERIR, ...notaRelatorio],
    };
  }
  if (divida.statusDivida === "divida_liquida_negativa") {
    return {
      ...base,
      estado: "sem_barra",
      texto:
        "No fim do período, a Prefeitura tinha em caixa e a receber mais do que devia. Por isso a dívida líquida ficou abaixo de zero e não há percentual do limite.",
      valoresTexto: valorInformado,
      notas: notaRelatorio,
    };
  }
  if (
    divida.percentualDoLimite === null ||
    divida.limitePercentualReceita === null
  ) {
    return null;
  }

  const { texto, nota, linkExtra } = textoEstadoDivida(
    divida,
    divida.percentualDoLimite,
  );
  const linkLimite = divida.baseLegalLimite?.urlBaseLegal
    ? {
        texto:
          divida.baseLegalLimite.baseLegal ?? "Resolução do Senado Federal",
        url: divida.baseLegalLimite.urlBaseLegal,
      }
    : null;
  return {
    ...base,
    estado: "barra",
    texto,
    barra: {
      aplicadoTexto: `${fmtPercent(divida.percentualDoLimite)} do limite`,
      limiteTexto: `${fmtPercent(divida.limitePercentualReceita)} da receita`,
      barraPercentual: Math.min(Math.max(divida.percentualDoLimite, 0), 100),
      tracoLimitePercentual: 100,
      tom: divida.statusDivida === "abaixo_do_alerta" ? "brand" : "warn",
    },
    valoresTexto:
      divida.limiteDividaReais === null
        ? valorInformado
        : `${valorInformado.replace(/\.$/, "")}, para um limite de ${fmtCompact(divida.limiteDividaReais)}.`,
    notas: [
      ...(nota ? [nota] : []),
      `O percentual é calculado por nós: dívida consolidada líquida dividida pelo limite legal (${fmtPercent(divida.limitePercentualReceita)} da receita corrente líquida do período). Não é o percentual que aparece no relatório da Prefeitura. Fonte: Siconfi (RGF).`,
      ...notaRelatorio,
    ],
    links: [linkLimite, linkExtra].filter(
      (link): link is LinkLegalModel => link !== null,
    ),
  };
};

/** Barra do limite legal com os valores do RGF; sem limite do ano cadastrado, não há régua e a barra some. */
const montarMedidorLimiteLrf = (
  lrf: LrfPessoalEntrada,
): MedidorLimiteModel | null => {
  const { limites, percentualDespesaPessoal } = lrf;
  if (!limites || lrf.dadoAConferir) return null;
  const aplicadoTexto = fmtPercent(percentualDespesaPessoal, 2);
  const limiteTexto = fmtPercent(limites.maximo, 2);
  return {
    pergunta: PERGUNTA_LRF,
    texto: `${aplicadoTexto} da receita em gasto com pessoal; limite legal de ${limiteTexto}.`,
    aplicadoTexto,
    limiteTexto,
    barraPercentual: Math.min(Math.max(percentualDespesaPessoal, 0), 100),
    tracoLimitePercentual: Math.min(Math.max(limites.maximo, 0), 100),
    acimaDoLimite: percentualDespesaPessoal > limites.maximo,
    valoresTexto: `${fmtCompact(lrf.despesaPessoal12Meses)} em gasto com pessoal nos 12 meses até o fim do ${periodoLrf(lrf)}, para uma receita corrente líquida de ${fmtCompact(lrf.receitaCorrenteLiquidaAjustada)}. Valores oficiais do RGF.`,
    baseLegal: "Lei de Responsabilidade Fiscal, art. 20",
    urlBaseLegal: urlLegislacao("lrf", "art20"),
  };
};

/** Card da LRF: o percentual oficial do RGF (Siconfi) de pessoal, nunca recalculado aqui, e a dívida em bloco próprio, sem veredito único. */
const montarCardLrf = (
  params: BuildSituacaoCidadeParams,
): SituacaoCidadeCardModel | null => {
  const { lrfPessoal, lrfDivida, lrfDetailUrl } = params;
  const dividaCard = montarBlocoDivida(lrfDivida);
  if ((!lrfPessoal && !dividaCard) || !lrfDetailUrl) return null;
  const base = {
    area: "lrf" as const,
    complemento: null,
    sentidoComplemento: null,
    fontes: FONTES_LRF,
    notaPeriodo: null,
    apoio: null,
    motivoAtencao: null,
    tom: "neutro" as const,
    detailUrl: lrfDetailUrl,
    ancora: "limite-pessoal",
    dividaCard,
  };
  if (!lrfPessoal) {
    return {
      ...base,
      eyebrow: "Dívida da Prefeitura",
      pergunta: PERGUNTA_DIVIDA,
      manchete: null,
      notaOrigem:
        "Dados do RGF (Relatório de Gestão Fiscal) enviado pela Prefeitura ao Tesouro.",
      linhaComplementar: null,
      medidorLimite: null,
    };
  }
  const periodo = periodoLrf(lrfPessoal);
  return {
    ...base,
    eyebrow: "Gasto com pessoal",
    pergunta: PERGUNTA_LRF,
    manchete: fmtPercent(lrfPessoal.percentualDespesaPessoal, 2),
    complemento: "da receita",
    notaOrigem: `Número oficial do RGF (${periodo}), enviado pela Prefeitura ao Tesouro; não é calculado por nós.`,
    linhaComplementar: textoSituacaoLrf(lrfPessoal),
    medidorLimite: montarMedidorLimiteLrf(lrfPessoal),
  };
};

/** Manchete e linhas do card de emendas: recebido pela Prefeitura e pelos fundos em destaque; o pago da União nunca se soma. */
const montarCardEmendas = (
  params: BuildSituacaoCidadeParams,
): SituacaoCidadeCardModel | null => {
  const { emendasResumo, emendasDetailUrl } = params;
  if (!emendasResumo || !emendasDetailUrl) return null;
  const { ano, recebidoFavorecido, pagoEmenda, quantidadeEmendas } =
    emendasResumo;
  const semPagamentoNoAno = quantidadeEmendas === 0;
  const semRecebido =
    !semPagamentoNoAno && emendasResumo.quantidadeChegou === 0;
  const manchete = (() => {
    if (semPagamentoNoAno) return `Nenhuma emenda paga em ${ano}`;
    if (semRecebido) return "Nenhum valor recebido ainda";
    return fmtCompact(recebidoFavorecido);
  })();
  return {
    area: "emendas",
    eyebrow: "Emendas federais",
    pergunta: PERGUNTA_EMENDAS,
    manchete,
    complemento:
      semPagamentoNoAno || semRecebido
        ? null
        : `em ${fmtNumber(emendasResumo.quantidadeChegou)} ${emendasResumo.quantidadeChegou === 1 ? "emenda" : "emendas"}`,
    sentidoComplemento: null,
    fontes: FONTES_EMENDAS,
    notaOrigem: emendasResumo.dataArquivo
      ? `Dados de ${fmtDate(emendasResumo.dataArquivo)}.`
      : null,
    linhaComplementar: semPagamentoNoAno
      ? null
      : `Recebido pela Prefeitura e pelos fundos municipais. Segundo a União, o pago nas emendas é de ${fmtCompact(pagoEmenda)}, por outro critério: os dois não se somam.`,
    notaPeriodo: null,
    apoio: null,
    medidorLimite: null,
    dividaCard: null,
    motivoAtencao: null,
    tom: "neutro",
    detailUrl: emendasDetailUrl,
    ancora: "emendas-federais",
  };
};

/** Cards na ordem fixa Saúde, Obras, Educação, LRF, Emendas; área sem dado não gera card. */
export function buildSituacaoCidadeCards(
  params: BuildSituacaoCidadeParams,
): SituacaoCidadeCardModel[] {
  return [
    montarCardSaude(params),
    montarCardObras(params),
    montarCardEducacao(params),
    montarCardLrf(params),
    montarCardEmendas(params),
  ].filter((card): card is SituacaoCidadeCardModel => card !== null);
}
