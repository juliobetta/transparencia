import { PortalNotFoundError, requirePortalConfig } from "@transparencia/db";
import { notFound } from "next/navigation";

/** Borda das páginas: slug fora do cadastro vira 404; qualquer outra falha (banco) propaga. */
export async function requirePortalConfigOr404(portalSlug: string) {
  try {
    return await requirePortalConfig(portalSlug);
  } catch (error) {
    if (error instanceof PortalNotFoundError) notFound();
    throw error;
  }
}
