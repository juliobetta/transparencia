import {
  getCountDivergenciasCadastraisPessoal,
  getDistribuicaoProventosMetrics,
  getEntidades,
  getExecucaoDecimoTerceiroMetrics,
  getFolhaVsServicosMetrics,
  getPercentualChefiasEfetivasMetrics,
  getPessoalRegimeMetrics,
  getPortalConfig,
  getRgfDividaPorAno,
  getServidoresDivergenciasCadastraisPessoal,
} from "@transparencia/db";
import { notFound } from "next/navigation";
import { createCachedDataLoader } from "@/lib/cache";

export interface PessoalSearchParams {
  ano?: string;
  entidades?: string;
}

export interface PessoalContext {
  selectedYear: number;
  isCurrentYear: boolean;
  entidadesIds?: string[];
}

export function parsePessoalContext(
  searchParams: PessoalSearchParams,
): PessoalContext {
  const currentYear = new Date().getFullYear();
  const parsedYear = searchParams?.ano ? Number(searchParams.ano) : NaN;
  const selectedYear =
    !Number.isNaN(parsedYear) && parsedYear > 1900 ? parsedYear : currentYear;
  const entidadesIds = searchParams?.entidades
    ? searchParams.entidades.split(",").filter(Boolean)
    : undefined;

  return {
    selectedYear,
    isCurrentYear: selectedYear === currentYear,
    entidadesIds,
  };
}

function requirePortalSlug(portalSlug: string): string {
  if (!portalSlug || typeof portalSlug !== "string") {
    throw new Error("portalSlug vazio: o tenant deve ser informado.");
  }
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

async function fetchRawPessoalData(
  portalSlug: string,
  searchParams: PessoalSearchParams,
) {
  const tenantSlug = requirePortalSlug(portalSlug);
  const context = parsePessoalContext(searchParams);
  const { selectedYear, entidadesIds } = context;
  const empresaIds = await resolveEmpresaIds(tenantSlug, entidadesIds);
  // Portal sem entidades não tem provedor municipal: esta página não existe para ele.
  if (empresaIds.length === 0) {
    notFound();
  }
  const previousYear = selectedYear - 1;

  const [
    folhaData,
    pctChefias,
    prevPctChefias,
    decimo13,
    distribuicaoProventos,
    regimeMetrics,
    prevRegimeMetrics,
    totalDivergencias,
    servidoresDivergentes,
    portalConfig,
    dividaPorAno,
  ] = await Promise.all([
    getFolhaVsServicosMetrics({
      years: [selectedYear, previousYear],
      empresaIds,
      portalSlug: tenantSlug,
    }),
    getPercentualChefiasEfetivasMetrics(tenantSlug, selectedYear),
    getPercentualChefiasEfetivasMetrics(tenantSlug, previousYear),
    getExecucaoDecimoTerceiroMetrics(tenantSlug, selectedYear, empresaIds),
    getDistribuicaoProventosMetrics(tenantSlug, selectedYear),
    getPessoalRegimeMetrics(tenantSlug, selectedYear),
    getPessoalRegimeMetrics(tenantSlug, previousYear),
    getCountDivergenciasCadastraisPessoal(tenantSlug, selectedYear),
    getServidoresDivergenciasCadastraisPessoal(tenantSlug, selectedYear, {
      empresaIds,
    }),
    getPortalConfig(tenantSlug),
    // Dívida do RGF; com falha da consulta, a seção diz que não há dado em vez de derrubar a página.
    getRgfDividaPorAno({ years: [selectedYear], portalSlug: tenantSlug }).catch(
      () => null,
    ),
  ]);

  return {
    context: {
      ...context,
      previousYear,
    },
    portalConfig,
    dividaPorAno,
    folhaData,
    pctChefias,
    prevPctChefias,
    decimo13,
    distribuicaoProventos,
    regimeMetrics,
    prevRegimeMetrics,
    totalDivergencias,
    servidoresDivergentes,
  };
}

export const loadPessoalData = createCachedDataLoader(
  fetchRawPessoalData,
  "pessoal",
);
