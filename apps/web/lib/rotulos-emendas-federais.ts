import type {
  CategoriaFavorecidoEmenda,
  TipoEmendaFederal,
} from "@transparencia/db";

const TIPO_EMENDA: Record<TipoEmendaFederal, string> = {
  individual_finalidade_definida: "Individual, destino definido",
  transferencia_especial: "Individual, repasse direto",
  comissao: "De comissão",
  relator: "De relator",
  bancada: "De bancada",
  nao_informado: "Tipo não informado",
};

const CATEGORIA_FAVORECIDO: Record<CategoriaFavorecidoEmenda, string> = {
  ente_municipal: "Prefeitura ou fundo municipal",
  empresario_individual: "Empresário individual",
  fornecedor: "Empresa ou entidade",
};

/** Notícia oficial do Supremo Tribunal Federal sobre as emendas de relator (julgamento de 2022). */
export const LINK_STF_EMENDA_DE_RELATOR =
  "https://portal.stf.jus.br/noticias/verNoticiaDetalhe.asp?idConteudo=499330&ori=1";

/** Texto da ausência de um dado; `ancora` é o trecho de `texto` que vira o link para `href`. */
export interface TextoAusencia {
  texto: string;
  ancora?: string;
  href?: string;
}

const AUTOR_AINDA_NAO_REGISTRADO: TextoAusencia = {
  texto:
    "Autor ainda não registrado. Ele aparece quando a emenda começa a ser executada.",
};

/** O que a tela diz quando a fonte não traz o autor, conforme o tipo da emenda (nao_informado segue o da individual). */
const AUTOR_NAO_REGISTRADO: Record<TipoEmendaFederal, TextoAusencia> = {
  individual_finalidade_definida: AUTOR_AINDA_NAO_REGISTRADO,
  transferencia_especial: AUTOR_AINDA_NAO_REGISTRADO,
  nao_informado: AUTOR_AINDA_NAO_REGISTRADO,
  comissao: {
    texto: "Emenda de uma comissão do Congresso, não de um parlamentar só.",
  },
  bancada: {
    texto: "Emenda de uma bancada, um grupo de parlamentares do estado.",
  },
  relator: {
    texto:
      "Esse tipo de emenda não identifica quem pediu o dinheiro. Em 2022, o Supremo Tribunal Federal julgou esse modelo inconstitucional por falta de transparência.",
    ancora: "Supremo Tribunal Federal",
    href: LINK_STF_EMENDA_DE_RELATOR,
  },
};

export const textoAutorNaoRegistrado = (
  tipo: TipoEmendaFederal,
): TextoAusencia => AUTOR_NAO_REGISTRADO[tipo] ?? AUTOR_AINDA_NAO_REGISTRADO;

const FINALIDADE_AINDA_NAO_REGISTRADA: TextoAusencia = {
  texto:
    "Uso ainda não registrado. Aparece quando a emenda começa a ser executada.",
};

const FINALIDADE_DA_TRANSFERENCIA_ESPECIAL: TextoAusencia = {
  texto:
    "Repasse direto, sem destino fixado. A Prefeitura informa o uso depois, no plano de trabalho.",
};

/** O que a tela diz quando a fonte não traz função, ação nem objeto da emenda. */
export const textoFinalidadeNaoRegistrada = (
  tipo: TipoEmendaFederal,
): TextoAusencia =>
  tipo === "transferencia_especial"
    ? FINALIDADE_DA_TRANSFERENCIA_ESPECIAL
    : FINALIDADE_AINDA_NAO_REGISTRADA;

/** Aviso da página: explica de uma vez por que autor e finalidade podem faltar na lista. */
export const AVISO_AUTOR_E_FINALIDADE =
  "Na fonte que usamos (Controladoria-Geral da União), autor e finalidade costumam aparecer só depois que a emenda começa a ser executada. Até lá, a lista mostra o valor indicado para a cidade. Isso não quer dizer que a emenda seja secreta nem que o dinheiro tenha sumido.";

export const ROTULO_FAVORECIDO_SEM_NOME = "Quem recebeu (nome não exibido)";

export const rotuloTipoEmendaFederal = (tipo: TipoEmendaFederal): string =>
  TIPO_EMENDA[tipo] ?? TIPO_EMENDA.nao_informado;

export const rotuloCategoriaFavorecido = (
  categoria: CategoriaFavorecidoEmenda,
): string => CATEGORIA_FAVORECIDO[categoria] ?? CATEGORIA_FAVORECIDO.fornecedor;

/** Nome como a fonte publica; nulo vira o rótulo da categoria, nunca o nome de uma pessoa. */
export const nomeExibicaoFavorecido = (
  nome: string | null,
  categoria: CategoriaFavorecidoEmenda,
): string => {
  if (nome) return nome;
  return categoria === "empresario_individual"
    ? CATEGORIA_FAVORECIDO.empresario_individual
    : ROTULO_FAVORECIDO_SEM_NOME;
};

/** Mês e ano (mm/aaaa) de uma data ISO; o arquivo da União traz só o mês, então nunca se inventa o dia. */
export const mesEAno = (dataIso: string): string =>
  `${dataIso.slice(5, 7)}/${dataIso.slice(0, 4)}`;

/** Textos do recebido e do pago da União nas emendas federais (home e página), num lugar só para a revisão de linguagem. */
export const TEXTOS_PAGO_DA_UNIAO = {
  recebidoPelaPrefeitura: "Recebido pela Prefeitura e pelos fundos municipais.",
  /** Card da home: recebido e pago, lado a lado, sem somar. */
  recebidoEPago: (valorPago: string) =>
    `Recebido pela Prefeitura e pelos fundos municipais. A União registra ${valorPago} como pago, por outro critério: os dois não se somam.`,
  /** Card da home: a União registra pagamento, mas nada aparece como recebido pela Prefeitura. */
  soPago: (valorPago: string) =>
    `A União registra ${valorPago} como pago, mas nenhum valor aparece como recebido pela Prefeitura ou pelos fundos municipais.`,
  /** Card da home: emendas na lista, sem pagamento registrado nem recebido. */
  semPagamentoRegistrado:
    "A União ainda não registrou pagamento nestas emendas.",
  /** Página: o segundo destaque quando a União registra pagamento. */
  destaquePago: { pergunta: "Quanto a União diz ter pago?" },
  /** Página: o segundo destaque quando o pago da União é zero (aparece só depois da execução). */
  destaqueSemPagamento: {
    pergunta: "A União já registrou pagamento?",
    valor: "Ainda não",
    legenda:
      "A União ainda não registrou pagamento nas emendas da lista. Isso não quer dizer que nada tenha chegado à Prefeitura.",
  },
  /** Página: só quando há recebido e pago ao mesmo tempo. */
  criteriosDiferentes:
    "Recebido e pago usam critérios diferentes e não se somam.",
} as const;

/** Linha abaixo da manchete do card de emendas na home, conforme o recebido e o pago da União (`formatar` formata o pago). */
export const linhaComplementarEmendas = (
  recebido: number,
  pago: number,
  formatar: (valor: number) => string,
): string => {
  if (recebido > 0 && pago > 0)
    return TEXTOS_PAGO_DA_UNIAO.recebidoEPago(formatar(pago));
  if (recebido > 0) return TEXTOS_PAGO_DA_UNIAO.recebidoPelaPrefeitura;
  if (pago > 0) return TEXTOS_PAGO_DA_UNIAO.soPago(formatar(pago));
  return TEXTOS_PAGO_DA_UNIAO.semPagamentoRegistrado;
};
