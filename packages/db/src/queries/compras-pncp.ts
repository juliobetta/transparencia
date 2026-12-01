import { sql } from "kysely";
import { db } from "../client";

/** De onde a compra veio: API do PNCP (só a Prefeitura) ou repositório do ComprasGov (Prefeitura e órgãos municipais). */
export type OrigemDadoCompraPncp = "api_pncp" | "repositorio_comprasgov";

/** `portal_proprio` = cidade com portal municipal (a lista do PNCP não é exibida); `pncp_completo` = há compras vindas da API do PNCP; `somente_comprasgov` = só o repositório do ComprasGov, lista possivelmente incompleta. */
export type CoberturaComprasPncp =
  | "portal_proprio"
  | "pncp_completo"
  | "somente_comprasgov";

export interface CompraPncpDTO {
  numeroControlePncp: string;
  origemDado: OrigemDadoCompraPncp;
  ano: number;
  numeroCompra: string | null;
  processo: string | null;
  objeto: string | null;
  modalidade: string;
  situacaoCompra: string;
  dataPublicacao: string | null;
  dataAberturaProposta: string | null;
  valorEstimado: number | null;
  valorHomologado: number | null;
  /** `null` = desconhecido (coleta antiga sem o srp); nunca tratar como "não". */
  registroDePrecos: boolean | null;
  /** Unidade em primeiro lugar (distingue Prefeitura de fundos); razão social vem como segunda linha. */
  orgao: OrgaoCompraPncpDTO;
  /** Abertura das propostas quando existe; senão a publicação. O código diz qual das duas é. */
  dataPrincipal: DataPrincipalCompraPncpDTO | null;
  valorHomologadoSituacao: ValorHomologadoSituacao;
  /**
   * Só com homologada, estimado > 0 e homologado menor que o estimado; nunca em registro de preços.
   * Valores iguais (`sem_economia`) não geram economia: a tela mostra "R$ 0 (0%)" pela situação.
   */
  economia: EconomiaCompraPncpDTO | null;
  /** Fornecedores registrados nos itens (só compras homologadas têm); vazio quando não há. */
  fornecedores: string[];
  /** Link da compra no PNCP, montado do número de controle; nulo se o formato não bater. */
  linkPncp: string | null;
  /** Sala de disputa em outro sistema; nulo quando o link aponta para o próprio PNCP. */
  linkSistemaOrigem: string | null;
  anomaliaDesconto: AnomaliaDescontoCompraPncpDTO;
}

export interface OrgaoCompraPncpDTO {
  unidade: string | null;
  razaoSocial: string | null;
}

export interface DataPrincipalCompraPncpDTO {
  tipo: "abertura_propostas" | "publicacao";
  data: string;
}

export type ValorHomologadoSituacao =
  | "com_economia"
  | "sem_economia"
  | "sem_contratacao_registrada"
  | "acima_do_estimado"
  | "nao_informado";

export interface EconomiaCompraPncpDTO {
  valor: number;
  percentual: number;
}

export type AnomaliaDescontoCompraPncpDTO =
  | { situacao: "nao_avaliada" }
  | {
      situacao: "avaliada";
      /** Base do cálculo: soma dos itens registrados com valor homologado. */
      somaEstimadaItens: number;
      somaHomologadaItens: number;
      percentualDesconto: number | null;
    };

/**
 * Em `somente_comprasgov` a lista é um subconjunto das compras da cidade: `valorEstimado` e `valorHomologado` não podem
 * ser exibidos (somariam só parte do que a Prefeitura comprou); a tela mostra apenas `quantidadeCompras`.
 */
export interface TotaisComprasPncpDTO {
  quantidadeCompras: number;
  valorEstimado: number;
  valorHomologado: number;
}

