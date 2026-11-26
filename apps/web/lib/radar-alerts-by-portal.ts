import { portalSemProvedorMunicipal } from "@transparencia/db";

type ContagemPorAno = Record<number, number>;

/**
 * Contagem de alertas críticos do Radar por portal e ano, para o menu lateral e a barra inferior.
 * Cidade sem portal municipal fica sem contagem: o Radar usa dados da Prefeitura, então o selo não pode aparecer ali.
 */
export function buildRadarAlertsByPortal(
  portais: Array<{ portalSlug: string; baseHost: string }>,
  contagens: Array<ContagemPorAno | undefined>,
): Record<string, ContagemPorAno> {
  return Object.fromEntries(
    portais.map((portal, indice) => [
      portal.portalSlug,
      portalSemProvedorMunicipal(portal) ? {} : (contagens[indice] ?? {}),
    ]),
  );
}
