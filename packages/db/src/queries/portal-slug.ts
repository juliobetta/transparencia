export interface PortalSlugSource {
  portalSlug: string;
  slugsLegados?: string[];
}

/** Slug que não pertence a nenhum município cadastrado: quem chama decide entre 404 e estado neutro. */
export class PortalNotFoundError extends Error {
  readonly portalSlug: string;

  constructor(portalSlug: string | null | undefined) {
    super(`Portal não encontrado no cadastro: "${portalSlug ?? ""}"`);
    this.name = "PortalNotFoundError";
    this.portalSlug = String(portalSlug ?? "");
  }
}

export function normalizePortalSlug(slug?: string | null): string {
  return typeof slug === "string" ? slug.trim().toLowerCase() : "";
}

/**
 * Resolve o slug (atual ou legado) para o slug canônico usando só o cadastro recebido.
 * Devolve `null` quando nenhum portal responde por ele: nunca cai em outro município.
 */
export function findCanonicalPortalSlug(
  slug: string | null | undefined,
  portais: readonly PortalSlugSource[],
): string | null {
  const normalized = normalizePortalSlug(slug);
  if (!normalized) return null;
  const match = portais.find(
    (portal) =>
      portal.portalSlug === normalized ||
      (portal.slugsLegados ?? []).includes(normalized),
  );
  return match?.portalSlug ?? null;
}

/** `slugs_legados` do seed: lista separada por ponto e vírgula. */
export function parseSlugsLegados(value: unknown): string[] {
  return String(value ?? "")
    .split(";")
    .map((slug) => slug.trim().toLowerCase())
    .filter(Boolean);
}
