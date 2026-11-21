import {
  type AreaUnidadeGestora,
  type EmendasFederaisDTO,
  type EmendasFederaisFavorecidosDTO,
  getEmendasFederais,
  getEmendasFederaisFavorecidos,
  getLicitacoesTcePorArea,
  type LicitacaoTceDTO,
} from "@transparencia/db";

/** Limite de linhas da lista de licitações; a quantidade total vem separada. */
const LIMITE_LICITACOES = 100;

export interface FiscalizacaoFederalDados {
  licitacoes: LicitacaoTceDTO[];
  quantidadeLicitacoes: number;
  /** Nulo quando a consulta falhou: a tela segue sem essa parte. */
  emendas: EmendasFederaisDTO | null;
  favorecidos: EmendasFederaisFavorecidosDTO | null;
}

/**
 * "Para fiscalizar" de uma área na cidade sem portal municipal: licitações do Tribunal de Contas pela
 * unidade gestora e emendas federais da função da área. Cada consulta falha sozinha, sem derrubar a página.
 */
export async function carregarFiscalizacaoFederal({
  portalSlug,
  ano,
  area,
  codigoFuncao,
}: {
  portalSlug: string;
  ano: number;
  area: Exclude<AreaUnidadeGestora, "outras">;
  codigoFuncao: string;
}): Promise<FiscalizacaoFederalDados> {
  const [licitacoes, emendas, favorecidos] = await Promise.all([
    getLicitacoesTcePorArea({
      portalSlug,
      ano,
      area,
      limit: LIMITE_LICITACOES,
    }).catch(() => null),
    getEmendasFederais({ portalSlug, ano, codigoFuncao }).catch(() => null),
    getEmendasFederaisFavorecidos({ portalSlug, ano, codigoFuncao }).catch(
      () => null,
    ),
  ]);
  return {
    licitacoes: licitacoes?.licitacoes ?? [],
    quantidadeLicitacoes: licitacoes?.quantidadeLicitacoes ?? 0,
    emendas,
    favorecidos,
  };
}
