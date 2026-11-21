import {
  type EmendasFederaisDTO,
  type EmendasFederaisFavorecidosDTO,
  getEmendasFederais,
  getEmendasFederaisFavorecidos,
} from "@transparencia/db";
import { createCachedDataLoader } from "@/lib/cache";
import { getPostHogServer } from "@/posthog-server";

export interface RawEmendasFederaisData {
  portalSlug: string;
  /** Nulo quando a consulta falhou: a página vira a página neutra. */
  emendas: EmendasFederaisDTO | null;
  /** Nulo quando a consulta falhou: a seção segue sem a lista de favorecidos. */
  favorecidos: EmendasFederaisFavorecidosDTO | null;
}

// Cache por consulta: a falha é lançada (não é cacheada) e tratada fora do cache.
const loadEmendasCached = createCachedDataLoader(
  getEmendasFederais,
  "emendas-federais",
);
const loadFavorecidosCached = createCachedDataLoader(
  getEmendasFederaisFavorecidos,
  "emendas-federais-favorecidos",
);

const reportFailure =
  (route: string) =>
  (erro: unknown): null => {
    getPostHogServer()?.captureException(erro as Error, undefined, { route });
    return null;
  };

export async function loadEmendasFederaisData(
  portalSlug: string,
): Promise<RawEmendasFederaisData> {
  const tenantSlug = portalSlug.trim();
  const [emendas, favorecidos] = await Promise.all([
    loadEmendasCached({ portalSlug: tenantSlug }).catch(
      reportFailure("emendas:federais"),
    ),
    loadFavorecidosCached({ portalSlug: tenantSlug }).catch(
      reportFailure("emendas:favorecidos"),
    ),
  ]);
  return { portalSlug: tenantSlug, emendas, favorecidos };
}
