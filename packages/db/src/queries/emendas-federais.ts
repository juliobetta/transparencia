import { sql } from "kysely";
import { db } from "../client";
import {
  objetoCasaPadraoPessoal,
  TEXTO_OBJETO_NAO_EXIBIDO,
} from "./objeto-dado-pessoal";

/** Sem portal municipal não há como conferir o que a União informa com o que a Prefeitura publica. */
export type ConferenciaMunicipal = "disponivel" | "nao_disponivel";

/** Funções orçamentárias da União (Portaria MOG 42/1999) usadas para separar as emendas por área. */
export const CODIGO_FUNCAO_SAUDE = "10";
export const CODIGO_FUNCAO_EDUCACAO = "12";

export type TipoEmendaFederal =
  | "individual_finalidade_definida"
  | "transferencia_especial"
  | "comissao"
  | "relator"
  | "bancada"
  | "nao_informado";

/** Convênio ou parceria ligado à emenda: diz para que o repasse foi pedido. O valor é o pactuado, nunca o recebido, e não se soma a ele. */
export interface InstrumentoEmendaDTO {
  tipo: "convenio" | "parceria";
  codigo: string;
  /** Convenente ou beneficiário; nulo quando seria pessoa física. */
  beneficiario: string | null;
  /** CNPJ só com dígitos (parceria); nulo no convênio, que não traz o documento. */
  cnpjBeneficiario: string | null;
  /** Texto livre: dado pessoal vira o texto neutro; nulo quando a fonte não traz. */
  objeto: string | null;
  /** Publicação do convênio ou início da execução da parceria (aaaa-mm-dd). */
  dataInicio: string | null;
  dataFim: string | null;
  valorInstrumento: number | null;
}

export interface EmendaFederalDTO {
  codigoEmenda: string;
  ano: number;
  origem: "federal";
  tipoEmenda: TipoEmendaFederal;
  /** Função orçamentária da emenda (ex.: "10" Saúde); nula em emenda de vários municípios ou com mais de uma função. */
  /** Autor da emenda: parlamentar, bancada ou comissão que a indicou (não é quem recebeu o dinheiro); com mais de um autor, os nomes vêm separados por "; "; nulo quando a fonte não informa. */
  nomeAutorEmenda: string | null;
  /** Finalidade que a União registra para a emenda (ação, programa e subfunção orçamentários); não prova o gasto. */
  nomeAcao: string | null;
  nomePrograma: string | null;
  nomeSubfuncao: string | null;
  /** Convênios e parcerias da emenda (objeto do repasse), do mais antigo ao mais recente. */
  instrumentos: InstrumentoEmendaDTO[];
  codigoFuncao: string | null;
  nomeFuncao: string | null;
  /** Falso em emenda de vários municípios: o arquivo da União traz o total, então empenhado e liquidado ficam nulos. */
  valorInformadoPorMunicipio: boolean;
  empenhadoEmenda: number | null;
  liquidadoEmenda: number | null;
  pagoEmenda: number | null;
  /** Recebido pela Prefeitura e pelos fundos e entes municipais (mês do pagamento ao favorecido). */
  recebidoFavorecido: number | null;
  /** Pago a empresas e entidades da cidade, não à Prefeitura nem aos fundos. */
  recebidoOutrosFavorecidos: number | null;
  /**
   * Só o recebido por um ente municipal, com data de pagamento, diz que chegou. O pago do arquivo principal é do
   * exercício (inclui restos a pagar, sem data) e o empenhado e o liquidado são reservas: nenhum dos três prova isso.
   */
  chegouComBaseNoRecebido: boolean;
  ultimoMesRecebimento: string | null;
  quantidadePlanos: number;
  objetoPlano: string | null;
}

export interface TotaisEmendasFederaisDTO {
  quantidadeEmendas: number;
  quantidadeChegou: number;
  /** Cada total soma um só estágio e uma só régua; nunca se somam entre si. */
  pagoEmenda: number;
  recebidoFavorecido: number;
  recebidoOutrosFavorecidos: number;
}

