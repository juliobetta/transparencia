import { sql } from "kysely";
import { db } from "../client";
import {
  objetoCasaPadraoPessoal,
  PADRAO_OBJETO_COM_DADO_PESSOAL,
  TEXTO_OBJETO_NAO_EXIBIDO,
} from "./objeto-dado-pessoal";

export { PADRAO_OBJETO_COM_DADO_PESSOAL, TEXTO_OBJETO_NAO_EXIBIDO };

export type MotivoValorAConferir =
  | "valor_contrato_zerado"
  | "pago_acima_da_escala";

/** Só pessoa jurídica (CNPJ, sem CPF no nome) traz nome e documento; o restante é pessoa física e não expõe nenhum dos dois. */
export type TipoFornecedorTce = "pessoa_juridica" | "pessoa_fisica";

export interface ContratoTceDTO {
  idRegistro: string;
  ano: number;
  unidadeGestora: string | null;
  contratoNumero: string | null;
  tipoFornecedor: TipoFornecedorTce;
  /** Nulo para pessoa física. */
  fornecedorNome: string | null;
  /** CNPJ só com dígitos; nulo para pessoa física. */
  fornecedorDocumento: string | null;
  modalidade: string;
  tipoContrato: string;
  objeto: string | null;
  dataAssinatura: string | null;
  dataVencimento: string | null;
  valorContrato: number;
  empenhadoContrato: number;
  liquidadoContrato: number;
  pagoContrato: number;
  /** Percentual do valor do contrato já pago; nulo em contrato com o selo "valor a conferir" (o pago pode passar de 100%) ou sem valor. */
  percentualPagoContrato: number | null;
  /** O pago passa muito do valor do contrato: o dado entra como veio e a tela mostra o selo "valor a conferir". */
  valorAConferir: boolean;
  motivoValorAConferir: MotivoValorAConferir | null;
}

export interface TotaisContratosTceDTO {
  quantidadeContratos: number;
  valorContrato: number;
  empenhadoContrato: number;
  liquidadoContrato: number;
  pagoContrato: number;
  /** Pago dos contratos sem o selo "valor a conferir"; igual a `pagoContrato` quando nenhum é marcado. */
  pagoContratoSemConferir: number;
  /** Contratos com o selo "valor a conferir": continuam dentro dos totais acima. */
  quantidadeValorAConferir: number;
}

export interface ContratosLicitacoesTceDTO {
  /** Código da fonte no catálogo; a tela traduz para o nome do órgão. */
  fonte: "tce_estadual";
  /** O município declarou estes dados ao Tribunal de Contas; não são fatos auditados. */
  declaradoPeloMunicipio: true;
  contratos: ContratoTceDTO[];
  /** A lista de contratos foi cortada em `limit` itens; os totais cobrem todos os contratos. */
  contratosTruncados: boolean;
  /** Todos os contratos com valor a conferir do ano, mesmo os que ficaram fora de `contratos` pelo limite. */
  contratosEmConferencia: ContratoTceDTO[];
  totais: TotaisContratosTceDTO;
}

export interface GetContratosLicitacoesTceParams {
  portalSlug: string;
  ano?: number;
  limit?: number;
}

const DEFAULT_LIMIT = 500;

const TAMANHO_CNPJ = 14;

/**
 * Objeto exibível: nulo continua nulo; conteúdo com dado pessoal vira o texto neutro.
 * Decisão do Julio (2026-11-28): o objeto de contrato de fornecedor pessoa física deixou
 * de ser omitido só por isso (nome e documento do fornecedor seguem ocultos). O risco
 * LGPD (arts. 5º e 7º) e da LAI (art. 31) foi aceito por ele, em transparência ativa.
 */
const objetoExibivel = (objeto: string | null): string | null => {
  if (objeto === null) return null;
  return objetoCasaPadraoPessoal(objeto) ? TEXTO_OBJETO_NAO_EXIBIDO : objeto;
};

/** Razão social de empresário individual costuma trazer o CPF no nome: tratada como pessoa física. */
const PADRAO_CPF_NO_NOME = /\d{3}\.?\d{3}\.?\d{3}-?\d{2}/;

const apenasDigitos = (valor: string | null): string =>
  (valor ?? "").replace(/\D/g, "");

const fornecedorDoContrato = (
  nome: string | null,
  documento: string | null,
): Pick<
  ContratoTceDTO,
  "tipoFornecedor" | "fornecedorNome" | "fornecedorDocumento"
> => {
  const digitos = apenasDigitos(documento);
  const cnpjSemCpfNoNome =
    digitos.length === TAMANHO_CNPJ && !PADRAO_CPF_NO_NOME.test(nome ?? "");
  return cnpjSemCpfNoNome
    ? {
        tipoFornecedor: "pessoa_juridica",
        fornecedorNome: nome,
        fornecedorDocumento: digitos,
      }
    : {
        tipoFornecedor: "pessoa_fisica",
        fornecedorNome: null,
        fornecedorDocumento: null,
      };
};

const percentualPago = (
  pago: number,
  valorContrato: number,
  valorAConferir: boolean,
): number | null =>
  valorAConferir || valorContrato <= 0 ? null : (pago / valorContrato) * 100;

const toNumber = (value: string | number | null | undefined): number =>
  value === null || value === undefined ? 0 : Number(value);

