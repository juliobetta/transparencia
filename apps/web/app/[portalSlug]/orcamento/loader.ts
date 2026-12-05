import {
  getEntidades,
  getExecucaoAnoAnterior,
  getExecucaoOrcamentariaMetrics,
  getOrcamentoFuncionalMetrics,
  getPortalConfig,
  getPosicaoFiscalMetrics,
  getRgfDividaPorAno,
  getSiconfiEvolucaoMensal,
  getSiconfiPosicaoFinanceira,
} from "@transparencia/db";
import { notFound } from "next/navigation";
import { createCachedDataLoader } from "@/lib/cache";

function summarizeExecucao(
  items: Array<{
    dotacaoAtualizada: number;
    empenhado: number;
    liquidado: number;
    pago: number;
  }>,
) {
  const totals = items.reduce(
    (acc, item) => ({
      totalDotacao: acc.totalDotacao + item.dotacaoAtualizada,
      totalEmpenhado: acc.totalEmpenhado + item.empenhado,
      totalLiquidado: acc.totalLiquidado + item.liquidado,
      totalPago: acc.totalPago + item.pago,
    }),
    { totalDotacao: 0, totalEmpenhado: 0, totalLiquidado: 0, totalPago: 0 },
  );
  const taxaExecucao =
    totals.totalDotacao > 0
      ? (totals.totalEmpenhado / totals.totalDotacao) * 100
      : 0;
  return { ...totals, taxaExecucao };
}

export interface OrcamentoSearchParams {
  ano?: string;
  entidades?: string;
}

export interface OrcamentoContext {
  selectedYear: number;
  isCurrentYear: boolean;
  entidadesIds?: string[];
}

export function parseOrcamentoContext(
  searchParams: OrcamentoSearchParams,
): OrcamentoContext {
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

function requireEmpresaIdsForMetrics(empresaIds: string[]): string[] {
  // Portal sem entidades não tem provedor municipal: esta página não existe para ele.
  if (empresaIds.length === 0) {
    notFound();
  }
  return empresaIds;
}

function mapExecucaoMetricsToLegacyItems(
  metrics: Awaited<ReturnType<typeof getExecucaoOrcamentariaMetrics>>,
) {
  return metrics
    .map((item) => ({
      ano: item.ano,
      empresa: item.unidadeCodigo || item.orgaoCodigo,
      codigo: item.orgaoCodigo,
      descricao:
        item.orgaoNome ||
        `Órgão ${item.orgaoCodigo} · Unidade ${item.unidadeCodigo}`,
      empenhado: item.totalEmpenhado,
      liquidado: item.totalLiquidado,
      pago: item.totalPago,
      dotacaoAtualizada: item.totalDotacaoAtualizada,
      taxaExecucao: item.taxaExecucao,
      percentualPago: item.percentualPago,
      alerta: item.alertaExecucao,
    }))
    .sort((a, b) => {
      // sort by dotacaoAtualizada descending, then by descricao ascending
      if (b.dotacaoAtualizada !== a.dotacaoAtualizada) {
        return b.dotacaoAtualizada - a.dotacaoAtualizada;
      }
      return a.descricao.localeCompare(b.descricao);
    });
}

async function fetchRawOrcamentoData(
  portalSlug: string,
  searchParams: OrcamentoSearchParams,
) {
  const tenantSlug = requirePortalSlug(portalSlug);
  const context = parseOrcamentoContext(searchParams);
  const { selectedYear, entidadesIds } = context;

  const empresaIds = requireEmpresaIdsForMetrics(
    await resolveEmpresaIds(tenantSlug, entidadesIds),
  );

  const [
    execucaoMetrics,
    funcionalData,
    portalConfig,
    posicaoFinanceira,
    evolucaoMensal,
    execucaoAnoAnterior,
    posicaoFiscal,
    lrfDivida,
  ] = await Promise.all([
    getExecucaoOrcamentariaMetrics(tenantSlug, selectedYear, empresaIds),
    getOrcamentoFuncionalMetrics(tenantSlug, selectedYear, empresaIds),
    getPortalConfig(tenantSlug),
    getSiconfiPosicaoFinanceira(tenantSlug, selectedYear),
    getSiconfiEvolucaoMensal(tenantSlug, selectedYear),
    getExecucaoAnoAnterior(tenantSlug, selectedYear, empresaIds),
    getPosicaoFiscalMetrics(tenantSlug, selectedYear, empresaIds),
    // Dívida do RGF (Siconfi), de qualquer cidade; sem dívida publicada ou com falha, a seção não aparece.
    // Só a entrada do ano sai do loader: o cache guarda JSON e um Map voltaria como {}.
    getRgfDividaPorAno({ years: [selectedYear], portalSlug: tenantSlug })
      .then((porAno) => porAno.get(selectedYear) ?? null)
      .catch(() => null),
  ]);

  const items = mapExecucaoMetricsToLegacyItems(execucaoMetrics);

  return {
    portalSlug: tenantSlug,
    context,
    portalConfig,
    items,
    funcionalData,
    summary: summarizeExecucao(items),
    execucaoAnoAnterior,
    restosPagosNoAno: posicaoFiscal?.restosPagosNoAno ?? 0,
    posicaoFinanceira,
    evolucaoMensal,
    lrfDivida,
  };
}

export const loadOrcamentoData = createCachedDataLoader(
  fetchRawOrcamentoData,
  "orcamento",
);
