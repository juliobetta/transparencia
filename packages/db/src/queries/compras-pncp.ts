import { sql } from "kysely";
import { db } from "../client";

export interface CompraPncpDTO {
  numeroControlePncp: string;
  ano: number;
  numeroCompra: string | null;
  processo: string | null;
  objeto: string | null;
  linkSistemaOrigem: string | null;
  modalidade: string;
  situacaoCompra: string;
  dataPublicacao: string | null;
  dataAberturaProposta: string | null;
  valorEstimado: number | null;
  valorHomologado: number | null;
  registroDePrecos: boolean;
}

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
  /** A lista foi cortada em `limit` itens; os totais cobrem todas as compras. */
  comprasTruncadas: boolean;
  totais: TotaisComprasPncpDTO;
}

export interface GetComprasPncpParams {
  portalSlug: string;
  ano?: number;
  limit?: number;
}

const DEFAULT_LIMIT = 500;

type NumericValue = string | number | null;

const toNumber = (value: NumericValue | undefined): number =>
  value === null || value === undefined ? 0 : Number(value);

const toNullableNumber = (value: NumericValue | undefined): number | null =>
  value === null || value === undefined ? null : Number(value);

const emptyResult: ComprasPncpDTO = {
  fonte: "pncp",
  declaradoPeloMunicipio: true,
  compras: [],
  comprasTruncadas: false,
  totais: { quantidadeCompras: 0, valorEstimado: 0, valorHomologado: 0 },
};

/** Compras que a Prefeitura publica no PNCP; lista própria, separada do TCE-RJ. */
export async function getComprasPncp({
  portalSlug,
  ano,
  limit = DEFAULT_LIMIT,
}: GetComprasPncpParams): Promise<ComprasPncpDTO> {
  if (typeof portalSlug !== "string" || portalSlug.trim() === "") {
    return emptyResult;
  }

  const base = db
    .selectFrom("fct_pncp_compras")
    .where("portal_slug", "=", portalSlug)
    .$if(ano !== undefined, (qb) => qb.where("ano", "=", ano as number));

  const [compras, totais] = await Promise.all([
    base
      .select([
        "numero_controle_pncp",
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
      ])
      .orderBy("data_publicacao_pncp", (ob) => ob.desc().nullsLast())
      .orderBy("numero_controle_pncp")
      .limit(limit)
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

  return {
    fonte: "pncp",
    declaradoPeloMunicipio: true,
    comprasTruncadas: quantidadeCompras > compras.length,
    compras: compras.map((linha) => ({
      numeroControlePncp: linha.numero_controle_pncp,
      ano: Number(linha.ano),
      numeroCompra: linha.numero_compra,
      processo: linha.processo,
      objeto: linha.objeto,
      linkSistemaOrigem: linha.link_sistema_origem,
      modalidade: linha.modalidade,
      situacaoCompra: linha.situacao_compra,
      dataPublicacao: linha.data_publicacao_pncp,
      dataAberturaProposta: linha.data_abertura_proposta,
      valorEstimado: toNullableNumber(linha.valor_total_estimado),
      valorHomologado: toNullableNumber(linha.valor_total_homologado),
      registroDePrecos: Boolean(linha.registro_de_precos),
    })),
    totais: {
      quantidadeCompras,
      valorEstimado: toNumber(totais?.estimado),
      valorHomologado: toNumber(totais?.homologado),
    },
  };
}