export interface ComprasPncpDTO {
  /** Código da fonte no catálogo; a tela traduz para o nome. */
  fonte: "pncp";
  /** O município declarou estas compras ao PNCP; nunca somadas nem cruzadas com o TCE-RJ. */
  declaradoPeloMunicipio: true;
  compras: CompraPncpDTO[];
  /** A lista foi cortada em `limit` compras; os totais cobrem todas as compras do ano. */
  comprasTruncadas: boolean;
  totais: TotaisComprasPncpDTO;
  /** Maior ano com compras do município; só preenchido quando o ano pedido vem vazio. */
  ultimoAnoComCompras: number | null;
  coberturaCompras: CoberturaComprasPncp;
  /** Texto ao cidadão da lacuna de cobertura vigente (só ComprasGov ou PNCP mais ComprasGov); nulo com portal próprio. */
  avisoCoberturaCompras: string | null;
}

export interface GetComprasPncpParams {
  portalSlug: string;
  ano?: number;
  limit?: number;
  /** Uma compra só, pelo número de controle do PNCP (deep link `?compra=`); respeita `portalSlug`. */
  numeroControlePncp?: string;
}

const DEFAULT_LIMIT = 500;

type NumericValue = string | number | null;

const toNumber = (value: NumericValue | undefined): number =>
  value === null || value === undefined ? 0 : Number(value);

const toNullableNumber = (value: NumericValue | undefined): number | null =>
  value === null || value === undefined ? null : Number(value);

const toNullableBoolean = (
  value: boolean | null | undefined,
): boolean | null =>
  value === null || value === undefined ? null : Boolean(value);

const emptyResult: ComprasPncpDTO = {
  fonte: "pncp",
  declaradoPeloMunicipio: true,
  compras: [],
  comprasTruncadas: false,
  totais: { quantidadeCompras: 0, valorEstimado: 0, valorHomologado: 0 },
  ultimoAnoComCompras: null,
  coberturaCompras: "somente_comprasgov",
  avisoCoberturaCompras: null,
};

const SIGLAS = new Set(["SUS", "CNPJ", "CPF", "CRAS", "CREAS", "UPA", "UBS"]);
const PREPOSICOES = new Set(["de", "da", "do", "das", "dos", "e"]);
const SITUACAO_HOMOLOGADA = "homologado";
const HOST_PNCP = "pncp.gov.br";
const FORMATO_NUMERO_CONTROLE = /^(\d{14})-\d+-(\d+)\/(\d{4})$/;

/** Título de texto em caixa alta, sem restaurar acentos; siglas da lista fixa ficam em maiúsculas. */
const normalizarCaixa = (texto: string | null): string | null => {
  const limpo = texto?.trim().replace(/\s+/g, " ");
  if (!limpo) return null;
  return limpo
    .split(" ")
    .map((palavra, indice) => {
      const minuscula = palavra.toLowerCase();
      if (SIGLAS.has(palavra.toUpperCase())) return palavra.toUpperCase();
      if (indice > 0 && PREPOSICOES.has(minuscula)) return minuscula;
      return minuscula
        .split("-")
        .map((parte) => parte.charAt(0).toUpperCase() + parte.slice(1))
        .join("-");
    })
    .join(" ");
};

const montarLinkPncp = (numeroControle: string): string | null => {
  const partes = FORMATO_NUMERO_CONTROLE.exec(numeroControle);
  return partes
    ? `https://pncp.gov.br/app/editais/${partes[1]}/${partes[3]}/${Number(partes[2])}`
    : null;
};

const linkForaDoPncp = (link: string | null): string | null => {
  if (!link) return null;
  try {
    const { protocol, hostname } = new URL(link);
    const externo =
      hostname !== HOST_PNCP && !hostname.endsWith(`.${HOST_PNCP}`);
    return (protocol === "https:" || protocol === "http:") && externo
      ? link
      : null;
  } catch {
    return null;
  }
};

const dataPrincipalDaCompra = (
  abertura: string | null,
  publicacao: string | null,
): DataPrincipalCompraPncpDTO | null => {
  if (abertura) return { tipo: "abertura_propostas", data: abertura };
  return publicacao ? { tipo: "publicacao", data: publicacao } : null;
};

