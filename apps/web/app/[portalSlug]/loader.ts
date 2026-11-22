import type {
  FarmaciaSentinelasDTO,
  ResumoFarmaciaSusDTO,
} from "@transparencia/db";
import {
  calcularSituacaoHome,
  getCoberturaPorSecao,
  getContratosServicosVigentes,
  getDecimoTerceiroHome,
  getDistribucaoModalidadesMetrics,
  getEducacaoSiope,
  getEntidades,
  getExecucaoAnoAnterior,
  getExecucaoOrcamentariaMetrics,
  getFarmaciaSentinelas,
  getFolhaVsServicosMetrics,
  getFontesReceitaMetrics,
  getLicitacaoGapsMetrics,
  getLicitacoesEmAndamentoMetrics,
  getLimiteMaximoLrfPessoal,
  getObrasPorPortal,
  getPercentualChefiasEfetivasMetrics,
  getPessoalRegimeMetrics,
  getPortalConfig,
  getPosicaoFiscalDetalhesMetrics,
  getPosicaoFiscalMetrics,
  getRadarCivicoAlertas,
  getResumoEducacao,
  getResumoFarmaciaSus,
  getResumoObrasPorPortal,
  getRgfPessoalPorAno,
  getSaudeMinimoConstitucional,
  getSiconfiPosicaoFinanceira,
  montarPerfilCidade,
  portalSemProvedorMunicipal,
} from "@transparencia/db";
import { notFound } from "next/navigation";
import { createCachedDataLoader } from "@/lib/cache";
import { getPostHogServer } from "@/posthog-server";
import { loadEmendasFederaisData } from "./emendas/loader";

const RESUMO_FARMACIA_INDISPONIVEL: ResumoFarmaciaSusDTO = {
  status: "indisponivel",
  dataColeta: null,
  dataPosicaoMaisRecente: null,
  diasDesdePosicaoMaisRecente: null,
};

const SENTINELAS_FARMACIA_VAZIO: FarmaciaSentinelasDTO = {
  totalUnidadesAtivas: 0,
  indicadores: {
    totalEssenciais: 0,
    essenciaisNoEstoque: 0,
    essenciaisSomenteLoteVencido: 0,
    essenciaisSomenteCombinacao: 0,
    essenciaisSemRegistro: 0,
  },
  sentinelas: [],
};

export interface PortalRouteSearchParams {
  ano?: string;
  entidades?: string;
}

export interface PortalRouteContext {
  currentYear: number;
  selectedYear: number;
  isCurrentYear: boolean;
  entidadesIds?: string[];
}