const emptyTotais: TotaisContratosTceDTO = {
  quantidadeContratos: 0,
  valorContrato: 0,
  empenhadoContrato: 0,
  liquidadoContrato: 0,
  pagoContrato: 0,
  pagoContratoSemConferir: 0,
  quantidadeValorAConferir: 0,
};

const emptyResult: ContratosLicitacoesTceDTO = {
  fonte: "tce_estadual",
  declaradoPeloMunicipio: true,
  contratos: [],
  contratosEmConferencia: [],
  contratosTruncados: false,
  totais: emptyTotais,
};

type NumericValue = string | number | null;

const colunasContrato = [
  "id_registro",
  "ano",
  "unidade_gestora",
  "numero_contrato",
  "contratado",
  "documento_contratado",
  "modalidade",
  "tipo_contrato",
  "objeto",
  sql<string | null>`data_assinatura_contrato::text`.as(
    "data_assinatura_contrato",
  ),
  sql<string | null>`data_vencimento_contrato::text`.as(
    "data_vencimento_contrato",
  ),
  "valor_contrato",
  "empenhado_contrato",
  "liquidado_contrato",
  "pago_contrato",
  "valor_a_conferir",
  "motivo_valor_a_conferir",
] as const;

/** Contratos e licitações que a Prefeitura declara ao TCE; duas listas da mesma fonte, sem cruzar com o PNCP. */
export async function getContratosLicitacoesTce({
  portalSlug,
  ano,
  limit = DEFAULT_LIMIT,
}: GetContratosLicitacoesTceParams): Promise<ContratosLicitacoesTceDTO> {
  if (typeof portalSlug !== "string" || portalSlug.trim() === "") {
    return emptyResult;
  }

  const contratosBase = db
    .selectFrom("fct_tcerj_contratos")
    .where("portal_slug", "=", portalSlug)
    .$if(ano !== undefined, (qb) => qb.where("ano", "=", ano as number));

  const [contratos, contratosEmConferencia, totaisContratos] =
    await Promise.all([
      contratosBase
        .select(colunasContrato)
        .orderBy("data_assinatura_contrato", (ob) => ob.desc().nullsLast())
        .orderBy("id_registro")
        .limit(limit)
        .execute(),
      contratosBase
        .where("valor_a_conferir", "=", true)
        .select(colunasContrato)
        .orderBy("data_assinatura_contrato", (ob) => ob.desc().nullsLast())
        .orderBy("id_registro")
        .execute(),
      contratosBase
        .select([
          sql<string>`count(*)`.as("quantidade"),
          sql<NumericValue>`coalesce(sum(valor_contrato), 0)`.as("valor"),
          sql<NumericValue>`coalesce(sum(empenhado_contrato), 0)`.as(
            "empenhado",
          ),
          sql<NumericValue>`coalesce(sum(liquidado_contrato), 0)`.as(
            "liquidado",
          ),
          sql<NumericValue>`coalesce(sum(pago_contrato), 0)`.as("pago"),
          sql<NumericValue>`coalesce(sum(pago_contrato) filter (where not valor_a_conferir), 0)`.as(
            "pago_sem_conferir",
          ),
          sql<string>`count(*) filter (where valor_a_conferir)`.as("conferir"),
        ])
        .executeTakeFirst(),
    ]);

  const quantidadeContratos = Number(totaisContratos?.quantidade ?? 0);

  const paraContratoDTO = (
    linha: (typeof contratos)[number],
  ): ContratoTceDTO => ({
    idRegistro: linha.id_registro,
    ano: Number(linha.ano),
    unidadeGestora: linha.unidade_gestora,
    contratoNumero: linha.numero_contrato,
    ...fornecedorDoContrato(linha.contratado, linha.documento_contratado),
    modalidade: linha.modalidade,
    tipoContrato: linha.tipo_contrato,
    objeto: objetoExibivel(linha.objeto),
    dataAssinatura: linha.data_assinatura_contrato,
    dataVencimento: linha.data_vencimento_contrato,
    valorContrato: toNumber(linha.valor_contrato),
    empenhadoContrato: toNumber(linha.empenhado_contrato),
    liquidadoContrato: toNumber(linha.liquidado_contrato),
    pagoContrato: toNumber(linha.pago_contrato),
    percentualPagoContrato: percentualPago(
      toNumber(linha.pago_contrato),
      toNumber(linha.valor_contrato),
      Boolean(linha.valor_a_conferir),
    ),
    valorAConferir: Boolean(linha.valor_a_conferir),
    motivoValorAConferir: linha.motivo_valor_a_conferir ?? null,
  });

  return {
    fonte: "tce_estadual",
    declaradoPeloMunicipio: true,
    contratosTruncados: quantidadeContratos > contratos.length,
    contratos: contratos.map(paraContratoDTO),
    contratosEmConferencia: contratosEmConferencia.map(paraContratoDTO),
    totais: {
      quantidadeContratos,
      valorContrato: toNumber(totaisContratos?.valor),
      empenhadoContrato: toNumber(totaisContratos?.empenhado),
      liquidadoContrato: toNumber(totaisContratos?.liquidado),
      pagoContrato: toNumber(totaisContratos?.pago),
      pagoContratoSemConferir: toNumber(totaisContratos?.pago_sem_conferir),
      quantidadeValorAConferir: Number(totaisContratos?.conferir ?? 0),
    },
  };
}
