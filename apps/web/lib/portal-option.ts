import {
  type PortalConfig,
  portalSemProvedorMunicipal,
} from "@transparencia/db";
import type { PortalOption } from "@transparencia/ui";

/** Recorte do cadastro que o menu e os seletores de cidade recebem; campo fora daqui não chega à tela. */
export function toPortalOption(portal: PortalConfig): PortalOption {
  return {
    portalSlug: portal.portalSlug,
    displayName: portal.displayName,
    slugsLegados: portal.slugsLegados,
    uf: portal.uf,
    regiao: portal.regiao,
    populacaoResidente: portal.populacaoResidente,
    portalUrl: portal.portalUrl,
    anoInicial: portal.anoInicial,
    dataExtracao: portal.dataExtracao,
    previdencia: portal.previdencia,
    semProvedorMunicipal: portalSemProvedorMunicipal(portal),
  };
}
