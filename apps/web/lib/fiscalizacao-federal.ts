import {
  type EmendasFederaisDTO,
  type EmendasFederaisFavorecidosDTO,
  getEmendasFederais,
  getEmendasFederaisFavorecidos,
} from "@transparencia/db";

export interface FiscalizacaoFederalDados {
  /** Nulo quando a consulta falhou: a tela segue sem essa parte. */
  emendas: EmendasFederaisDTO | null;
  favorecidos: EmendasFederaisFavorecidosDTO | null;
}

/**
 * "Para fiscalizar" de uma área na cidade sem portal municipal: emendas federais da função da área.
 * Cada consulta falha sozinha, sem derrubar a página.
 */
export async function carregarFiscalizacaoFederal({
  portalSlug,
  ano,
  codigoFuncao,
}: {
  portalSlug: string;
  ano: number;
  codigoFuncao: string;
}): Promise<FiscalizacaoFederalDados> {
  const [emendas, favorecidos] = await Promise.all([
    getEmendasFederais({ portalSlug, ano, codigoFuncao }).catch(() => null),
    getEmendasFederaisFavorecidos({ portalSlug, ano, codigoFuncao }).catch(
      () => null,
    ),
  ]);
  return { emendas, favorecidos };
}
