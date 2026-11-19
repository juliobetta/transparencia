import { sql } from "kysely";
import { db } from "../client";
import type { GranularidadePeriodo } from "./frescor-fontes";

export type NivelCobertura =
  | "completa"
  | "parcial"
  | "defasada"
  | "sem_dado_na_fonte"
  | "sem_envio_base_federal"
  | "fonte_indisponivel"
  | "fonte_nao_configurada";

export interface CoberturaSecaoDTO {
  secao: string;
  nivel: NivelCobertura;
  /** O que a seção cobre, em linguagem cidadã (vem do seed, não da tela). */
  descricao: string;
  /** Códigos das fontes do catálogo ligadas à seção. */
  fontes: string[];
  /** Última coleta com sucesso entre as fontes da seção (ISO); nulo sem coleta. */
  ultimaColetaEm: string | null;
  /** Fim do período mais recente entregue (AAAA-MM-DD); nulo quando nenhuma fonte traz período. */
  periodoMaisRecente: string | null;
  granularidadePeriodo: GranularidadePeriodo | null;
}

export interface CoberturaSecaoLinha {
  secao: string;
  nivel_cobertura: NivelCobertura;
  descricao_secao: string;
  fontes: string[];
  ultima_coleta_em: Date | string | null;
  periodo_mais_recente_fim: string | null;
  granularidade_periodo: GranularidadePeriodo | null;
}

export function montarCoberturaSecoes(
  linhas: CoberturaSecaoLinha[],
): CoberturaSecaoDTO[] {
  return linhas.map((linha) => ({
    secao: linha.secao,
    nivel: linha.nivel_cobertura,
    descricao: linha.descricao_secao,
    fontes: linha.fontes,
    ultimaColetaEm: linha.ultima_coleta_em
      ? new Date(linha.ultima_coleta_em).toISOString()
      : null,
    periodoMaisRecente: linha.periodo_mais_recente_fim || null,
    granularidadePeriodo: linha.granularidade_periodo || null,
  }));
}

/** Nível de cobertura de cada seção do portal; vazio para slug inválido. */
export async function getCoberturaPorSecao(
  portalSlug: string,
): Promise<CoberturaSecaoDTO[]> {
  if (typeof portalSlug !== "string" || portalSlug.trim() === "") return [];

  const linhas = (await db
    .selectFrom("fct_cobertura_secao")
    .select([
      "secao",
      "nivel_cobertura",
      "descricao_secao",
      "fontes",
      "ultima_coleta_em",
      sql<string | null>`periodo_mais_recente_fim::text`.as(
        "periodo_mais_recente_fim",
      ),
      "granularidade_periodo",
    ])
    .where("portal_slug", "=", portalSlug)
    .orderBy("secao")
    .execute()) as CoberturaSecaoLinha[];

  return montarCoberturaSecoes(linhas);
}
