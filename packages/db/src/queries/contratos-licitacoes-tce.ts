import { sql } from "kysely";
import { db } from "../client";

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
  /** O pago passa muito do valor do contrato: o dado entra como veio e a tela mostra o selo "valor a conferir". */
  valorAConferir: boolean;
  motivoValorAConferir: MotivoValorAConferir | null;
}

export interface LicitacaoTceDTO {
  idRegistro: string;
  ano: number;
  unidadeGestora: string | null;
  modalidade: string;
  tipoLicitacao: string;
  processoLicitatorio: string | null;
  numeroEdital: string | null;
  objeto: string | null;
  dataPublicacao: string | null;
  dataHomologacao: string | null;
  valorEstimado: number;
  orcamentoSigiloso: boolean;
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
  quantidadeLicitacoes: number;
  valorEstimadoLicitacoes: number;
}

export interface CompletudeAnoTceDTO {
  ano: number;
  unidadesContratos: number;
  unidadesLicitacoes: number;
  parcial: boolean;
}

export interface CompletudeTceDTO {
  /** Sempre estimativa: o dado é derivado da comparação abaixo, nunca medido. */
  estimativa: true;
  parcial: boolean;
  anos: CompletudeAnoTceDTO[];
  explicacao: string;
}

export interface ContratosLicitacoesTceDTO {
  /** Código da fonte no catálogo; a tela traduz para o nome do órgão. */
  fonte: "tce_estadual";
  /** O município declarou estes dados ao Tribunal de Contas; não são fatos auditados. */
  declaradoPeloMunicipio: true;
  contratos: ContratoTceDTO[];
  licitacoes: LicitacaoTceDTO[];
  /** A lista de contratos foi cortada em `limit` itens; os totais cobrem todos os contratos. */
  contratosTruncados: boolean;
  /** A lista de licitações foi cortada em `limit` itens; os totais cobrem todas as licitações. */
  licitacoesTruncadas: boolean;
  totais: TotaisContratosTceDTO;
  completude: CompletudeTceDTO;
}

export interface GetContratosLicitacoesTceParams {
  portalSlug: string;
  ano?: number;
  limit?: number;
}

const EXPLICACAO_COMPLETUDE =
  "Estimativa: comparamos, em cada ano, quantos órgãos e fundos da Prefeitura declararam contratos com quantos declararam licitações. " +
  "Quando os contratos vêm de menos órgãos e fundos que as licitações, pode haver contratos que não chegaram a esta lista.";

const DEFAULT_LIMIT = 500;

const TAMANHO_CNPJ = 14;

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
  quantidadeLicitacoes: 0,
  valorEstimadoLicitacoes: 0,
};

const emptyResult: ContratosLicitacoesTceDTO = {
  fonte: "tce_estadual",
  declaradoPeloMunicipio: true,
  contratos: [],
  licitacoes: [],
  contratosTruncados: false,
  licitacoesTruncadas: false,
  totais: emptyTotais,
  completude: {
    estimativa: true,
    parcial: false,
    anos: [],
    explicacao: EXPLICACAO_COMPLETUDE,
  },
};

