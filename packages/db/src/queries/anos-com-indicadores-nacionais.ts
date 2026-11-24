import { db } from "../client";

/** Anos (do mais recente ao mais antigo) com indicador de saúde do SIOPS do portal. */
export async function getAnosComSiops(portalSlug: string): Promise<number[]> {
  if (!portalSlug) return [];
  const rows = await db
    .selectFrom("fct_saude_minimo_constitucional")
    .select("ano")
    .distinct()
    .where("portal_slug", "=", portalSlug)
    // `sem_dado`: o município não transmitiu; não conta como ano com dado. `situacao` é not_null no mart, então `<>`
    // não perde linhas por NULL.
    .where("situacao", "<>", "sem_dado")
    .orderBy("ano", "desc")
    .execute();
  return rows.map((r) => Number(r.ano));
}

/** Anos (do mais recente ao mais antigo) com indicador de educação do SIOPE do portal. */
export async function getAnosComSiope(portalSlug: string): Promise<number[]> {
  if (!portalSlug) return [];
  const rows = await db
    .selectFrom("fct_educacao_siope_metricas")
    .select("ano")
    .distinct()
    .where("portal_slug", "=", portalSlug)
    .orderBy("ano", "desc")
    .execute();
  return rows.map((r) => Number(r.ano));
}