const situacaoDoValorHomologado = ({
  situacaoCompra,
  estimado,
  homologado,
  registroDePrecos,
}: {
  situacaoCompra: string;
  estimado: number | null;
  homologado: number | null;
  registroDePrecos: boolean | null;
}): ValorHomologadoSituacao => {
  if (homologado === null || situacaoCompra !== SITUACAO_HOMOLOGADA) {
    return "nao_informado";
  }
  if (homologado === 0) return "sem_contratacao_registrada";
  if (estimado === null || estimado <= 0) return "nao_informado";
  if (homologado > estimado) return "acima_do_estimado";
  if (registroDePrecos !== false) return "nao_informado";
  if (homologado === estimado) return "sem_economia";
  return "com_economia";
};

const economiaDaCompra = (
  situacao: ValorHomologadoSituacao,
  estimado: number | null,
  homologado: number | null,
): EconomiaCompraPncpDTO | null =>
  situacao === "com_economia" && estimado !== null && homologado !== null
    ? {
        valor: estimado - homologado,
        percentual: ((estimado - homologado) / estimado) * 100,
      }
    : null;

interface SomaItensLicitacao {
  estimado: number;
  homologado: number;
}

const chaveItens = (ano: number, numero: string): string => `${ano}|${numero}`;

/** Desconto pela soma dos itens só vale para compra homologada e fora de registro de preços. */
const anomaliaDaCompra = (
  somas: Map<string, SomaItensLicitacao>,
  ano: number,
  identificadores: (string | null)[],
): AnomaliaDescontoCompraPncpDTO => {
  const soma = identificadores
    .filter((id): id is string => id !== null && id !== "")
    .map((id) => somas.get(chaveItens(ano, id)))
    .find((encontrada) => encontrada !== undefined);
  if (!soma) return { situacao: "nao_avaliada" };
  return {
    situacao: "avaliada",
    somaEstimadaItens: soma.estimado,
    somaHomologadaItens: soma.homologado,
    percentualDesconto:
      soma.estimado > 0
        ? ((soma.estimado - soma.homologado) / soma.estimado) * 100
        : null,
  };
};

/** Soma dos itens registrados (com valor homologado) por (ano, número da licitação) do município. */
async function somarItensDasCompras(
  portalSlug: string,
  compras: {
    ano: number | string;
    numero_compra: string | null;
    processo: string | null;
  }[],
): Promise<Map<string, SomaItensLicitacao>> {
  const numeros = [
    ...new Set(
      compras
        .flatMap((compra) => [compra.numero_compra, compra.processo])
        .filter((numero): numero is string => !!numero),
    ),
  ];
  if (numeros.length === 0) return new Map();
  const anos = [...new Set(compras.map((compra) => Number(compra.ano)))];
  const linhas = await db
    .selectFrom("fct_licitacoes_itens")
    .where("portal_slug", "=", portalSlug)
    // itens do ComprasGov (outros órgãos, mesmo número de licitação) nunca entram na soma de uma compra da API
    .where("origem_dado", "=", "api_pncp")
    .where("ano", "in", anos)
    .where("licitacao_numero", "in", numeros)
    .where("valor_total_homologado", "is not", null)
    .select([
      "ano",
      "licitacao_numero",
      sql<NumericValue>`sum(valor_total_estimado)`.as("estimado"),
      sql<NumericValue>`sum(valor_total_homologado)`.as("homologado"),
    ])
    .groupBy(["ano", "licitacao_numero"])
    .execute();
  return new Map(
    linhas.map((linha) => [
      chaveItens(Number(linha.ano), linha.licitacao_numero),
      {
        estimado: toNumber(linha.estimado),
        homologado: toNumber(linha.homologado),
      },
    ]),
  );
}

/** Fornecedores dos itens de cada compra (nomes distintos, em ordem alfabética), por número de controle do PNCP. */
async function fornecedoresDasCompras(
  portalSlug: string,
  numerosControle: string[],
): Promise<Map<string, string[]>> {
  if (numerosControle.length === 0) return new Map();
  const linhas = await db
    .selectFrom("fct_licitacoes_itens")
    .where("portal_slug", "=", portalSlug)
    .where("numero_controle_pncp", "in", numerosControle)
    .where("fornecedor_nome", "is not", null)
    .select([
      "numero_controle_pncp",
      sql<
        string[]
      >`array_agg(distinct fornecedor_nome order by fornecedor_nome)`.as(
        "fornecedores",
      ),
    ])
    .groupBy("numero_controle_pncp")
    .execute();
  return new Map(
    linhas.map((linha) => [linha.numero_controle_pncp, linha.fornecedores]),
  );
}