type NumericValue = string | number | null;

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
  const licitacoesBase = db
    .selectFrom("fct_tcerj_licitacoes")
    .where("portal_slug", "=", portalSlug)
    .$if(ano !== undefined, (qb) => qb.where("ano", "=", ano as number));

  const [contratos, licitacoes, totaisContratos, totaisLicitacoes, completude] =
    await Promise.all([
      contratosBase
        .select([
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
        ])
        .orderBy("data_assinatura_contrato", (ob) => ob.desc().nullsLast())
        .orderBy("id_registro")
        .limit(limit)
        .execute(),
      licitacoesBase
        .select([
          "id_registro",
          "ano",
          "unidade_gestora",
          "modalidade",
          "tipo_licitacao",
          "processo_licitatorio",
          "numero_edital",
          "objeto",
          sql<string | null>`data_publicacao_oficial::text`.as(
            "data_publicacao_oficial",
          ),
          sql<string | null>`data_homologacao::text`.as("data_homologacao"),
          "valor_estimado",
          "orcamento_sigiloso",
        ])
        .orderBy("data_publicacao_oficial", (ob) => ob.desc().nullsLast())
        .orderBy("id_registro")
        .limit(limit)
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
      licitacoesBase
        .select([
          sql<string>`count(*)`.as("quantidade"),
          sql<NumericValue>`coalesce(sum(valor_estimado), 0)`.as("valor"),
        ])
        .executeTakeFirst(),
      db
        .selectFrom("fct_tcerj_completude")
        .select([
          "ano",
          "unidades_contratos",
          "unidades_licitacoes",
          "completude_parcial",
        ])
        .where("portal_slug", "=", portalSlug)
        .$if(ano !== undefined, (qb) => qb.where("ano", "=", ano as number))
        .orderBy("ano")
        .execute(),
    ]);

  const anos: CompletudeAnoTceDTO[] = completude.map((linha) => ({
    ano: Number(linha.ano),
    unidadesContratos: Number(linha.unidades_contratos),
    unidadesLicitacoes: Number(linha.unidades_licitacoes),
    parcial: Boolean(linha.completude_parcial),
  }));

  const quantidadeContratos = Number(totaisContratos?.quantidade ?? 0);
  const quantidadeLicitacoes = Number(totaisLicitacoes?.quantidade ?? 0);

  return {
    fonte: "tce_estadual",
    declaradoPeloMunicipio: true,
    contratosTruncados: quantidadeContratos > contratos.length,
    licitacoesTruncadas: quantidadeLicitacoes > licitacoes.length,
    contratos: contratos.map((linha) => ({
      idRegistro: linha.id_registro,
      ano: Number(linha.ano),
      unidadeGestora: linha.unidade_gestora,
      contratoNumero: linha.numero_contrato,
      ...fornecedorDoContrato(linha.contratado, linha.documento_contratado),
      modalidade: linha.modalidade,
      tipoContrato: linha.tipo_contrato,
      objeto: linha.objeto,
      dataAssinatura: linha.data_assinatura_contrato,
      dataVencimento: linha.data_vencimento_contrato,
      valorContrato: toNumber(linha.valor_contrato),
      empenhadoContrato: toNumber(linha.empenhado_contrato),
      liquidadoContrato: toNumber(linha.liquidado_contrato),
      pagoContrato: toNumber(linha.pago_contrato),
      valorAConferir: Boolean(linha.valor_a_conferir),
      motivoValorAConferir: linha.motivo_valor_a_conferir ?? null,
    })),
    licitacoes: licitacoes.map((linha) => ({
      idRegistro: linha.id_registro,
      ano: Number(linha.ano),
      unidadeGestora: linha.unidade_gestora,
      modalidade: linha.modalidade,
      tipoLicitacao: linha.tipo_licitacao,
      processoLicitatorio: linha.processo_licitatorio,
      numeroEdital: linha.numero_edital,
      objeto: linha.objeto,
      dataPublicacao: linha.data_publicacao_oficial,
      dataHomologacao: linha.data_homologacao,
      valorEstimado: toNumber(linha.valor_estimado),
      orcamentoSigiloso: Boolean(linha.orcamento_sigiloso),
    })),
    totais: {
      quantidadeContratos,
      valorContrato: toNumber(totaisContratos?.valor),
      empenhadoContrato: toNumber(totaisContratos?.empenhado),
      liquidadoContrato: toNumber(totaisContratos?.liquidado),
      pagoContrato: toNumber(totaisContratos?.pago),
      pagoContratoSemConferir: toNumber(totaisContratos?.pago_sem_conferir),
      quantidadeValorAConferir: Number(totaisContratos?.conferir ?? 0),
      quantidadeLicitacoes,
      valorEstimadoLicitacoes: toNumber(totaisLicitacoes?.valor),
    },
    completude: {
      estimativa: true,
      parcial: anos.some((item) => item.parcial),
      anos,
      explicacao: EXPLICACAO_COMPLETUDE,
    },
  };
}