export function parsePortalRouteContext(
  searchParams: PortalRouteSearchParams,
): PortalRouteContext {
  const currentYear = new Date().getFullYear();
  const selectedYear = searchParams.ano
    ? Number(searchParams.ano)
    : currentYear;
  const entidadesIds = searchParams.entidades
    ? searchParams.entidades.split(",").filter(Boolean)
    : undefined;

  return {
    currentYear,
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

function summarizeExecucaoMetrics(
  metrics: Awaited<ReturnType<typeof getExecucaoOrcamentariaMetrics>>,
) {
  const totalEmpenhado = metrics.reduce(
    (acc, item) => acc + item.totalEmpenhado,
    0,
  );
  const totalLiquidado = metrics.reduce(
    (acc, item) => acc + item.totalLiquidado,
    0,
  );
  const totalPago = metrics.reduce((acc, item) => acc + item.totalPago, 0);
  const totalDotacao = metrics.reduce(
    (acc, item) => acc + item.totalDotacaoAtualizada,
    0,
  );

  return {
    totalEmpenhado,
    totalLiquidado,
    totalPago,
    totalDotacao,
    saldoOrcamentario: totalDotacao - totalEmpenhado,
  };
}

function mapFontesMetricToLegacy(
  fontes: NonNullable<Awaited<ReturnType<typeof getFontesReceitaMetrics>>>,
) {
  const receitaPropria = fontes.receitaPropriaArrecadado;
  const transferenciasUniao = fontes.transferenciasUniaoArrecadado;
  const transferenciasEstado = fontes.transferenciasEstadoArrecadado;
  const total = fontes.totalArrecadado;

  const pctPropriaPrevisto =
    fontes.totalPrevisto > 0
      ? (fontes.receitaPropriaPrevisto / fontes.totalPrevisto) * 100
      : 0;

  const pctArrecadado =
    fontes.totalPrevisto > 0
      ? fontes.totalArrecadado / fontes.totalPrevisto
      : 0;

  return {
    ano: fontes.ano,
    receitaPropria,
    transferenciasUniao,
    transferenciasEstado,
    total,
    pctPropria: fontes.pctPropria,
    pctPropriaPrevisto,
    alertaDependencia: fontes.alertaDependencia,
    receitaPropriaPrevisto: fontes.receitaPropriaPrevisto,
    receitaPropriaArrecadado: fontes.receitaPropriaArrecadado,
    transferenciasUniaoPrevisto: fontes.transferenciasUniaoPrevisto,
    transferenciasUniaoArrecadado: fontes.transferenciasUniaoArrecadado,
    transferenciasEstadoPrevisto: fontes.transferenciasEstadoPrevisto,
    transferenciasEstadoArrecadado: fontes.transferenciasEstadoArrecadado,
    totalPrevisto: fontes.totalPrevisto,
    totalArrecadado: fontes.totalArrecadado,
    pctArrecadado,
    totalPctChange: null,
    emendasTotalArrecadado: fontes.emendasTotalArrecadado,
    emendasPixArrecadado: fontes.emendasPixArrecadado,
    emendasIndividuaisArrecadado: fontes.emendasIndividuaisArrecadado,
    fpmArrecadado: fontes.fpmArrecadado,
    icmsArrecadado: fontes.icmsArrecadado,
    issIptuArrecadado: fontes.issIptuArrecadado,
  };
}

async function fetchRawVisaoGeralData(
  portalSlug: string,
  searchParams: PortalRouteSearchParams,
) {
  const tenantSlug = requirePortalSlug(portalSlug);
  const context = parsePortalRouteContext(searchParams);
  const { selectedYear, entidadesIds } = context;

  const [empresaIds, portalConfig] = await Promise.all([
    resolveEmpresaIds(tenantSlug, entidadesIds),
    getPortalConfig(tenantSlug),
  ]);
  const hasNoEntities = empresaIds.length === 0;
  // O modo vem do cadastro do portal, não da cobertura: falha passageira da cobertura não muda o modo.
  const semProvedorMunicipal = portalConfig
    ? portalSemProvedorMunicipal(portalConfig)
    : false;
  // Slug desconhecido (por exemplo, um caminho de WordPress vindo de scan automatizado)
  // e portal com provedor municipal mas sem entidades dão 404. Só o portal sem provedor
  // municipal segue sem entidades, sem consultar os marts municipais.
  if (hasNoEntities && (!portalConfig || !semProvedorMunicipal)) {
    notFound();
  }
  const onlyWithEntities = <T>(query: () => Promise<T>, emptyValue: T) =>
    hasNoEntities ? Promise.resolve(emptyValue) : query();

  const [
    posicaoMetricas,
    execMetricas,
    execucaoAnoAnterior,
    gaps,
    fontesMetricas,
    posicaoDetalhada,
    folhaData,
    pctChefiasEfetivas,
    contratosServicosVigentes,
    lrfLimiteMaximo,
    posicaoFinanceira,
    radarAlertas,
    licitacoesEmAndamento,
    resumoObras,
    obrasPreview,
    resumoEducacao,
    resumoFarmacia,
    minimoSaudeDto,
    siopeEducacao,
    decimoTerceiro,
    modalidades,
    regimePessoal,
  ] = await Promise.all([
    onlyWithEntities(
      () => getPosicaoFiscalMetrics(tenantSlug, selectedYear, empresaIds),
      null,
    ),
    onlyWithEntities(
      () =>
        getExecucaoOrcamentariaMetrics(tenantSlug, selectedYear, empresaIds),
      [],
    ),
    // Mesma régua de /orcamento: percentual pago do ano anterior inteiro.
    onlyWithEntities(
      () => getExecucaoAnoAnterior(tenantSlug, selectedYear, empresaIds),
      { anoAnterior: selectedYear - 1, percentualPago: null },
    ),
    onlyWithEntities(
      () => getLicitacaoGapsMetrics(tenantSlug, selectedYear, empresaIds),
      [],
    ),
    onlyWithEntities(
      () => getFontesReceitaMetrics(tenantSlug, selectedYear, empresaIds),
      null,
    ),
    onlyWithEntities(
      () =>
        getPosicaoFiscalDetalhesMetrics(tenantSlug, selectedYear, empresaIds),
      {
        portalSlug: tenantSlug,
        ano: selectedYear,
        restosPendentesTotal: 0,
        restosPendentesAnteriores: 0,
        restosPendentes: [],
        topCredoresAdmAtual: [],
        totalCredoresAdmAtual: 0,
      },
    ),
    onlyWithEntities(
      () =>
        getFolhaVsServicosMetrics({
          years: [selectedYear],
          empresaIds,
          portalSlug: tenantSlug,
        }),
      [],
    ),
    onlyWithEntities(
      () => getPercentualChefiasEfetivasMetrics(tenantSlug, selectedYear),
      null,
    ),
    onlyWithEntities(
      () => getContratosServicosVigentes(tenantSlug, selectedYear, empresaIds),
      [],
    ),
    getLimiteMaximoLrfPessoal(selectedYear),
    // Sem portal municipal o caixa do Tesouro é uma seção própria da home: falha vira "sem dado", sem derrubar a página.
    semProvedorMunicipal
      ? getSiconfiPosicaoFinanceira(tenantSlug, selectedYear).catch(() => null)
      : getSiconfiPosicaoFinanceira(tenantSlug, selectedYear),
    onlyWithEntities(
      () => getRadarCivicoAlertas(tenantSlug, { ano: selectedYear, limite: 6 }),
      [],
    ),
    onlyWithEntities(
      () =>
        getLicitacoesEmAndamentoMetrics(tenantSlug, {
          ano: selectedYear,
          empresaIds,
        }),
      [],
    ),
    getResumoObrasPorPortal(tenantSlug, { ano: selectedYear }),
    getObrasPorPortal(tenantSlug, { ano: selectedYear, limite: 25 }),
    getResumoEducacao(tenantSlug, selectedYear),
    getResumoFarmaciaSus(tenantSlug).catch(
      (): ResumoFarmaciaSusDTO => RESUMO_FARMACIA_INDISPONIVEL,
    ),
    // Mesmas queries das páginas internas: o percentual da home nunca é recalculado.
    // Fonte ausente ou com falha vira `null` (área `indisponivel`), sem derrubar a home.
    getSaudeMinimoConstitucional({
      portalSlug: tenantSlug,
      ano: selectedYear,
    }).catch(() => null),
    getEducacaoSiope({ portalSlug: tenantSlug, ano: selectedYear }).catch(
      () => null,
    ),
    onlyWithEntities(
      () => getDecimoTerceiroHome(tenantSlug, selectedYear, { empresaIds }),
      null,
    ),
    // Mesmas queries de /licitacoes e /pessoal: alimentam o resumo dos atalhos.
    onlyWithEntities(
      () =>
        getDistribucaoModalidadesMetrics(
          tenantSlug,
          selectedYear,
          empresaIds,
        ).catch(() => []),
      [],
    ),
    onlyWithEntities(
      () => getPessoalRegimeMetrics(tenantSlug, selectedYear).catch(() => []),
      [],
    ),
  ]);

  const minimoSaude = minimoSaudeDto?.minimo ?? null;
  const minimoEducacao = siopeEducacao?.minimos.mde ?? null;
  const situacaoHome = calcularSituacaoHome({
    anoFechado: selectedYear < context.currentYear,
    minimoSaude,
    farmaciaStatus: resumoFarmacia?.status,
    resumoObras: resumoObras ?? null,
    minimoEducacao,
    crescimentoPontosIdeb: resumoEducacao?.crescimentoPontosIdeb,
  });

  const sentinelasFarmacia =
    resumoFarmacia?.status === "conforme"
      ? await getFarmaciaSentinelas(tenantSlug).catch(
          (): FarmaciaSentinelasDTO => SENTINELAS_FARMACIA_VAZIO,
        )
      : SENTINELAS_FARMACIA_VAZIO;

  const execSummary = summarizeExecucaoMetrics(execMetricas);
  const totalArrecadado =
    posicaoMetricas?.totalArrecadado ?? fontesMetricas?.totalArrecadado ?? 0;
  const despesasPagas = posicaoMetricas?.despesasPagas ?? execSummary.totalPago;
  const restosPagosNoAno = posicaoMetricas?.restosPagosNoAno ?? 0;

  const totalSaidasMetricas = despesasPagas + restosPagosNoAno;
  const saldoEstimado =
    posicaoMetricas?.saldoEstimado ?? totalArrecadado - totalSaidasMetricas;

  const posicao = {
    totalArrecadado,
    despesasPagas,
    restosPagosNoAno,
    totalSaidas: totalSaidasMetricas,
    saldoEstimado,
    saldoAposRestos: saldoEstimado - posicaoDetalhada.restosPendentesTotal,
    restosPendentes: posicaoDetalhada.restosPendentes,
    restosPendentesTotal: posicaoDetalhada.restosPendentesTotal,
    restosPendentesAnteriores: posicaoDetalhada.restosPendentesAnteriores,
    totalCredoresAdmAtual: posicaoDetalhada.totalCredoresAdmAtual,
  };

  return {
    portalSlug: tenantSlug,
    context,
    portalConfig,
    posicao,
    posicaoFinanceira,
    execSummary,
    execucaoAnoAnterior,
    gaps,
    fonte: fontesMetricas ? mapFontesMetricToLegacy(fontesMetricas) : undefined,
    folha: folhaData[0] || { percentualFolha: 0 },
    pctChefiasEfetivas,
    lrfLimiteMaximo,
    contratosServicos: {
      totalContratosVigentes: contratosServicosVigentes.length,
      totalContratosComPendencia: contratosServicosVigentes.filter(
        (c) => c.totalPago === 0 && c.totalEmpenhado > 0,
      ).length,
      totalEmpenhado: contratosServicosVigentes.reduce(
        (acc, c) => acc + c.totalEmpenhado,
        0,
      ),
    },
    radarAlertas: radarAlertas ?? [],
    licitacoesEmAndamentoCount: licitacoesEmAndamento.length,
    resumoObras,
    obrasPreview,
    resumoEducacao,
    resumoFarmacia,
    sentinelasFarmacia,
    minimoSaude,
    minimoEducacao,
    situacaoHome,
    semProvedorMunicipal,
    decimoTerceiro,
    totalContratacoes: modalidades.reduce(
      (acc, item) => acc + item.quantidade,
      0,
    ),
    totalProfissionais: regimePessoal.reduce(
      (acc, item) => acc + item.totalProfissionais,
      0,
    ),
    mesReferenciaPessoal: regimePessoal.reduce(
      (maximo, item) => Math.max(maximo, item.mesReferencia ?? 0),
      0,
    ),
  };
}

const loadVisaoGeralDataCached = createCachedDataLoader(
  fetchRawVisaoGeralData,
  "visao-geral",
);

// Cache próprio: a falha da cobertura é lançada (não é cacheada) e tratada fora do cache da home.
const loadCoberturaPorSecaoCached = createCachedDataLoader(
  getCoberturaPorSecao,
  "cobertura-secao",
);

/** Emendas do ano; sem nenhuma, vê se a cidade tem emendas em outros anos para a home dizer "nenhuma paga neste ano". */
async function carregarEmendasDaHome(portalSlug: string, ano: number) {
  const doAno = await loadEmendasFederaisData(portalSlug, ano);
  if (!doAno.emendas || doAno.emendas.totais.quantidadeEmendas > 0) {
    return { ...doAno, temEmendasEmOutrosAnos: false };
  }
  const todosOsAnos = await loadEmendasFederaisData(portalSlug);
  return {
    ...doAno,
    temEmendasEmOutrosAnos:
      (todosOsAnos.emendas?.totais.quantidadeEmendas ?? 0) > 0,
  };
}

export async function loadVisaoGeralData(
  portalSlug: string,
  searchParams: PortalRouteSearchParams,
) {
  const { selectedYear } = parsePortalRouteContext(searchParams);
  const [dados, cobertura, emendasFederais, lrfPessoal] = await Promise.all([
    loadVisaoGeralDataCached(portalSlug, searchParams),
    // Sem cobertura a home segue sem o bloco de lacunas; o erro vai ao PostHog.
    loadCoberturaPorSecaoCached(requirePortalSlug(portalSlug)).catch(
      (erro: unknown) => {
        getPostHogServer()?.captureException(erro as Error, undefined, {
          route: "visao-geral:cobertura",
        });
        return null;
      },
    ),
    // Emendas federais no fim da home, de qualquer cidade: sem linha no mart ou com falha, a seção some.
    carregarEmendasDaHome(requirePortalSlug(portalSlug), selectedYear).catch(
      () => null,
    ),
    // RGF de pessoal (Siconfi) para o card da LRF, de qualquer cidade; sem RGF ou com falha, o card some.
    getRgfPessoalPorAno({
      years: [selectedYear],
      portalSlug: requirePortalSlug(portalSlug),
    })
      .then((porAno) => porAno.get(selectedYear) ?? null)
      .catch(() => null),
  ]);
  const perfilCidade = cobertura
    ? montarPerfilCidade({ cobertura, situacaoHome: dados.situacaoHome })
    : null;
  return { ...dados, perfilCidade, emendasFederais, lrfPessoal };
}
