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
  /** Nulo quando o orçamento é sigiloso (o valor nem chega à tela) ou quando a fonte traz 0,00 ("sem valor informado"). */
  valorEstimado: number | null;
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
  /** Licitações com orçamento sigiloso: o valor não é exibido e fica fora de `valorEstimadoLicitacoes`. */
  quantidadeLicitacoesSigilosas: number;
  /** Soma dos valores estimados SEM as licitações sigilosas. */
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
  "Estimativa: comparamos, no ano mostrado, quantos órgãos e fundos da Prefeitura declararam contratos com quantos declararam licitações. " +
  "Quando os contratos vêm de menos órgãos e fundos que as licitações, pode haver contratos que não chegaram a esta lista.";

const DEFAULT_LIMIT = 500;

const TAMANHO_CNPJ = 14;

/** Texto no lugar do objeto quando ele pode identificar uma pessoa. */
export const TEXTO_OBJETO_NAO_EXIBIDO =
  "Objeto não exibido por conter dado pessoal";

const PALAVRAS_APOS_PACIENTE =
  "(?:a|ao|aos|as|com|da|das|de|do|dos|e|em|na|nas|no|nos|o|os|para|por|que|se|sob|seu|sua|atendid\\w*|internad\\w*|usuari\\w*|cadastrad\\w*|acamad\\w*|portador\\w*|cronic\\w*|ambulatori\\w*|hospitalizad\\w*|assistid\\w*|adult\\w*|pediatric\\w*|oncologic\\w*|renais?|psiquiatric\\w*)";

/**
 * REGRA PROVISÓRIA (LGPD): o texto livre do `objeto` de contratos e licitações pode citar beneficiário
 * de programa social, processo judicial ou paciente (infante, genitora, representante, mandado, home care,
 * aluguel social, CPF, paciente seguido de nome, iniciais de nome). Não use "judicial" nem "paciente" soltos:
 * pegariam farmácia judicial, pacientes internados, CAPS e gases medicinais.
 * Casa sem acento e sem diferença de caixa. A regra definitiva depende de parecer jurídico (inclui o
 * endereço de beneficiário de aluguel social) e não substitui advogado.
 */
export const PADRAO_OBJETO_COM_DADO_PESSOAL = new RegExp(
  [
    "infante",
    "genitor",
    "represent",
    "processo judicial",
    "mandado",
    "home care",
    "alugu(?:el|e)? social",
    "beneficio eventual",
    "\\bcpf\\b",
    // "paciente(s)" só quando o que vem depois pode ser nome ou inicial; palavra comum, artigo, preposição e
    // situação ("pacientes internados", "pacientes do CAPS") seguem visíveis.
    `\\bpacientes? (?!${PALAVRAS_APOS_PACIENTE}\\b)[a-z]`,
    // Sequência de três ou mais iniciais de nome (E.G.LE, S.M.A); duas só pegariam siglas como "P.U".
    "\\b[a-z]\\.[a-z]{1,2}\\.[a-z]{1,2}\\b",
  ].join("|"),
);

const semAcentoEmMinusculas = (texto: string): string =>
  texto
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

const objetoCasaPadraoPessoal = (objeto: string | null): boolean =>
  objeto !== null &&
  PADRAO_OBJETO_COM_DADO_PESSOAL.test(semAcentoEmMinusculas(objeto));

/** Sigiloso nunca sai do db; 0,00 e ausente são "sem valor informado". */
const valorEstimadoExibivel = (
  valor: string | number | null,
  sigiloso: boolean,
): number | null => {
  if (sigiloso) return null;
  const numero = toNumber(valor);
  return numero === 0 ? null : numero;
};

/** Objeto exibível: nulo continua nulo; dado pessoal vira o texto neutro. */
const objetoExibivel = (
  objeto: string | null,
  ocultar: boolean,
): string | null => {
  if (objeto === null) return null;
  return ocultar || objetoCasaPadraoPessoal(objeto)
    ? TEXTO_OBJETO_NAO_EXIBIDO
    : objeto;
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
  quantidadeLicitacoesSigilosas: 0,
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
          sql<NumericValue>`coalesce(sum(valor_estimado) filter (where not orcamento_sigiloso), 0)`.as(
            "valor",
          ),
          sql<string>`count(*) filter (where orcamento_sigiloso)`.as(
            "sigilosas",
          ),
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
      objeto: objetoExibivel(
        linha.objeto,
        fornecedorDoContrato(linha.contratado, linha.documento_contratado)
          .tipoFornecedor === "pessoa_fisica",
      ),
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
      objeto: objetoExibivel(linha.objeto, false),
      dataPublicacao: linha.data_publicacao_oficial,
      dataHomologacao: linha.data_homologacao,
      valorEstimado: valorEstimadoExibivel(
        linha.valor_estimado,
        Boolean(linha.orcamento_sigiloso),
      ),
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
      quantidadeLicitacoesSigilosas: Number(totaisLicitacoes?.sigilosas ?? 0),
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
