import { sql } from "kysely";
import { db } from "../client";

/** Sem portal municipal não há como conferir o que a União informa com o que a Prefeitura publica. */
export type ConferenciaMunicipal = "disponivel" | "nao_disponivel";

export type TipoEmendaFederal =
  | "individual_finalidade_definida"
  | "transferencia_especial"
  | "comissao"
  | "relator"
  | "bancada"
  | "nao_informado";

export interface EmendaFederalDTO {
  codigoEmenda: string;
  ano: number;
  origem: "federal";
  tipoEmenda: TipoEmendaFederal;
  /** Falso em emenda de vários municípios: o arquivo da União traz o total, então empenhado e liquidado ficam nulos. */
  valorInformadoPorMunicipio: boolean;
  empenhadoEmenda: number | null;
  liquidadoEmenda: number | null;
  pagoEmenda: number | null;
  /** Recebido pela Prefeitura e pelos fundos e entes municipais (mês do pagamento ao favorecido). */
  recebidoFavorecido: number | null;
  /** Aplicado na cidade por outros favorecidos (empresas e entidades), não pela Prefeitura. */
  recebidoOutrosFavorecidos: number | null;
  /** Só pagamento diz que chegou: empenhado e liquidado sozinhos nunca contam. */
  chegouComBaseNoPago: boolean;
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
  /** Intervalo calculado dos anos das emendas; nulo sem nenhuma emenda. */
  periodo: { anoMin: number; anoMax: number } | null;
  emendas: EmendaFederalDTO[];
  totais: TotaisEmendasFederaisDTO;
  notaConciliacao: string;
}

export interface GetEmendasFederaisParams {
  portalSlug: string;
}

const NOTA_CONCILIACAO =
  "Os valores vêm do arquivo de emendas da União. Quando a emenda atende vários municípios, o total dela não é " +
  "do município: o que chegou aqui é o que aparece como pago a cada favorecido da cidade, no mês do pagamento.";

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
}: GetEmendasFederaisParams): Promise<EmendasFederaisDTO> {
  if (typeof portalSlug !== "string" || portalSlug.trim() === "") {
    return emptyResult;
  }

  const [linhas, portal] = await Promise.all([
    db
      .selectFrom("fct_emendas_federais")
      .select([
        "codigo_emenda",
        "ano_emenda",
        "origem",
        "tipo_emenda",
        "valor_informado_por_municipio",
        "empenhado_emenda",
        "liquidado_emenda",
        "pago_emenda",
        "recebido_favorecido",
        "recebido_outros_favorecidos",
        sql<string | null>`ultimo_mes_recebimento::text`.as(
          "ultimo_mes_recebimento",
        ),
        "quantidade_planos",
        "objeto_plano",
        sql<string | null>`data_arquivo::text`.as("data_arquivo"),
      ])
      .where("portal_slug", "=", portalSlug)
      .orderBy("ano_emenda", "desc")
      .orderBy("codigo_emenda")
      .execute(),
    db
      .selectFrom("dim_portais")
      .select("base_host")
      .where("portal_slug", "=", portalSlug)
      .executeTakeFirst(),
  ]);

  const emendas: EmendaFederalDTO[] = linhas.map((linha) => {
    const pagoEmenda = toNumberOrNull(linha.pago_emenda);
    const recebidoFavorecido = toNumberOrNull(linha.recebido_favorecido);
    return {
      codigoEmenda: linha.codigo_emenda,
      ano: Number(linha.ano_emenda),
      origem: "federal",
      tipoEmenda: linha.tipo_emenda as TipoEmendaFederal,
      valorInformadoPorMunicipio: Boolean(linha.valor_informado_por_municipio),
      empenhadoEmenda: toNumberOrNull(linha.empenhado_emenda),
      liquidadoEmenda: toNumberOrNull(linha.liquidado_emenda),
      pagoEmenda,
      recebidoFavorecido,
      recebidoOutrosFavorecidos: toNumberOrNull(
        linha.recebido_outros_favorecidos,
      ),
      chegouComBaseNoPago:
        (pagoEmenda ?? 0) > 0 || (recebidoFavorecido ?? 0) > 0,
      ultimoMesRecebimento: linha.ultimo_mes_recebimento,
      quantidadePlanos: toNumber(linha.quantidade_planos),
      objetoPlano: linha.objeto_plano,
    };
  });

  const anos = emendas.map((emenda) => emenda.ano);
  const somar = (valores: (number | null)[]): number =>
    valores.reduce<number>((total, valor) => total + (valor ?? 0), 0);

  return {
    fonte: "emendas_federais",
    origem: "federal",
    conferenciaMunicipal: portal?.base_host ? "disponivel" : "nao_disponivel",
    dataArquivo:
      linhas
        .map((linha) => linha.data_arquivo)
        .filter((data): data is string => data !== null)
        .sort()
        .at(-1) ?? null,
    periodo:
      anos.length > 0
        ? { anoMin: Math.min(...anos), anoMax: Math.max(...anos) }
        : null,
    emendas,
    totais: {
      quantidadeEmendas: emendas.length,
      quantidadeChegou: emendas.filter((emenda) => emenda.chegouComBaseNoPago)
        .length,
      pagoEmenda: somar(emendas.map((emenda) => emenda.pagoEmenda)),
      recebidoFavorecido: somar(
        emendas.map((emenda) => emenda.recebidoFavorecido),
      ),
      recebidoOutrosFavorecidos: somar(
        emendas.map((emenda) => emenda.recebidoOutrosFavorecidos),
      ),
    },
    notaConciliacao: NOTA_CONCILIACAO,
  };
}
