interface MetricasDespesas {
  empenhado: number;
  liquidado: number;
  pago: number;
  taxaLiquidacao: number;
  taxaPagamento: number;
}

import {
  getAnaliseDespesasMetrics,
  getDespesasPorFuncaoMetrics,
  getEntidades,
  getOpacidadeContabilMetrics,
  getPortalConfig,
  getPosicaoFiscalDetalhesMetrics,
  getRadarGastosSensiveisMetrics,
  getRestosAPagarHistoricoMetrics,
  getRestosAPagarResumoMetrics,
  getTopFornecedoresExecucaoMetrics,
} from "@transparencia/db";
import { notFound } from "next/navigation";
import { createCachedDataLoader } from "@/lib/cache";
import { loadSourceFreshnessOrEmpty } from "@/lib/frescor-fontes";

export interface DespesasSearchParams {
  ano?: string;
  entidades?: string;
}

export interface DespesasContext {
  selectedYear: number;
  isCurrentYear: boolean;
  entidadesIds?: string[];
}

export function parseDespesasContext(
  searchParams: DespesasSearchParams,
): DespesasContext {
  const currentYear = new Date().getFullYear();
  const selectedYear = searchParams.ano
    ? Number(searchParams.ano)
    : currentYear;
  const entidadesIds = searchParams.entidades
    ? searchParams.entidades.split(",").filter(Boolean)
    : undefined;

  return {
    selectedYear,
    isCurrentYear: selectedYear === currentYear,
    entidadesIds,
  };
}

function requirePortalSlug(portalSlug: string): string {
  const normalized = portalSlug.trim();
  if (!normalized) {
    throw new Error("portalSlug vazio: o tenant deve ser informado.");
  }
  return normalized;
}

async function resolveEmpresaIds(
  portalSlug: string,
  entidadesIds?: string[],
): Promise<string[]> {
  if (entidadesIds && entidadesIds.length > 0) {
    return entidadesIds;
  }

  const entidades = await getEntidades(portalSlug);
  return entidades.map((entidade) => entidade.id).filter(Boolean);
}

function summarizeAnaliseDespesasMetrics(
  metrics: Awaited<ReturnType<typeof getAnaliseDespesasMetrics>>,
): MetricasDespesas {
  const totais = metrics.reduce(
    (acc, item) => {
      acc.empenhado += item.totalEmpenhado;
      acc.liquidado += item.totalLiquidado;
      acc.pago += item.totalPago;
      return acc;
    },
    { empenhado: 0, liquidado: 0, pago: 0 },
  );

  return {
    empenhado: totais.empenhado,
    liquidado: totais.liquidado,
    pago: totais.pago,
    taxaLiquidacao:
      totais.empenhado > 0 ? (totais.liquidado / totais.empenhado) * 100 : 0,
    taxaPagamento:
      totais.empenhado > 0 ? (totais.pago / totais.empenhado) * 100 : 0,
  };
}

function requireEmpresaIdsForMetrics(
  _portalSlug: string,
  empresaIds: string[],
): string[] {
  // Portal sem entidades não tem provedor municipal: esta página não existe para ele.
  if (empresaIds.length === 0) {
    notFound();
  }
  return empresaIds;
}

const LIMITE_FORNECEDORES = 10;

async function fetchRawDespesasData(
  portalSlug: string,
  searchParams: DespesasSearchParams,
) {
  const tenantSlug = requirePortalSlug(portalSlug);
  const context = parseDespesasContext(searchParams);
  const { selectedYear, entidadesIds } = context;
  const empresaIds = requireEmpresaIdsForMetrics(
    tenantSlug,
    await resolveEmpresaIds(tenantSlug, entidadesIds),
  );

  const [
    analiseDespesasMetrics,
    radarGastosSensiveis,
    restosResumo,
    posicaoDetalhes,
    restosHistorico,
    opacidadeContabil,
    portalConfig,
    areasPorFuncao,
    topFornecedores,
    frescorFontes,
  ] = await Promise.all([
    getAnaliseDespesasMetrics(tenantSlug, selectedYear, empresaIds),
    getRadarGastosSensiveisMetrics(tenantSlug, selectedYear, empresaIds),
    getRestosAPagarResumoMetrics(tenantSlug, selectedYear, empresaIds),
    getPosicaoFiscalDetalhesMetrics(tenantSlug, selectedYear, empresaIds),
    getRestosAPagarHistoricoMetrics(tenantSlug, selectedYear, empresaIds),
    getOpacidadeContabilMetrics(tenantSlug, selectedYear),
    getPortalConfig(tenantSlug),
    getDespesasPorFuncaoMetrics(tenantSlug, selectedYear, empresaIds),
    getTopFornecedoresExecucaoMetrics({
      portalSlug: tenantSlug,
      year: selectedYear,
      empresaIds,
      limit: LIMITE_FORNECEDORES,
    }),
    loadSourceFreshnessOrEmpty(tenantSlug),
  ]);

  const metricasGerais = summarizeAnaliseDespesasMetrics(
    analiseDespesasMetrics,
  );

  const restosAnoAtual = posicaoDetalhes.restosPendentes.find(
    (r) => r.ano === selectedYear,
  );
  const liquidadoPendenteAnoAtual = restosAnoAtual
    ? Math.max(0, (restosAnoAtual.liquidado || 0) - (restosAnoAtual.pago || 0))
    : 0;

  const restosResumoEnriquecido = {
    ...restosResumo,
    totalPendente: posicaoDetalhes.restosPendentesTotal,
    totalLiquidadoPendente: liquidadoPendenteAnoAtual,
    fornecedoresAguardando:
      posicaoDetalhes.totalCredoresAdmAtual ??
      restosResumo.fornecedoresAguardando,
  };

  return {
    portalSlug: tenantSlug,
    context,
    portalConfig,
    metricasGerais,
    radarGastosSensiveis,
    restosResumo: restosResumoEnriquecido,
    restosHistorico,
    opacidadeContabil,
    areasPorFuncao,
    topFornecedores,
    frescorFontes,
  };
}

export const loadDespesasData = createCachedDataLoader(
  fetchRawDespesasData,
  "despesas-v7",
);
