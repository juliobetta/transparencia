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

export type NivelFonte = NivelCobertura | "nao_monitorada";

export type MotivoCobertura =
  | "fonte_ainda_nao_cadastrada"
  | "fonte_sem_monitoramento"
  | "coleta_nunca_registrada";

export interface NivelFonteDTO {
  fonte: string;
  nivel: NivelFonte;
}

export interface CoberturaSecaoDTO {
  secao: string;
  nivel: NivelCobertura;
  /** O que a seção cobre, em linguagem cidadã (vem do seed, não da tela). */
  descricao: string;
  /** Códigos das fontes do catálogo ligadas à seção. */
  fontes: string[];
  /** Nível de cada fonte da seção, para a tela explicar "2 de 3 fontes". */
  niveisFontes: NivelFonteDTO[];
  /** Fontes avaliadas na seção: cadastradas e monitoradas. */
  fontesTotal: number;
  /** Fontes avaliadas que entregaram (nível `completa`). */
  fontesEntregues: number;
  /** Só em `fonte_nao_configurada`: diz se nada existe ainda, só há fonte sem monitoramento ou a coleta nunca rodou. */
  motivo: MotivoCobertura | null;
  /** Fontes da seção ainda não cadastradas no portal: ficam fora do nível e a tela deve avisar. */
  fontesNaoConfiguradas: string[];
  /** Fontes da seção sem acompanhamento de coleta: ficam fora do nível e a tela deve avisar. */
  fontesSemMonitoramento: string[];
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
  niveis_fontes: NivelFonteDTO[];
  fontes_total: number;
  fontes_entregues: number;
  motivo_cobertura: MotivoCobertura | null;
  fontes_nao_configuradas: string[];
  fontes_sem_monitoramento: string[];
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
    niveisFontes: linha.niveis_fontes,
    fontesTotal: linha.fontes_total,
    fontesEntregues: linha.fontes_entregues,
    motivo: linha.motivo_cobertura,
    fontesNaoConfiguradas: linha.fontes_nao_configuradas,
    fontesSemMonitoramento: linha.fontes_sem_monitoramento,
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
      "niveis_fontes",
      "fontes_total",
      "fontes_entregues",
      "motivo_cobertura",
      "fontes_nao_configuradas",
      "fontes_sem_monitoramento",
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
