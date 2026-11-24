/**
 * Entidades de cada portal para o seletor da sidebar do layout raiz. O layout roda em toda rota: falha da consulta de
 * um portal degrada só o seletor dele (lista vazia, erro registrado) e nunca derruba o site nem os outros portais.
 * As páginas seguem propagando a falha (um 500 honesto em vez de um 404 de cidade válida).
 */
export async function loadEntidadesByPortal<T>(
  portalSlugs: readonly string[],
  fetchEntidades: (portalSlug: string) => Promise<T[]>,
  reportError: (portalSlug: string, error: unknown) => void,
): Promise<Record<string, T[]>> {
  const entries = await Promise.all(
    portalSlugs.map(async (slug) => {
      try {
        return [slug, await fetchEntidades(slug)] as const;
      } catch (error) {
        try {
          reportError(slug, error);
        } catch {
          // O relato falhou (ex.: cliente de telemetria quebrado): engole, o seletor só fica vazio.
        }
        return [slug, [] as T[]] as const;
      }
    }),
  );
  return Object.fromEntries(entries);
}