/** Cobertura calculada no dbt; cidade sem registro cai no caso cauteloso (aviso de lista possivelmente incompleta). */
async function coberturaDasCompras(
  portalSlug: string,
): Promise<CoberturaComprasPncp> {
  const linha = await db
    .selectFrom("fct_pncp_cobertura_compras")
    .where("portal_slug", "=", portalSlug)
    .select("cobertura_compras")
    .executeTakeFirst();
  return (linha?.cobertura_compras ??
    "somente_comprasgov") as CoberturaComprasPncp;
}

/** Texto vigente da lacuna de cobertura das compras da cidade (uma só por cidade), se houver. */
async function avisoDeCoberturaDasCompras(
  portalSlug: string,
): Promise<string | null> {
  const linha = await db
    .selectFrom("fct_lacunas_conhecidas")
    .where("portal_slug", "=", portalSlug)
    .where("codigo", "in", [
      "compras_somente_comprasgov",
      "compras_pncp_e_comprasgov",
    ])
    .where("vigencia_inicio", "<=", sql<Date>`current_date`)
    .where((eb) =>
      eb.or([
        eb("vigencia_fim", "is", null),
        eb("vigencia_fim", ">=", sql<Date>`current_date`),
      ]),
    )
    .select("texto_cidadao")
    .executeTakeFirst();
  return linha?.texto_cidadao ?? null;
}

/** Número inteiro >= 0; NaN, infinito e negativo caem no padrão, nunca chegam ao SQL. */
const inteiroNaoNegativo = (
  valor: number | undefined,
  padrao: number,
): number =>
  valor !== undefined && Number.isFinite(valor)
    ? Math.max(0, Math.floor(valor))
    : padrao;