export interface EmendasFederaisDTO {
  fonte: "emendas_federais";
  origem: "federal";
  conferenciaMunicipal: ConferenciaMunicipal;
  /** Data do arquivo da União de onde vêm os valores; nulo sem nenhuma emenda. */
  dataArquivo: string | null;
  /** Intervalo calculado dos anos dos pagamentos (ano da emenda quando não há pagamento); nulo sem emenda. */
  periodo: { anoMin: number; anoMax: number } | null;
  /** Aviso de que o portal não conseguiu comparar com a Prefeitura, com fonte e data; nulo quando há conferência. */
  avisoConferencia: string | null;
  rotulos: RotulosEmendasFederaisDTO;
  emendas: EmendaFederalDTO[];
  totais: TotaisEmendasFederaisDTO;
  notaConciliacao: string;
}

/** Textos ao cidadão de cada valor; a tela só os exibe. */
export interface RotulosEmendasFederaisDTO {
  pagoEmenda: string;
  recebidoFavorecido: string;
  recebidoOutrosFavorecidos: string;
  naoInformadoPorMunicipio: string;
}

export interface GetEmendasFederaisParams {
  portalSlug: string;
  /** Ano do pagamento: só entram as emendas pagas no ano, e o recebido passa a ser o do ano. */
  ano?: number;
  /** Só emendas desta função orçamentária (ex.: "10" Saúde); emenda sem função fica de fora. */
  codigoFuncao?: string;
}

const NOTA_CONCILIACAO =
  "Os valores vêm do arquivo de emendas da União (Portal da Transparência, CGU). Receber o dinheiro não é o mesmo que " +
  "gastá-lo: mostramos o que entrou, não como foi aplicado. Quando a emenda atende vários municípios, o total dela " +
  "não é do município: o que chegou aqui é o que aparece como recebido por cada favorecido da cidade, no mês do pagamento.";

const ROTULOS: RotulosEmendasFederaisDTO = {
  pagoEmenda: "Pago segundo a União",
  recebidoFavorecido: "Recebido pela Prefeitura e pelos fundos municipais",
  recebidoOutrosFavorecidos: "Pago a empresas e entidades da cidade",
  naoInformadoPorMunicipio:
    "Não informado por município: a União não separa quanto cabe a cada cidade",
};

/** Data ISO (aaaa-mm-dd) como o cidadão lê: dd/mm/aaaa. */
const dataLegivel = (dataIso: string | null): string | null =>
  dataIso ? dataIso.slice(0, 10).split("-").reverse().join("/") : null;

const avisoConferencia = (dataArquivo: string | null): string =>
  `O portal não conseguiu comparar estes valores com os da Prefeitura. Fonte: Portal da Transparência (CGU), arquivo de ${dataLegivel(dataArquivo) ?? "data não informada"}.`;

type NumericValue = string | number | null;

const toNumberOrNull = (value: NumericValue | undefined): number | null =>
  value === null || value === undefined ? null : Number(value);

const toNumber = (value: NumericValue | undefined): number =>
  toNumberOrNull(value) ?? 0;

const emptyResult: EmendasFederaisDTO = {
  fonte: "emendas_federais",
  origem: "federal",
  conferenciaMunicipal: "nao_disponivel",
  dataArquivo: null,
  periodo: null,
  avisoConferencia: avisoConferencia(null),
  rotulos: ROTULOS,
  emendas: [],
  totais: {
    quantidadeEmendas: 0,
    quantidadeChegou: 0,
    pagoEmenda: 0,
    recebidoFavorecido: 0,
    recebidoOutrosFavorecidos: 0,
  },
  notaConciliacao: NOTA_CONCILIACAO,
};

