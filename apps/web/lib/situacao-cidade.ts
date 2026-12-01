import type {
  MotivoAtencaoArea,
  ResumoObrasDTO,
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
import {
  TEXTOS_DADO_A_CONFERIR,
  TEXTOS_PERIODO_OCULTO,
} from "@/lib/dado-a-conferir";
import {
  type LrfDividaEntrada,
  montarSecaoDivida,
  TEXTOS_DIVIDA,
} from "@/lib/divida-lrf";
import { temEducacaoDestaque } from "@/lib/educacao-destaque";
import { linhaComplementarEmendas } from "@/lib/rotulos-emendas-federais";

export type AreaSituacao =
  | "saude"
  | "obras"
  | "educacao"
  | "lrf"
  | "divida"
  | "emendas";
export type StatusFarmaciaCard = "conforme" | "apagao" | "indisponivel";
export type TomCardSituacao = "neutro" | "atencao";
export type EstadoApoioMinimo = "normal" | "parcial" | "abaixo" | "incompleto";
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
  /** A receita do período foge dos vizinhos ou é implausível diante do gasto com pessoal (indício de erro do ente na fonte): sem barra e sem veredito. */
  dadoAConferir?: boolean;
  /** Período marcado de ano anterior ao recente: o card não mostra número nem valores e explica o motivo. */
  ocultoPorAnoAnterior?: boolean;
}

/** Trecho de texto corrido; `destaque` marca os valores-chave (a tela os desenha com `strong`). */
export interface SegmentoTexto {
  texto: string;
  destaque?: boolean;
}

/** Texto sem destaque, para quem só precisa da frase inteira (ex.: linha de card que não destaca valores). */
export const juntarSegmentos = (segmentos: SegmentoTexto[]): string =>
  segmentos.map((segmento) => segmento.texto).join("");