/** Compras que a Prefeitura publica no PNCP; lista própria, separada do TCE-RJ. */
export async function getComprasPncp({
  portalSlug,
  ano,
  limit = DEFAULT_LIMIT,
  numeroControlePncp,
}: GetComprasPncpParams): Promise<ComprasPncpDTO> {
  const limite = inteiroNaoNegativo(limit, DEFAULT_LIMIT);
  if (typeof portalSlug !== "string" || portalSlug.trim() === "") {
    return emptyResult;
  }

  const base = db
    .selectFrom("fct_pncp_compras")
    .where("portal_slug", "=", portalSlug)
    .$if(ano !== undefined, (qb) => qb.where("ano", "=", ano as number))
    .$if(!!numeroControlePncp, (qb) =>
      qb.where("numero_controle_pncp", "=", numeroControlePncp as string),
    );

  const [compras, totais] = await Promise.all([
    base
      .select([
        "numero_controle_pncp",
        "origem_dado",
        "ano",
        "numero_compra",
        "processo",
        "objeto",
        "link_sistema_origem",
        "modalidade",
        "situacao_compra",
        sql<string | null>`data_publicacao_pncp::text`.as(
          "data_publicacao_pncp",
        ),
        sql<string | null>`data_abertura_proposta::text`.as(
          "data_abertura_proposta",
        ),
        "valor_total_estimado",
        "valor_total_homologado",
        "registro_de_precos",
        "razao_social_orgao",
        "nome_unidade_orgao",
      ])
      .orderBy("data_publicacao_pncp", (ob) => ob.desc().nullsLast())
      .orderBy("numero_controle_pncp")
      .limit(limite)
      .execute(),
    base
      .select([
        sql<string>`count(*)`.as("quantidade"),
        sql<NumericValue>`coalesce(sum(valor_total_estimado), 0)`.as(
          "estimado",
        ),
        sql<NumericValue>`coalesce(sum(valor_total_homologado), 0)`.as(
          "homologado",
        ),
      ])
      .executeTakeFirst(),
  ]);

  const quantidadeCompras = Number(totais?.quantidade ?? 0);

  const [
    ultimoAno,
    itensPorCompra,
    fornecedoresPorCompra,
    cobertura,
    avisoCoberturaCompras,
  ] = await Promise.all([
    quantidadeCompras === 0
      ? db
          .selectFrom("fct_pncp_compras")
          .where("portal_slug", "=", portalSlug)
          .select(sql<number | null>`max(ano)`.as("ultimo_ano"))
          .executeTakeFirst()
      : Promise.resolve(undefined),
    somarItensDasCompras(portalSlug, compras),
    fornecedoresDasCompras(
      portalSlug,
      compras.map((linha) => linha.numero_controle_pncp),
    ),
    coberturaDasCompras(portalSlug),
    avisoDeCoberturaDasCompras(portalSlug),
  ]);

  return {
    fonte: "pncp",
    declaradoPeloMunicipio: true,
    comprasTruncadas: compras.length < quantidadeCompras,
    compras: compras.map((linha) => {
      const valorEstimado = toNullableNumber(linha.valor_total_estimado);
      const valorHomologado = toNullableNumber(linha.valor_total_homologado);
      const registroDePrecos = toNullableBoolean(linha.registro_de_precos);
      const valorHomologadoSituacao = situacaoDoValorHomologado({
        situacaoCompra: linha.situacao_compra,
        estimado: valorEstimado,
        homologado: valorHomologado,
        registroDePrecos,
      });
      return {
        numeroControlePncp: linha.numero_controle_pncp,
        origemDado: linha.origem_dado as OrigemDadoCompraPncp,
        ano: Number(linha.ano),
        numeroCompra: linha.numero_compra,
        processo: linha.processo,
        objeto: linha.objeto,
        linkSistemaOrigem: linkForaDoPncp(linha.link_sistema_origem),
        linkPncp: montarLinkPncp(linha.numero_controle_pncp),
        fornecedores:
          fornecedoresPorCompra.get(linha.numero_controle_pncp) ?? [],
        modalidade: linha.modalidade,
        situacaoCompra: linha.situacao_compra,
        dataPublicacao: linha.data_publicacao_pncp,
        dataAberturaProposta: linha.data_abertura_proposta,
        dataPrincipal: dataPrincipalDaCompra(
          linha.data_abertura_proposta,
          linha.data_publicacao_pncp,
        ),
        valorEstimado,
        valorHomologado,
        registroDePrecos,
        orgao: {
          unidade: normalizarCaixa(linha.nome_unidade_orgao),
          razaoSocial: normalizarCaixa(linha.razao_social_orgao),
        },
        valorHomologadoSituacao,
        economia: economiaDaCompra(
          valorHomologadoSituacao,
          valorEstimado,
          valorHomologado,
        ),
        // só compras da API são avaliadas: o repositório do ComprasGov é subconjunto e não sustenta alerta
        anomaliaDesconto: anomaliaDaCompra(
          itensPorCompra,
          Number(linha.ano),
          linha.origem_dado === "api_pncp" &&
            linha.situacao_compra === SITUACAO_HOMOLOGADA &&
            registroDePrecos === false
            ? [linha.numero_compra, linha.processo]
            : [],
        ),
      };
    }),
    ultimoAnoComCompras: toNullableNumber(ultimoAno?.ultimo_ano),
    coberturaCompras: cobertura,
    avisoCoberturaCompras,
    totais: {
      quantidadeCompras,
      valorEstimado: toNumber(totais?.estimado),
      valorHomologado: toNumber(totais?.homologado),
    },
  };
}

/** Primeiro ano com compras do município no PNCP; base do aviso de cobertura. `null` sem compras ou sem portal. */
export async function getPrimeiroAnoComprasPncp(
  portalSlug: string,
): Promise<number | null> {
  if (typeof portalSlug !== "string" || portalSlug.trim() === "") return null;
  const linha = await db
    .selectFrom("fct_pncp_compras")
    .where("portal_slug", "=", portalSlug)
    .select(sql<number | null>`min(ano)`.as("primeiro_ano"))
    .executeTakeFirst();
  return toNullableNumber(linha?.primeiro_ano);
}