/** Emendas parlamentares federais do município, com a regra de que só o valor pago diz que o dinheiro chegou. */
export async function getEmendasFederais({
  portalSlug,
  ano,
  codigoFuncao,
}: GetEmendasFederaisParams): Promise<EmendasFederaisDTO> {
  if (typeof portalSlug !== "string" || portalSlug.trim() === "") {
    return emptyResult;
  }

  const [linhasTodas, portal, pagamentosDoAno, linhasInstrumento] =
    await Promise.all([
      db
        .selectFrom("fct_emendas_federais")
        .select([
          "codigo_emenda",
          "ano_emenda",
          "origem",
          "tipo_emenda",
          "nome_autor_emenda",
          "nome_acao",
          "nome_programa",
          "nome_subfuncao",
          "codigo_funcao",
          "nome_funcao",
          "valor_informado_por_municipio",
          "empenhado_emenda",
          "liquidado_emenda",
          "pago_emenda",
          "recebido_favorecido",
          "recebido_outros_favorecidos",
          sql<string | null>`primeiro_mes_recebimento::text`.as(
            "primeiro_mes_recebimento",
          ),
          sql<string | null>`ultimo_mes_recebimento::text`.as(
            "ultimo_mes_recebimento",
          ),
          "quantidade_planos",
          "objeto_plano",
          sql<string | null>`data_arquivo::text`.as("data_arquivo"),
        ])
        .where("portal_slug", "=", portalSlug)
        .$if(codigoFuncao !== undefined, (qb) =>
          qb.where("codigo_funcao", "=", codigoFuncao as string),
        )
        .orderBy("ano_emenda", "desc")
        .orderBy("codigo_emenda")
        .execute(),
      db
        .selectFrom("dim_portais")
        .select("base_host")
        .where("portal_slug", "=", portalSlug)
        .executeTakeFirst(),
      ano === undefined
        ? Promise.resolve(null)
        : db
            .selectFrom("fct_emendas_federais_favorecido")
            .select([
              "codigo_emenda",
              sql<NumericValue>`sum(recebido_favorecido) filter (where categoria_favorecido = 'ente_municipal')`.as(
                "recebido_entes",
              ),
              sql<NumericValue>`sum(recebido_favorecido) filter (where categoria_favorecido <> 'ente_municipal')`.as(
                "recebido_outros",
              ),
              sql<string | null>`max(mes_pagamento)::text`.as("ultimo_mes"),
            ])
            .where("portal_slug", "=", portalSlug)
            .where("ano_pagamento", "=", ano as number)
            .groupBy("codigo_emenda")
            .execute(),
      db
        .selectFrom("fct_emendas_federais_instrumento")
        .select([
          "codigo_emenda",
          "tipo_instrumento",
          "codigo_instrumento",
          "beneficiario",
          "cnpj_beneficiario",
          "objeto_instrumento",
          sql<string | null>`data_inicio::text`.as("data_inicio"),
          sql<string | null>`data_fim::text`.as("data_fim"),
          "valor_instrumento",
        ])
        .where("portal_slug", "=", portalSlug)
        .orderBy("data_inicio")
        .orderBy("codigo_instrumento")
        .execute(),
    ]);

  const instrumentosPorEmenda = linhasInstrumento.reduce(
    (grupos, linha) =>
      grupos.set(linha.codigo_emenda, [
        ...(grupos.get(linha.codigo_emenda) ?? []),
        {
          tipo: linha.tipo_instrumento as InstrumentoEmendaDTO["tipo"],
          codigo: linha.codigo_instrumento,
          beneficiario: linha.beneficiario ?? null,
          cnpjBeneficiario: linha.cnpj_beneficiario ?? null,
          objeto:
            linha.objeto_instrumento !== null &&
            objetoCasaPadraoPessoal(linha.objeto_instrumento)
              ? TEXTO_OBJETO_NAO_EXIBIDO
              : (linha.objeto_instrumento ?? null),
          dataInicio: linha.data_inicio,
          dataFim: linha.data_fim,
          valorInstrumento: toNumberOrNull(linha.valor_instrumento),
        },
      ]),
    new Map<string, InstrumentoEmendaDTO[]>(),
  );

  // Com ano, o recebido e o último mês passam a ser os do ano, e só ficam as emendas pagas nele.
  const pagamentosPorEmenda = new Map(
    (pagamentosDoAno ?? []).map((pagamento) => [
      pagamento.codigo_emenda,
      pagamento,
    ]),
  );
  const linhas =
    pagamentosDoAno === null
      ? linhasTodas
      : linhasTodas
          .filter((linha) => pagamentosPorEmenda.has(linha.codigo_emenda))
          .map((linha) => {
            const pagamento = pagamentosPorEmenda.get(linha.codigo_emenda);
            return {
              ...linha,
              recebido_favorecido: pagamento?.recebido_entes ?? null,
              recebido_outros_favorecidos: pagamento?.recebido_outros ?? null,
              primeiro_mes_recebimento: null,
              ultimo_mes_recebimento: pagamento?.ultimo_mes ?? null,
            };
          });

  const emendas: EmendaFederalDTO[] = linhas.map((linha) => {
    const pagoEmenda = toNumberOrNull(linha.pago_emenda);
    const recebidoFavorecido = toNumberOrNull(linha.recebido_favorecido);
    return {
      codigoEmenda: linha.codigo_emenda,
      ano: Number(linha.ano_emenda),
      origem: "federal",
      tipoEmenda: linha.tipo_emenda as TipoEmendaFederal,
      nomeAutorEmenda: linha.nome_autor_emenda ?? null,
      nomeAcao: linha.nome_acao ?? null,
      nomePrograma: linha.nome_programa ?? null,
      nomeSubfuncao: linha.nome_subfuncao ?? null,
      instrumentos: instrumentosPorEmenda.get(linha.codigo_emenda) ?? [],
      codigoFuncao: linha.codigo_funcao ?? null,
      nomeFuncao: linha.nome_funcao ?? null,
      valorInformadoPorMunicipio: Boolean(linha.valor_informado_por_municipio),
      empenhadoEmenda: toNumberOrNull(linha.empenhado_emenda),
      liquidadoEmenda: toNumberOrNull(linha.liquidado_emenda),
      pagoEmenda,
      recebidoFavorecido,
      recebidoOutrosFavorecidos: toNumberOrNull(
        linha.recebido_outros_favorecidos,
      ),
      chegouComBaseNoRecebido: (recebidoFavorecido ?? 0) > 0,
      ultimoMesRecebimento: linha.ultimo_mes_recebimento,
      quantidadePlanos: toNumber(linha.quantidade_planos),
      objetoPlano:
        linha.objeto_plano !== null &&
        objetoCasaPadraoPessoal(linha.objeto_plano)
          ? TEXTO_OBJETO_NAO_EXIBIDO
          : linha.objeto_plano,
    };
  });

  const yearOf = (data: string | null): number | null =>
    data === null ? null : Number(data.slice(0, 4));
  const anos = linhas.flatMap((linha) => {
    const paymentYears = [
      yearOf(linha.primeiro_mes_recebimento),
      yearOf(linha.ultimo_mes_recebimento),
    ].filter((ano): ano is number => ano !== null);
    return paymentYears.length > 0 ? paymentYears : [Number(linha.ano_emenda)];
  });
  const sumValues = (valores: (number | null)[]): number =>
    valores.reduce<number>((total, valor) => total + (valor ?? 0), 0);

  const conferenciaMunicipal: ConferenciaMunicipal = portal?.base_host
    ? "disponivel"
    : "nao_disponivel";
  const dataArquivo =
    linhas
      .map((linha) => linha.data_arquivo)
      .filter((data): data is string => data !== null)
      .sort()
      .at(-1) ?? null;

  return {
    fonte: "emendas_federais",
    origem: "federal",
    conferenciaMunicipal,
    dataArquivo,
    avisoConferencia:
      conferenciaMunicipal === "nao_disponivel"
        ? avisoConferencia(dataArquivo)
        : null,
    rotulos: ROTULOS,
    periodo:
      anos.length > 0
        ? { anoMin: Math.min(...anos), anoMax: Math.max(...anos) }
        : null,
    emendas,
    totais: {
      quantidadeEmendas: emendas.length,
      quantidadeChegou: emendas.filter(
        (emenda) => emenda.chegouComBaseNoRecebido,
      ).length,
      pagoEmenda: sumValues(emendas.map((emenda) => emenda.pagoEmenda)),
      recebidoFavorecido: sumValues(
        emendas.map((emenda) => emenda.recebidoFavorecido),
      ),
      recebidoOutrosFavorecidos: sumValues(
        emendas.map((emenda) => emenda.recebidoOutrosFavorecidos),
      ),
    },
    notaConciliacao: NOTA_CONCILIACAO,
  };
}