/** Barra do limite máximo (ex.: gasto com pessoal): o par "Aplicado / Limite legal" e os valores em reais que a sustentam. */
export interface MedidorLimiteModel {
  pergunta: string;
  texto: string;
  aplicadoTexto: string;
  limiteTexto: string;
  barraPercentual: number;
  tracoLimitePercentual: number;
  /** Acima do limite legal, ou perto dele no caso da dívida, a barra muda de tom; abaixo, segue neutra. */
  emAlerta: boolean;
  /** Pergunta do indicador em `eyebrow`, acima da régua, como nos mínimos de saúde e educação; `null` = sem. */
  eyebrow: string | null;
  /** Linha de status da régua (ex.: "Em andamento: …"), em `text-sm`; `null` = sem. */
  linhaStatus: string | null;
  /** O par "Aplicado / Limite legal" acima da barra; fora quando a linha de status já diz os dois números. */
  exibirPar: boolean;
  /** Rótulo do valor à esquerda da barra; `null` = "Aplicado". */
  rotuloAplicado: string | null;
  /** Rótulo do valor à direita da barra; `null` = "Limite legal". */
  rotuloLimite: string | null;
  /** Valores em reais do mesmo RGF, em uma frase em partes (os valores vêm com `destaque`); `null` quando não há. */
  valoresSegmentos: SegmentoTexto[] | null;
  baseLegal: string;
  /** `null` quando o seed não traz o link da base legal; a tela mostra só o nome. */
  urlBaseLegal: string | null;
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
  /** Destino do "Ver detalhes" do card da dívida (`/orcamento#divida`). */
  orcamentoDividaUrl?: string;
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

const montarApoioIncompleto = (
  pergunta: string,
  ano: number,
): ApoioMinimoModel => ({
  pergunta,
  estado: "incompleto",
  texto: `Em andamento: ainda não há dados completos de saúde de ${ano}; o percentual aparece quando forem publicados.`,
  aplicadoTexto: "",
  limiteTexto: "",
  barraPercentual: 0,
  tracoMinimoPercentual: 0,
  baseLegal: null,
  urlBaseLegal: null,
});

const montarApoioMinimo = ({
  pergunta,
  situacao,
  minimo,
  ano,
}: {
  pergunta: string;
  situacao: SituacaoAreaDTO;
  minimo: MinimoLegalEntrada | null;
  ano: number;
}): ApoioMinimoModel | null => {
  const { estado } = situacao;
  if (estado === "dados_incompletos")
    return montarApoioIncompleto(pergunta, ano);
  if (estado !== "normal" && estado !== "parcial" && estado !== "abaixo") {
    return null;
  }
  const aplicado = minimo?.percentualAplicado;
  const limite = minimo?.limite;
  if (!minimo || aplicado == null || limite == null) return null;
  const aplicadoTexto = fmtPercent(aplicado, 1);
  const limiteTexto = fmtPercent(limite, 1);
  const textos: Record<"normal" | "parcial" | "abaixo", string> = {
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
/** Pergunta da régua do gasto com pessoal; a do card (`h3`) é `PERGUNTA_LRF`. */
const PERGUNTA_LIMITE_PESSOAL = "O gasto com pessoal passou do limite?";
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
  const apoio = montarApoioMinimo({
    pergunta: "A Prefeitura aplica o mínimo exigido em saúde?",
    situacao: situacao.saude,
    minimo: minimoSaude,
    ano: params.ano,
  });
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
  const apoio = montarApoioMinimo({
    pergunta: "A Prefeitura aplica o mínimo exigido em educação?",
    situacao: situacao.educacao,
    minimo: minimoEducacao,
    ano: params.ano,
  });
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
    motivoAtencao,
    tom: tomDoCard(motivoAtencao, apoio),
    detailUrl: educacaoDetailUrl,
    ancora: null,
  };
};

const textoSituacaoLrf = (lrf: LrfPessoalEntrada): string | null => {
  const { limites, statusLrf } = lrf;
  if (lrf.ocultoPorAnoAnterior) return null;
  if (lrf.dadoAConferir)
    return TEXTOS_DADO_A_CONFERIR.valoresEnviados(
      fmtCompact(lrf.despesaPessoal12Meses),
      fmtCompact(lrf.receitaCorrenteLiquidaAjustada),
      periodoLrf(lrf),
    );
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

/** Aviso quando o dado do período é a conferir (receita fora dos vizinhos ou implausível pelo gasto com pessoal): valor oficial, sem barra e sem veredito. */
export const NOTA_DADO_A_CONFERIR = TEXTOS_DADO_A_CONFERIR.nota;

/** Barra do limite legal com os valores do RGF; sem limite do ano cadastrado, não há régua e a barra some. */
/** Último período do ano no RGF: o 3º quadrimestre ou o 2º semestre. */
const ultimoPeriodoDoAno = (lrf: LrfPessoalEntrada): boolean =>
  lrf.periodo === (lrf.periodicidade === "semestral" ? 2 : 3);

const montarMedidorLimiteLrf = (
  lrf: LrfPessoalEntrada,
): MedidorLimiteModel | null => {
  const { limites, percentualDespesaPessoal } = lrf;
  if (!limites || lrf.dadoAConferir || lrf.ocultoPorAnoAnterior) return null;
  const aplicadoTexto = fmtPercent(percentualDespesaPessoal, 2);
  const limiteTexto = fmtPercent(limites.maximo, 2);
  const andamento = ultimoPeriodoDoAno(lrf) ? "" : "Em andamento: ";
  const linhaStatus = `${andamento}${aplicadoTexto} da receita nos 12 meses até o fim do ${periodoLrf(lrf)} (limite de ${limiteTexto}).`;
  return {
    pergunta: PERGUNTA_LRF,
    texto: linhaStatus,
    aplicadoTexto,
    limiteTexto,
    barraPercentual: Math.min(Math.max(percentualDespesaPessoal, 0), 100),
    tracoLimitePercentual: Math.min(Math.max(limites.maximo, 0), 100),
    emAlerta: percentualDespesaPessoal > limites.maximo,
    eyebrow: PERGUNTA_LIMITE_PESSOAL,
    linhaStatus,
    exibirPar: false,
    rotuloAplicado: null,
    rotuloLimite: null,
    valoresSegmentos: [
      { texto: fmtCompact(lrf.despesaPessoal12Meses), destaque: true },
      {
        texto: " em gasto com pessoal, para uma receita corrente líquida de ",
      },
      { texto: fmtCompact(lrf.receitaCorrenteLiquidaAjustada), destaque: true },
      { texto: ". Valores oficiais do RGF." },
    ],
    baseLegal: "Lei de Responsabilidade Fiscal, art. 20",
    urlBaseLegal: urlLegislacao("lrf", "art20"),
  };
};

/** Card da LRF: o percentual oficial do RGF (Siconfi) de pessoal, nunca recalculado aqui. */
const montarCardLrf = (
  params: BuildSituacaoCidadeParams,
): SituacaoCidadeCardModel | null => {
  const { lrfPessoal, lrfDetailUrl } = params;
  if (!lrfPessoal || !lrfDetailUrl) return null;
  const periodo = periodoLrf(lrfPessoal);
  return {
    area: "lrf",
    eyebrow: "Gasto com pessoal",
    pergunta: PERGUNTA_LRF,
    // Período a conferir: o percentual não é a manchete (a receita informada é suspeita); só os valores enviados.
    manchete: (() => {
      if (lrfPessoal.ocultoPorAnoAnterior)
        return TEXTOS_PERIODO_OCULTO.manchete;
      if (lrfPessoal.dadoAConferir) return TEXTOS_DADO_A_CONFERIR.manchete;
      return fmtPercent(lrfPessoal.percentualDespesaPessoal, 2);
    })(),
    complemento:
      lrfPessoal.dadoAConferir || lrfPessoal.ocultoPorAnoAnterior
        ? null
        : "da receita",
    sentidoComplemento: null,
    fontes: FONTES_LRF,
    notaOrigem: lrfPessoal.ocultoPorAnoAnterior
      ? null
      : `Número oficial do RGF (${periodo}), enviado pela Prefeitura ao Tesouro; não é calculado por nós.`,
    linhaComplementar: textoSituacaoLrf(lrfPessoal),
    // Período a conferir: a nota (caption) fica separada da linha dos valores.
    notaPeriodo: (() => {
      if (lrfPessoal.ocultoPorAnoAnterior) return TEXTOS_PERIODO_OCULTO.motivo;
      return lrfPessoal.dadoAConferir ? NOTA_DADO_A_CONFERIR : null;
    })(),
    apoio: null,
    medidorLimite: montarMedidorLimiteLrf(lrfPessoal),
    motivoAtencao: null,
    tom: "neutro",
    detailUrl: lrfDetailUrl,
    ancora: "limite-pessoal",
  };
};

/** Card da dívida na home: só em alerta (perto ou acima do limite); em situação normal a dívida fica em `/orcamento`. */
const montarCardDividaHome = (
  params: BuildSituacaoCidadeParams,
): SituacaoCidadeCardModel | null => {
  const { lrfDivida, orcamentoDividaUrl } = params;
  const secao = montarSecaoDivida(lrfDivida);
  if (!secao?.emAlerta || !orcamentoDividaUrl) return null;
  return {
    area: "divida",
    eyebrow: TEXTOS_DIVIDA.eyebrow,
    pergunta: TEXTOS_DIVIDA.pergunta,
    manchete: secao.manchete,
    complemento: null,
    sentidoComplemento: null,
    fontes: FONTES_LRF,
    notaOrigem: secao.notaPercentual,
    linhaComplementar: secao.linhaReais && juntarSegmentos(secao.linhaReais),
    notaPeriodo: null,
    apoio: null,
    medidorLimite: secao.medidor,
    motivoAtencao: null,
    tom: "neutro",
    detailUrl: orcamentoDividaUrl,
    ancora: "divida",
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
      : linhaComplementarEmendas(recebidoFavorecido, pagoEmenda, fmtCompact),
    notaPeriodo: null,
    apoio: null,
    medidorLimite: null,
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
    montarCardDividaHome(params),
    montarCardEmendas(params),
  ].filter((card): card is SituacaoCidadeCardModel => card !== null);
}
