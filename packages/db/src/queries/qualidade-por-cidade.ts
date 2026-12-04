import { db } from "../client";

export interface QualidadePorCidadeDTO {
  portalSlug: string;
  nomeCidade: string;
  periodosPessoalTotal: number;
  periodosPessoalAConferir: number;
  seriesPessoalCurtas: number;
  periodosDividaTotal: number;
  periodosDividaAConferir: number;
  fontesTotal: number;
  fontesAusentes: string[];
}

export interface QualidadePorCidadeLinha {
  portal_slug: string;
  nome_cidade: string;
  periodos_pessoal_total: number;
  periodos_pessoal_a_conferir: number;
  series_pessoal_curtas: number;
  periodos_divida_total: number;
  periodos_divida_a_conferir: number;
  fontes_total: number;
  fontes_ausentes: string[] | null;
}

export function montarQualidadePorCidade(
  linhas: QualidadePorCidadeLinha[],
): QualidadePorCidadeDTO[] {
  return linhas.map((linha) => ({
    portalSlug: linha.portal_slug,
    nomeCidade: linha.nome_cidade,
    periodosPessoalTotal: Number(linha.periodos_pessoal_total),
    periodosPessoalAConferir: Number(linha.periodos_pessoal_a_conferir),
    seriesPessoalCurtas: Number(linha.series_pessoal_curtas),
    periodosDividaTotal: Number(linha.periodos_divida_total),
    periodosDividaAConferir: Number(linha.periodos_divida_a_conferir),
    fontesTotal: Number(linha.fontes_total),
    fontesAusentes: linha.fontes_ausentes ?? [],
  }));
}

/** Painel interno: o que o pipeline marcou como dado a conferir, séries curtas e fontes sem coleta, por cidade. */
export async function getQualidadePorCidade(): Promise<
  QualidadePorCidadeDTO[]
> {
  const linhas = (await db
    .selectFrom("fct_qualidade_por_cidade as q")
    .innerJoin("dim_portais as p", "p.portal_slug", "q.portal_slug")
    .select([
      "q.portal_slug",
      "p.display_name as nome_cidade",
      "q.periodos_pessoal_total",
      "q.periodos_pessoal_a_conferir",
      "q.series_pessoal_curtas",
      "q.periodos_divida_total",
      "q.periodos_divida_a_conferir",
      "q.fontes_total",
      "q.fontes_ausentes",
    ])
    .orderBy("p.display_name")
    .execute()) as QualidadePorCidadeLinha[];

  return montarQualidadePorCidade(linhas);
}
