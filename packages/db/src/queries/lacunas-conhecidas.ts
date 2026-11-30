import { sql } from "kysely";
import { db } from "../client";

export type TipoLacuna = "lacuna" | "divergencia";

export interface LacunaConhecidaDTO {
  codigo: string;
  /** Fonte do catálogo a que a lacuna se refere, ou `todas_as_fontes`. */
  fonte: string;
  tipo: TipoLacuna;
  textoCidadao: string;
}

interface LacunaConhecidaLinha {
  codigo: string;
  fonte: string;
  tipo: TipoLacuna;
  texto_cidadao: string;
}

/**
 * Lacunas e divergências conhecidas do portal vigentes na data de referência
 * (AAAA-MM-DD). Vigência sem fim continua valendo.
 */
export async function getLacunasConhecidas(
  portalSlug: string,
  dataReferencia: string,
): Promise<LacunaConhecidaDTO[]> {
  if (typeof portalSlug !== "string" || portalSlug.trim() === "") return [];
  if (Number.isNaN(Date.parse(dataReferencia))) {
    throw new Error(`dataReferencia inválida: ${dataReferencia}`);
  }

  const linhas = (await db
    .selectFrom("fct_lacunas_conhecidas")
    .select(["codigo", "fonte", "tipo", "texto_cidadao"])
    .where("portal_slug", "=", portalSlug)
    .where("vigencia_inicio", "<=", dataReferencia)
    .where((eb) =>
      eb.or([
        eb("vigencia_fim", "is", null),
        eb("vigencia_fim", ">=", dataReferencia),
      ]),
    )
    .orderBy("tipo")
    .orderBy("codigo")
    .execute()) as LacunaConhecidaLinha[];

  return linhas.map((linha) => ({
    codigo: linha.codigo,
    fonte: linha.fonte,
    tipo: linha.tipo,
    textoCidadao: linha.texto_cidadao,
  }));
}

interface AvisoRgfAusenteLinha {
  texto_cidadao: string;
  ano_da_vigencia: number;
}

/**
 * Texto ao cidadão quando o Siconfi não traz o RGF do período que já deveria existir
 * (lacuna `rgf_ausente` de `fct_lacunas_conhecidas`), ou `null` quando o RGF está em dia.
 * O aviso vale para o ano selecionado a partir do ano em que a vigência começa (o fim do
 * último período publicado); anos anteriores têm o RGF completo e ficam sem aviso.
 */
export async function getAvisoRgfAusente(
  portalSlug: string,
  dataReferencia: string,
  ano: number,
): Promise<string | null> {
  if (typeof portalSlug !== "string" || portalSlug.trim() === "") return null;
  if (Number.isNaN(Date.parse(dataReferencia))) {
    throw new Error(`dataReferencia inválida: ${dataReferencia}`);
  }

  const linha = (await db
    .selectFrom("fct_lacunas_conhecidas")
    .select([
      "texto_cidadao",
      sql<number>`extract(year from vigencia_inicio)::int`.as(
        "ano_da_vigencia",
      ),
    ])
    .where("portal_slug", "=", portalSlug)
    .where("codigo", "=", "rgf_ausente")
    .where("vigencia_inicio", "<=", dataReferencia)
    .where((eb) =>
      eb.or([
        eb("vigencia_fim", "is", null),
        eb("vigencia_fim", ">=", dataReferencia),
      ]),
    )
    .executeTakeFirst()) as AvisoRgfAusenteLinha | undefined;

  if (!linha) return null;
  return ano >= linha.ano_da_vigencia ? linha.texto_cidadao : null;
}
