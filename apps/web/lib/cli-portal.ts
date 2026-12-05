/** `--portal` não tem padrão: um comando que age sobre um município nunca escolhe um sozinho. */
export function requirePortalSlug(
  portalSlug: string | undefined,
  usage: string,
): string {
  const normalized = (portalSlug ?? "").trim();
  if (!normalized) {
    throw new Error(
      `--portal é obrigatório (slug do município cadastrado). Uso: ${usage}`,
    );
  }
  return normalized;
}
