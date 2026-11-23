import { db } from "../client";

/** Anos (do mais recente ao mais antigo) em que o portal tem caixa enviado ao Siconfi. */
export async function getAnosComCaixaSiconfi(
  portalSlug: string,
): Promise<number[]> {
  if (!portalSlug) return [];
  const rows = await db
    .selectFrom("fct_saldo_caixa_siconfi")
    .select("ano")
    .distinct()
    .where("portal_slug", "=", portalSlug)
    .orderBy("ano", "desc")
    .execute();
  return rows.map((r) => Number(r.ano));
}

/** Ano mais recente com caixa do Siconfi do portal; `null` quando não há nenhum. */
export async function anoMaisRecenteComCaixa(
  portalSlug: string,
): Promise<number | null> {
  return (await getAnosComCaixaSiconfi(portalSlug))[0] ?? null;
}
