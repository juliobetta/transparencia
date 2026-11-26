import type { GrauSeveridade, RadarCivicoAlertaDTO } from "@transparencia/db";
import {
  type BadgeVariant,
  buildNavUrl,
  fmtCompact,
  fmtCurrency,
  fmtDate,
  fmtNumber,
  fmtPercent,
  getPartialYearPeriod,
} from "@transparencia/ui";
import { env } from "@/env";
import { lrfDividaEntrada } from "@/lib/divida-lrf";
import { buildAlertaUrl } from "@/lib/radar-url";
import type {
  EmendasResumoEntrada,
  LrfPessoalEntrada,
} from "@/lib/situacao-cidade";
import {
  buildRankingTrend,
  isDestaqueEvolucaoIdeb,
} from "./educacao/view-model";
import {
  buildExemplosFarmacia,
  buildRequerimentoFiscalizacao,
  buildTextoWhatsApp,
  ID_SECAO_INDICE,
} from "./farmacia/view-model";
import type { loadVisaoGeralData } from "./loader";

export { buildAlertaUrl } from "@/lib/radar-url";

type VisaoGeralRawData = Awaited<ReturnType<typeof loadVisaoGeralData>>;

type ResumoEducacaoRaw = VisaoGeralRawData["resumoEducacao"];
export type EducacaoResumoTom = "destaque" | "atencao" | "neutro";

function fmtDecimalUmaCasa(value: number): string {
  return value.toLocaleString("pt-BR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
}

function buildEducacaoEnfase(
  crescimentoPontos: number | null,
  atingiuMeta: boolean | null,
): { tom: EducacaoResumoTom; titulo: string | null } {
  const destaqueEvolucao = isDestaqueEvolucaoIdeb(crescimentoPontos);
  const quedaEvolucao = crescimentoPontos !== null && crescimentoPontos < 0;
  const evolucaoTexto =
    crescimentoPontos === null
      ? ""
      : fmtDecimalUmaCasa(Math.abs(crescimentoPontos));
  if (destaqueEvolucao) {
    return {
      tom: "destaque",
      titulo: `Destaque: evolução de +${evolucaoTexto} ponto no IDEB`,
    };
  }
  if (atingiuMeta === true) {
    return { tom: "destaque", titulo: "Destaque: meta do IDEB atingida" };
  }
  if (quedaEvolucao) {
    return {
      tom: "atencao",
      titulo: `Atenção: queda de ${evolucaoTexto} ponto no IDEB`,
    };
  }
  if (atingiuMeta === false) {
    return { tom: "atencao", titulo: "Atenção: meta do IDEB não atingida" };
  }
  return { tom: "neutro", titulo: null };
}

function buildEducacaoResumoCard(resumo: ResumoEducacaoRaw, exercicio: number) {
  if (!resumo) return null;
  const crescimentoPontos = resumo.crescimentoPontosIdeb;
  const enfase = buildEducacaoEnfase(crescimentoPontos, resumo.atingiuMeta);
  const notaAnterior =
    resumo.notaIdeb !== null && crescimentoPontos !== null
      ? Number((resumo.notaIdeb - crescimentoPontos).toFixed(1))
      : null;
  const evolucaoTom: EducacaoResumoTom = (() => {
    if (crescimentoPontos === null || crescimentoPontos === 0) return "neutro";
    return crescimentoPontos > 0 ? "destaque" : "atencao";
  })();
  const sinalEvolucao = (crescimentoPontos ?? 0) > 0 ? "+" : "-";
  const rankingValido =
    resumo.posicaoRanking != null &&
    resumo.totalMunicipios != null &&
    resumo.posicaoRanking > 0 &&
    resumo.totalMunicipios > 0;
  const rankingTrend = rankingValido
    ? buildRankingTrend(resumo.variacaoPosicoes)
    : undefined;
  const rankingVariacaoTom: EducacaoResumoTom = (() => {
    if (!rankingTrend) return "neutro";
    if (rankingTrend.isPositive === true) return "destaque";
    if (rankingTrend.isPositive === false) return "atencao";
    return "neutro";
  })();
  return {
    ano: resumo.ano,
    notaIdebTexto:
      resumo.notaIdeb === null ? "—" : fmtDecimalUmaCasa(resumo.notaIdeb),
    enfaseTom: enfase.tom,
    enfaseTitulo: enfase.titulo,
    evolucaoTexto:
      crescimentoPontos === null
        ? null
        : `${crescimentoPontos === 0 ? "" : sinalEvolucao}${fmtDecimalUmaCasa(Math.abs(crescimentoPontos))} ponto`,
    evolucaoTom,
    notaAnteriorValorTexto:
      notaAnterior === null ? null : fmtDecimalUmaCasa(notaAnterior),
    notaAnteriorTexto:
      notaAnterior === null
        ? null
        : `Ciclo anterior: ${fmtDecimalUmaCasa(notaAnterior)}`,
    metaTexto: (() => {
      if (resumo.atingiuMeta === true) return "Meta do IDEB atingida";
      if (resumo.atingiuMeta === false) return "Meta do IDEB não atingida";
      return null;
    })(),
    metaTom: (() => {
      if (resumo.atingiuMeta === true) return "destaque" as const;
      if (resumo.atingiuMeta === false) return "atencao" as const;
      return "neutro" as const;
    })(),
    rankingTexto: rankingValido
      ? `${resumo.posicaoRanking}º de ${resumo.totalMunicipios} municípios`
      : null,
    rankingFraseEstado: rankingValido
      ? `${resumo.posicaoRanking}º entre ${resumo.totalMunicipios} municípios do estado no Ideb`
      : null,
    rankingVariacaoTexto: rankingTrend?.value ?? null,
    rankingVariacaoTom,
    exercicioDespesa: exercicio,
    despesaLiquidadaEducacaoTexto:
      resumo.despesaLiquidadaEducacao == null
        ? null
        : fmtCompact(resumo.despesaLiquidadaEducacao),
    despesaLiquidadaEducacaoCompleta:
      resumo.despesaLiquidadaEducacao == null
        ? null
        : fmtCurrency(resumo.despesaLiquidadaEducacao),
  };
}

/** Resumos dos atalhos de "Mais detalhes"; sem dado devolve `null` (vale a descrição genérica). */
function buildResumoDespesas(
  totalPago: number,
  year: number,
  isCurrentYear: boolean,
): string | null {
  if (!(totalPago > 0)) return null;
  const valor = fmtCompact(totalPago);
  return isCurrentYear
    ? `${valor} pagos em ${year} até agora`
    : `${valor} pagos em ${year}`;
}

function buildResumoContratacoes(
  total: number,
  year: number,
  isCurrentYear: boolean,
): string | null {
  if (!(total > 0)) return null;
  const quantidade = `${fmtNumber(total)} ${total === 1 ? "contratação" : "contratações"}`;
  return isCurrentYear
    ? `${quantidade} em ${year} até agora`
    : `${quantidade} em ${year}`;
}

function buildResumoPessoal(
  total: number,
  mesReferencia: number,
  year: number,
): string | null {
  if (!(total > 0)) return null;
  const quantidade = `${fmtNumber(total)} ${total === 1 ? "servidor" : "servidores"}`;
  const mes = getMesNome(mesReferencia);
  return mes
    ? `${quantidade} na folha de ${mes}/${year}`
    : `${quantidade} na folha de ${year}`;
}

const RAIO_GRUPO_OBRAS_GRAUS = 0.01;

function buildObrasMiniMap(obrasPreview: VisaoGeralRawData["obrasPreview"]) {
  const obrasComCoordenadas = (obrasPreview ?? []).filter(
    (obra) =>
      obra.latitude != null &&
      obra.longitude != null &&
      Number.isFinite(obra.latitude) &&
      Number.isFinite(obra.longitude) &&
      obra.latitude !== 0 &&
      obra.longitude !== 0,
  );

  const obrasMiniMapMarkers = obrasComCoordenadas.map((obra) => ({
    id: obra.idProjeto,
    situacao: obra.situacao,
    latitude: obra.latitude as number,
    longitude: obra.longitude as number,
  }));

  const mediana = (valores: number[]) =>
    [...valores].sort((a, b) => a - b)[Math.floor(valores.length / 2)];
  const media = (valores: number[]) =>
    valores.reduce((soma, valor) => soma + valor, 0) / valores.length;

  const emAndamento = obrasMiniMapMarkers.filter(
    (obra) => obra.situacao === "em_execucao",
  );
  // A altura do mini-mapa (zoom 13) cobre ~0,023°: um grupo de ±0,01° ao redor de
  // uma obra em andamento cabe inteiro na imagem.
  const vizinhas = (centro: (typeof emAndamento)[number]) =>
    emAndamento.filter(
      (obra) =>
        Math.abs(obra.latitude - centro.latitude) <= RAIO_GRUPO_OBRAS_GRAUS &&
        Math.abs(obra.longitude - centro.longitude) <= RAIO_GRUPO_OBRAS_GRAUS,
    );
  const maiorGrupo = emAndamento
    .map(vizinhas)
    .reduce<typeof emAndamento>(
      (maior, grupo) => (grupo.length > maior.length ? grupo : maior),
      [],
    );

  const obrasMapCenter = ((): [number, number] | undefined => {
    if (maiorGrupo.length > 0) {
      return [
        media(maiorGrupo.map((obra) => obra.latitude)),
        media(maiorGrupo.map((obra) => obra.longitude)),
      ];
    }
    if (obrasMiniMapMarkers.length === 0) return undefined;
    return [
      mediana(obrasMiniMapMarkers.map((obra) => obra.latitude)),
      mediana(obrasMiniMapMarkers.map((obra) => obra.longitude)),
    ];
  })();

  return { obrasMiniMapMarkers, obrasMapCenter };
}

/** RGF de pessoal da home: sem RGF no ano (ou consulta que falhou), o card não existe. */
function buildLrfPessoalDaHome(
  lrf: VisaoGeralRawData["lrfPessoal"],
  ano: number,
): LrfPessoalEntrada | null {
  if (!lrf?.rgf) return null;
  return {
    ano,
    periodo: lrf.rgf.periodo,
    periodicidade: lrf.rgf.periodicidade,
    percentualDespesaPessoal: lrf.rgf.percentualDespesaPessoal,
    despesaPessoal12Meses: lrf.rgf.despesaPessoal12Meses,
    receitaCorrenteLiquidaAjustada: lrf.rgf.receitaCorrenteLiquidaAjustada,
    statusLrf: lrf.rgf.statusLrf,
    limites: lrf.limitesLrf,
    dadoAConferir: lrf.rgf.dadoAConferir,
  };
}

/** Emendas federais da home: sem dado do mart ou com falha da consulta, nada é mostrado. */
function buildEmendasResumoDaHome(
  emendasFederais: VisaoGeralRawData["emendasFederais"],
  ano: number,
): EmendasResumoEntrada | null {
  const emendas = emendasFederais?.emendas;
  if (!emendas) return null;
  const { totais } = emendas;
  // Ano sem pagamento: o card fica com a linha "nenhuma emenda paga", só se a cidade tem emendas em outros anos.
  if (
    totais.quantidadeEmendas === 0 &&
    !emendasFederais.temEmendasEmOutrosAnos
  ) {
    return null;
  }
  return {
    ano,
    recebidoFavorecido: totais.recebidoFavorecido,
    pagoEmenda: totais.pagoEmenda,
    quantidadeEmendas: totais.quantidadeEmendas,
    quantidadeChegou: totais.quantidadeChegou,
    dataArquivo: emendas.dataArquivo,
  };
}

export function buildVisaoGeralViewModel(raw: VisaoGeralRawData) {
  const {
    portalSlug,
    context,
    portalConfig,
    posicao,
    execSummary,
    gaps,
    fonte,
  } = raw;

  const selectedYear = context.selectedYear;
  const isCurrentYear = context.isCurrentYear;
  const portalName = portalConfig?.displayName;

  const routeUrl = (path: string) =>
    buildNavUrl({
      path,
      slug: portalSlug,
      exercice: String(selectedYear),
      entidades: context.entidadesIds,
    });

  const folhaPct = Number((raw.folha.percentualFolha || 0).toFixed(1));

  // Arrecadado e previsto vêm da mesma fonte: previsão de receita, nunca dotação de despesa.
  const totalArrecadado = fonte?.totalArrecadado ?? 0;
  const previstoTotal = fonte?.totalPrevisto ?? 0;
  const realizationPct =
    previstoTotal > 0 ? Math.round((totalArrecadado / previstoTotal) * 100) : 0;

  // Mesma conta do destaque de /orcamento: pago sobre o orçamento autorizado.
  const execucaoPaga = {
    totalPago: execSummary.totalPago,
    totalDotacao: execSummary.totalDotacao,
    percentualPago:
      execSummary.totalDotacao > 0
        ? Math.round((execSummary.totalPago / execSummary.totalDotacao) * 100)
        : 0,
    anoEmAndamento: isCurrentYear,
    anoAnterior: selectedYear - 1,
    percentualPagoAnoAnterior: (() => {
      const percentual = raw.execucaoAnoAnterior?.percentualPago;
      if (percentual === null || percentual === undefined) return null;
      return Math.round(percentual);
    })(),
  };

  const totalDotacao = execSummary.totalDotacao;
  const totalEmpenhado = execSummary.totalEmpenhado;
  const totalLiquidado = execSummary.totalLiquidado;
  const totalPago = execSummary.totalPago;

  const empPctDotacao =
    totalDotacao > 0 ? (totalEmpenhado / totalDotacao) * 100 : 0;
  const liqPctDotacao =
    totalDotacao > 0 ? (totalLiquidado / totalDotacao) * 100 : 0;
  const pagPctDotacao = totalDotacao > 0 ? (totalPago / totalDotacao) * 100 : 0;

  const pipelineStages = [
    {
      name: "Dotação",
      formattedValue: fmtCompact(totalDotacao),
      percentage: 100,
      label: "100% autorizado",
    },
    {
      name: "Empenhado",
      formattedValue: fmtCompact(totalEmpenhado),
      percentage: Number(empPctDotacao.toFixed(1)),
      label: `${fmtPercent(empPctDotacao)} da dotação`,
    },
    {
      name: "Liquidado",
      formattedValue: fmtCompact(totalLiquidado),
      percentage: Number(liqPctDotacao.toFixed(1)),
      label: `${fmtPercent(liqPctDotacao)} da dotação`,
    },
    {
      name: "Pago",
      formattedValue: fmtCompact(totalPago),
      percentage: Number(pagPctDotacao.toFixed(1)),
      label: `${fmtPercent(pagPctDotacao)} da dotação`,
    },
  ];

  const acimaLimiteCount = gaps.filter((g) => g.acimaLimite).length;

  const maxPendente = Math.max(
    ...posicao.restosPendentes.map((r) => r.pendente),
    1,
  );

  const restosAnoAtual = posicao.restosPendentes.find(
    (r) => r.ano === selectedYear,
  );
  const liquidadoPendenteAnoAtual = restosAnoAtual
    ? Math.max(0, (restosAnoAtual.liquidado || 0) - (restosAnoAtual.pago || 0))
    : 0;

  const despesasCardData = {
    title: "Restos a pagar",
    linkText: "Detalhes →",
    linkHref: routeUrl("/despesas"),
    totalRestosPagarFormatted: fmtCompact(posicao.restosPendentesTotal),
    secondaryTextFormatted:
      liquidadoPendenteAnoAtual > 0
        ? `${fmtCompact(liquidadoPendenteAnoAtual)} liquidados`
        : undefined,
    totalEmpenhadoFormatted: fmtCompact(posicao.restosPendentesTotal),
    totalLiquidadoFormatted:
      liquidadoPendenteAnoAtual > 0
        ? fmtCompact(liquidadoPendenteAnoAtual)
        : undefined,
    subtext: `pendentes a ${posicao.totalCredoresAdmAtual || 0} fornecedores`,
    antiguidadeBars: posicao.restosPendentes.map((r) => {
      const totalPct = Math.round((r.pendente / maxPendente) * 100);
      const pendenteTotal = r.pendente || 1;
      const liquidadoPendente = Math.max(0, (r.liquidado || 0) - (r.pago || 0));
      const percentualLiquidado = Math.min(
        totalPct,
        Math.round((liquidadoPendente / pendenteTotal) * totalPct),
      );
      const percentualEmpenhado = Math.max(0, totalPct - percentualLiquidado);
      return {
        year: String(r.ano),
        amountFormatted: fmtCompact(r.pendente),
        percentage: totalPct,
        percentageLiquidado: percentualLiquidado,
        percentageEmpenhado: percentualEmpenhado,
        isCurrentYear: r.ano === selectedYear,
      };
    }),
    footerText:
      posicao.restosPendentesAnteriores > 0
        ? `Passivo anterior: ${fmtCompact(posicao.restosPendentesAnteriores)}`
        : "Sem pendências de anos anteriores",
  };

  const contratosServicos = raw.contratosServicos || {
    totalContratosVigentes: 0,
    totalContratosComPendencia: 0,
    totalEmpenhado: 0,
  };

  const countComprasAndamento = raw.licitacoesEmAndamentoCount ?? 0;

  const licitacoesCardData = {
    title: "Licitações e Contratos",
    linkText: "Detalhes →",
    linkHref: routeUrl("/licitacoes"),
    items: [
      {
        count: countComprasAndamento,
        label:
          countComprasAndamento === 1
            ? "Compra em andamento"
            : "Compras em andamento",
      },
      {
        count: acimaLimiteCount,
        label: "Acima do limite s/ licitação",
        isAlert: acimaLimiteCount > 0,
      },
      {
        count: gaps.length,
        label: "Contratos sem licitação registrados",
      },
      {
        count: contratosServicos.totalContratosVigentes,
        label: "Contratos de serviços vigentes",
      },
      {
        count: contratosServicos.totalContratosComPendencia,
        label: "Contratos sem pagamento registrado",
        isAlert: contratosServicos.totalContratosComPendencia > 0,
      },
    ],
    footerText:
      contratosServicos.totalEmpenhado > 0
        ? `${fmtCompact(contratosServicos.totalEmpenhado)} em contratos de serviços vigentes`
        : undefined,
  };

  const isEntidadeFiltrada = (context.entidadesIds?.length ?? 0) > 0;
  const lrfLimit = raw.lrfLimiteMaximo ?? 54;

  const pessoalCardData = {
    title: "Pessoal",
    linkText: "Detalhes →",
    linkHref: routeUrl("/pessoal"),
    receitaFolhaPercentFormatted: fmtPercent(folhaPct),
    receitaFolhaPercentValue: folhaPct,
    subtext: isEntidadeFiltrada
      ? "da receita municipal consumida por esta entidade"
      : "da receita comprometida com a folha",
    lrfLimitPercentValue: lrfLimit,
    lrfLimitPercentFormatted: isEntidadeFiltrada
      ? `${lrfLimit}% LRF (total)`
      : `${lrfLimit}% LRF`,
    footerText:
      raw.pctChefiasEfetivas !== null
        ? `${raw.pctChefiasEfetivas}% das chefias com servidores efetivos`
        : "Sem dados de ocupação de chefias no período",
  };

  const partialPeriod = getPartialYearPeriod(
    raw.portalConfig?.dataExtracaoDate ?? raw.portalConfig?.dataExtracao,
  );
  const periodText = `VISÃO GERAL · EXERCÍCIO ${selectedYear}${
    isCurrentYear && partialPeriod ? ` (PARCIAL, ${partialPeriod})` : ""
  }`;
  const dataAtualizacao = fmtDate(
    raw.portalConfig?.dataExtracaoDate ?? raw.portalConfig?.dataExtracao,
  );
  const periodLabel =
    dataAtualizacao === "N/D"
      ? `Dados de ${selectedYear}`
      : `Dados de ${selectedYear}, atualizados em ${dataAtualizacao}`;
  // Sem portal municipal, despesas e receitas não têm de onde vir: os atalhos levam só às páginas com conteúdo real.
  const somenteFederalEstadual = raw.semProvedorMunicipal;
  const detailShortcuts = (
    somenteFederalEstadual
      ? [
          {
            label: "Execução Orçamentária",
            title: "Dinheiro em caixa e nos bancos",
            url: routeUrl("/orcamento"),
            summary: null,
          },
          {
            label: "Pessoal",
            title: "Limite de gasto com pessoal",
            url: routeUrl("/pessoal"),
            summary: null,
          },
          {
            label: "Previdência",
            title: "Caixa do instituto de aposentadoria",
            url: routeUrl("/previdencia"),
            summary: null,
          },
          {
            label: "Licitações e Contratos",
            title: "Compras e contratos declarados ao Tribunal de Contas",
            url: routeUrl("/licitacoes"),
            summary: null,
          },
        ]
      : [
          {
            label: "Despesas",
            title: "Em que a Prefeitura gastou",
            url: routeUrl("/despesas"),
            summary: buildResumoDespesas(
              execSummary.totalPago,
              selectedYear,
              isCurrentYear,
            ),
          },
          {
            label: "Licitações e Contratos",
            title: "Compras e contratações",
            url: routeUrl("/licitacoes"),
            summary: buildResumoContratacoes(
              raw.totalContratacoes,
              selectedYear,
              isCurrentYear,
            ),
          },
          {
            label: "Pessoal",
            title: "Servidores e folha de pagamento",
            url: routeUrl("/pessoal"),
            summary: buildResumoPessoal(
              raw.totalProfissionais,
              raw.mesReferenciaPessoal,
              selectedYear,
            ),
          },
        ]
  ).map(({ summary, ...shortcut }) => ({
    ...shortcut,
    title: summary ?? shortcut.title,
  }));
  const arrecadadoTitle = isCurrentYear
    ? "Arrecadado no ano até agora"
    : "Arrecadado no exercício";
  const pagoTitle = isCurrentYear
    ? "Pago no ano até agora"
    : "Pago no exercício";

  const radarCivicoFeedData = buildRadarCivicoCards(
    raw.radarAlertas,
    portalSlug,
    {
      portalName,
      anoContexto: selectedYear,
    },
  );

  const radarCivicoFeed: RadarCivicoFeedViewModel = {
    title: "Radar Cívico Municipal",
    description:
      "Detecção estatística de desvios e variações atípicas em relação aos padrões históricos municipais.",
    cards: radarCivicoFeedData,
    hasAlertas: radarCivicoFeedData.length > 0,
    licitacoesEmAndamentoCount: raw.licitacoesEmAndamentoCount ?? 0,
    emptyState: {
      title: "Conformidade com Parâmetros Históricos",
      message: `Para o exercício de ${selectedYear}, as despesas, contratações diretas e o quadro de pessoal encontram-se dentro dos parâmetros históricos esperados, sem desvios estatísticos atípicos apurados.`,
    },
  };

  const farmaciaDetailUrl = buildNavUrl({
    path: "/farmacia",
    slug: portalSlug,
    exercice: undefined,
    entidades: undefined,
  });

  return {
    portalName,
    openingTitle: portalName || "Municípios Integrados",
    // Ano encerrado não é "hoje": o texto acompanha o ano escolhido.
    openingLead: isCurrentYear
      ? "Como a cidade está hoje e para onde vai o dinheiro público."
      : `Como a cidade ficou em ${selectedYear} e para onde foi o dinheiro público.`,
    situacaoTitle: isCurrentYear
      ? "Como está a cidade hoje"
      : `Como a cidade ficou em ${selectedYear}`,
    periodLabel,
    detailShortcuts,
    periodText,
    arrecadadoTitle,
    selectedYear,
    realizationPercent: realizationPct,
    totalArrecadado,
    previstoTotal,
    pagoTitle,
    execucaoPaga,
    pipelineStages,
    despesasCardData,
    licitacoesCardData,
    pessoalCardData,
    posicaoFinanceira: raw.posicaoFinanceira,
    radarCivicoFeedData,
    radarCivicoFeed,
    licitacoesEmAndamentoCount: raw.licitacoesEmAndamentoCount ?? 0,
    orcamentoDetailUrl: routeUrl("/orcamento"),
    /** Seção do caixa na página de orçamento, com o ano escolhido preservado. */
    caixaDetailUrl: `${routeUrl("/orcamento")}#disponibilidade-caixa`,
    receitasDetailUrl: routeUrl("/receitas"),
    obrasDetailUrl: buildNavUrl({
      path: "/obras",
      slug: portalSlug,
      exercice: String(selectedYear),
      entidades: undefined,
    }),
    resumoObras: raw.resumoObras,
    minimoSaude: raw.minimoSaude,
    minimoEducacao: raw.minimoEducacao,
    situacaoHome: raw.situacaoHome,
    lrfPessoal: buildLrfPessoalDaHome(raw.lrfPessoal, selectedYear),
    lrfDivida: lrfDividaEntrada(raw.lrfDivida),
    orcamentoDividaUrl: `${routeUrl("/orcamento")}#divida`,
    lrfDetailUrl: routeUrl("/pessoal"),
    emendasResumo: buildEmendasResumoDaHome(raw.emendasFederais, selectedYear),
    emendasDetailUrl: routeUrl("/emendas"),
    somenteFederalEstadual,
    decimoTerceiroHome: raw.decimoTerceiro
      ? {
          pago: raw.decimoTerceiro.pago,
          semPagamento: raw.decimoTerceiro.pago <= 0,
          grupos: raw.decimoTerceiro.grupos.map(({ grupo, pago }) => ({
            grupo,
            pago,
          })),
          decimoTerceiroDetailUrl: `${routeUrl("/pessoal")}#decimo-terceiro`,
        }
      : null,
    farmaciaStatus: raw.resumoFarmacia?.status ?? "indisponivel",
    farmaciaDataPosicao: raw.resumoFarmacia?.dataPosicaoMaisRecente ?? null,
    isCurrentYear,
    farmaciaRequerimento:
      raw.resumoFarmacia?.status === "apagao" && portalName
        ? buildRequerimentoFiscalizacao({
            portalName,
            dataPosicaoMaisRecente: raw.resumoFarmacia.dataPosicaoMaisRecente,
            diasDesdePosicaoMaisRecente:
              raw.resumoFarmacia.diasDesdePosicaoMaisRecente,
          })
        : undefined,
    farmaciaTextoWhatsApp:
      raw.resumoFarmacia?.status === "apagao" && portalName
        ? buildTextoWhatsApp({
            portalName,
            diasDesdePosicaoMaisRecente:
              raw.resumoFarmacia.diasDesdePosicaoMaisRecente,
          })
        : undefined,
    farmaciaDetailUrl,
    farmaciaIndiceUrl: `${farmaciaDetailUrl}#${ID_SECAO_INDICE}`,
    farmaciaExemplos:
      raw.resumoFarmacia?.status === "conforme"
        ? buildExemplosFarmacia(
            raw.sentinelasFarmacia?.sentinelas ?? [],
            farmaciaDetailUrl,
          )
        : [],
    educacaoDetailUrl: routeUrl("/educacao"),
    saudeDetailUrl: routeUrl("/saude"),
    educacaoResumo: buildEducacaoResumoCard(raw.resumoEducacao, selectedYear),
    ...buildObrasMiniMap(raw.obrasPreview),
    hasEntityFilter: Boolean(
      raw.context.entidadesIds && raw.context.entidadesIds.length > 0,
    ),
  };
}

export interface RadarCivicoCardItem {
  id?: string;
  anomaliaId: string;
  tipoAnomalia: string;
  titulo: string;
  dimensaoReferencia: string;
  grauSeveridade: GrauSeveridade;
  badgeSeveridade?: {
    label: string;
    variant: GrauSeveridade;
    badgeVariant: BadgeVariant;
  };
  metodologiaBadge: string;
  badgeMetodologia?: string;
  tipoMetodologia: "homologa" | "estoque";
  esperadoLabel?: string;
  textoFactual: string;
  resumoFactual?: string;
  desvioPercentual: number;
  desvioPercentualFormatted?: string;
  valorObservado?: number;
  valorEsperado?: number;
  valorObservadoFormatted: string;
  valorEsperadoFormatted: string;
  ctaLabel: string;
  ctaUrl: string;
  whatsappShareUrl: string;
  whatsappShareText?: string;
  fundamentacaoLegal?:
    | {
        label: string;
        url: string;
      }
    | Array<{
        label: string;
        url: string;
      }>;
}

export interface RadarCivicoFeedViewModel {
  title: string;
  description: string;
  cards: RadarCivicoCardItem[];
  hasAlertas: boolean;
  licitacoesEmAndamentoCount?: number;
  emptyState: {
    title: string;
    message: string;
  };
}

export {
  DIMENSAO_NOMES,
  FUNCOES_INVESTIMENTO_SOCIAL,
  formatarDimensao,
  formatDesvioPercentual,
  formatFactualNarrative,
  formatPercentNumber,
  getMesNome,
  isInvestimentoSocial,
  MESES_ABREV,
} from "@/lib/radar-civico-narrative";

import { urlLegislacao } from "@/lib/constants/legislacao";
import {
  formatarDimensao,
  formatDesvioPercentual,
  formatFactualNarrative,
  formatPercentNumber,
  getMesNome,
  isInvestimentoSocial,
} from "@/lib/radar-civico-narrative";

export function getBadgeSeveridade(
  grau: GrauSeveridade | string,
  alerta?: Pick<RadarCivicoAlertaDTO, "tipoAnomalia" | "dimensaoReferencia">,
): {
  label: string;
  variant: GrauSeveridade;
  badgeVariant: BadgeVariant;
} {
  if (
    alerta?.tipoAnomalia === "pico_despesa_homologa" &&
    isInvestimentoSocial(alerta.dimensaoReferencia)
  ) {
    return {
      label: "Aporte Relevante",
      variant: "alto",
      badgeVariant: "accent",
    };
  }

  if (grau === "critico") {
    return {
      label: "Atenção Especial",
      variant: "critico",
      badgeVariant: "danger",
    };
  }
  if (grau === "alto") {
    return {
      label: "Atenção",
      variant: "alto",
      badgeVariant: "warning",
    };
  }
  return {
    label: "Acompanhamento",
    variant: "moderado",
    badgeVariant: "default",
  };
}

export function formatMoeda(val: number): string {
  return fmtCurrency(val).replace(/\u00a0/g, " ");
}

export function formatCompactBRL(value: number): string {
  return fmtCompact(value);
}

export function getBadgeMetodologia(
  alerta: Pick<RadarCivicoAlertaDTO, "tipoAnomalia" | "mesFinal">,
): string {
  if (
    alerta.tipoAnomalia === "explosao_comissionados" ||
    alerta.tipoAnomalia === "rombo_caixa"
  ) {
    return "Quadro Atual";
  }

  if (alerta.tipoAnomalia === "opacidade_gastos_genericos") {
    return "Quota de Alerta (30%)";
  }

  if (alerta.tipoAnomalia === "inadimplencia_aporte_rpps") {
    return "Meta Atuarial";
  }

  if (alerta.tipoAnomalia === "retencao_patronal_rpps") {
    return "Fluxo em Aberto";
  }

  if (alerta.tipoAnomalia === "desconto_nulo_pregao") {
    return "Competitividade PNCP";
  }

  if (alerta.tipoAnomalia === "desagio_extremo_inexequibilidade") {
    return "Risco de Inexequibilidade";
  }

  if (alerta.tipoAnomalia === "inconsistencia_vinculo_pessoal") {
    return "Harmonização Cadastral";
  }

  if (alerta.tipoAnomalia === "dependencia_transferencias") {
    return "Art. 11 da LRF";
  }

  if (alerta.tipoAnomalia === "desidratacao_patrimonio_rpps") {
    return "Variação Trienal";
  }

  if (alerta.tipoAnomalia === "despesa_pessoal_limite_lrf") {
    return "Teto LRF (54%)";
  }

  const mesFinal = alerta.mesFinal;
  if (
    alerta.tipoAnomalia === "pico_despesa_homologa" ||
    alerta.tipoAnomalia === "concentracao_dispensa"
  ) {
    const mesFinalNome = getMesNome(mesFinal);
    if (mesFinalNome && mesFinal) {
      if (mesFinal === 1) {
        return "Histórico Jan";
      }
      if (mesFinal < 12) {
        return `Histórico Jan a ${mesFinalNome}`;
      }
    }
    return "Média Histórica";
  }

  return "Média Histórica";
}

export function getCardTitulo(
  alerta: Pick<RadarCivicoAlertaDTO, "tipoAnomalia" | "dimensaoReferencia">,
): string {
  if (alerta.tipoAnomalia === "explosao_comissionados") {
    return "Variação em Cargos Comissionados";
  }
  if (alerta.tipoAnomalia === "rombo_caixa") {
    return "Disponibilidade em Recursos Livres";
  }
  if (alerta.tipoAnomalia === "pico_despesa_homologa") {
    const nomeFuncao = formatarDimensao(alerta.dimensaoReferencia);
    if (isInvestimentoSocial(alerta.dimensaoReferencia)) {
      return `Aporte Expressivo em ${nomeFuncao}`;
    }
    return `Aumento de Gastos em ${nomeFuncao}`;
  }
  if (alerta.tipoAnomalia === "concentracao_dispensa") {
    return "Compras sem Licitação";
  }
  if (alerta.tipoAnomalia === "opacidade_gastos_genericos") {
    return "Elevada Opacidade em Gastos Genéricos";
  }
  if (alerta.tipoAnomalia === "inadimplencia_aporte_rpps") {
    return "Inadimplência no Aporte Atuarial (RPPS)";
  }
  if (alerta.tipoAnomalia === "retencao_patronal_rpps") {
    return "Retenção de Contribuição Patronal (RPPS)";
  }
  if (alerta.tipoAnomalia === "desconto_nulo_pregao") {
    return "Desconto Nulo em Pregão";
  }
  if (alerta.tipoAnomalia === "desagio_extremo_inexequibilidade") {
    return "Risco de Inexequibilidade Contratual";
  }
  if (alerta.tipoAnomalia === "inconsistencia_vinculo_pessoal") {
    return "Inconsistência em Vínculos de Pessoal";
  }
  if (alerta.tipoAnomalia === "dependencia_transferencias") {
    return "Dependência de Transferências Externas";
  }
  if (alerta.tipoAnomalia === "desidratacao_patrimonio_rpps") {
    return "Desidratação do Patrimônio (RPPS)";
  }
  if (alerta.tipoAnomalia === "despesa_pessoal_limite_lrf") {
    return "Extrapolação do Limite de Pessoal (LRF)";
  }
  return "Indicador em Destaque";
}

export function getCardCtaLabel(
  alerta: Pick<RadarCivicoAlertaDTO, "tipoAnomalia" | "dimensaoReferencia">,
): string {
  if (alerta.tipoAnomalia === "explosao_comissionados") {
    return "Auditar Cargos Comissionados";
  }
  if (alerta.tipoAnomalia === "rombo_caixa") {
    return "Verificar Saldo em Caixa";
  }
  if (alerta.tipoAnomalia === "pico_despesa_homologa") {
    const nomeFuncao = formatarDimensao(alerta.dimensaoReferencia);
    if (isInvestimentoSocial(alerta.dimensaoReferencia)) {
      return `Conferir Aplicação em ${nomeFuncao}`;
    }
    return `Explorar Despesas de ${nomeFuncao}`;
  }
  if (alerta.tipoAnomalia === "concentracao_dispensa") {
    return "Examinar Licitações e Compras";
  }
  if (alerta.tipoAnomalia === "opacidade_gastos_genericos") {
    return "Fiscalizar Gastos Genéricos";
  }
  if (alerta.tipoAnomalia === "inadimplencia_aporte_rpps") {
    return "Auditar Aporte Atuarial";
  }
  if (alerta.tipoAnomalia === "retencao_patronal_rpps") {
    return "Verificar Repasse Patronal";
  }
  if (alerta.tipoAnomalia === "desconto_nulo_pregao") {
    return "Auditar Itens do Pregão";
  }
  if (alerta.tipoAnomalia === "desagio_extremo_inexequibilidade") {
    return "Verificar Propostas Homologadas";
  }
  if (alerta.tipoAnomalia === "inconsistencia_vinculo_pessoal") {
    return "Auditar Vínculos Cadastrais";
  }
  if (alerta.tipoAnomalia === "dependencia_transferencias") {
    return "Analisar Fontes de Receita";
  }
  if (alerta.tipoAnomalia === "desidratacao_patrimonio_rpps") {
    return "Auditar Patrimônio Previdenciário";
  }
  if (alerta.tipoAnomalia === "despesa_pessoal_limite_lrf") {
    return "Examinar Folha e Limite da LRF";
  }
  return "Ver detalhes";
}

export function getCardCtaUrl(
  alerta: Pick<RadarCivicoAlertaDTO, "tipoAnomalia"> &
    Partial<
      Pick<RadarCivicoAlertaDTO, "portalSlug" | "ano" | "licitacaoNumero">
    >,
  portalSlug: string,
  anoContexto?: number,
): string {
  return buildAlertaUrl({
    portalSlug: alerta.portalSlug || portalSlug,
    tipoAnomalia: alerta.tipoAnomalia,
    ano: alerta.ano || anoContexto,
    licitacaoNumero: alerta.licitacaoNumero,
  });
}

function resolveCanonicalUrl(ctaUrl: string, cleanBase: string): string {
  if (ctaUrl.startsWith("http://") || ctaUrl.startsWith("https://")) {
    return ctaUrl;
  }
  const cleanPath = ctaUrl.startsWith("/") ? ctaUrl : `/${ctaUrl}`;
  return `${cleanBase}${cleanPath}`;
}

export function buildWhatsAppShareUrl(options: {
  textoFactual: string;
  ctaUrl: string;
  portalName?: string;
  baseUrl?: string;
}): { whatsappShareUrl: string; whatsappShareText: string } {
  const { textoFactual, ctaUrl, portalName, baseUrl } = options;

  let base = "https://maistransparencia.com";
  if (baseUrl?.trim()) {
    base = baseUrl.trim();
  } else if (env.NEXT_PUBLIC_APP_URL?.trim()) {
    base = env.NEXT_PUBLIC_APP_URL.trim();
  } else if (env.NEXT_PUBLIC_SITE_DOMAIN?.trim()) {
    const domain = env.NEXT_PUBLIC_SITE_DOMAIN.trim().replace(
      /^https?:\/\//,
      "",
    );
    base = `https://${domain}`;
  }

  const cleanBase = base.replace(/\/+$/, "");
  const canonicalUrl = resolveCanonicalUrl(ctaUrl, cleanBase);

  const portalNomeTexto = portalName ? ` em ${portalName}` : "";
  const whatsappShareText = `🔍 Radar Cívico${portalNomeTexto}: ${textoFactual} Confira os dados oficiais e audite as contas: ${canonicalUrl}`;
  const whatsappShareUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(whatsappShareText)}`;

  return { whatsappShareUrl, whatsappShareText };
}

export interface BuildRadarCivicoCardsOptions {
  portalName?: string;
  anoContexto?: number;
  entidade?: string;
  /** Cidade sem portal municipal: os links das licitações apontam para a lista do PNCP. */
  semProvedorMunicipal?: boolean;
}

export function buildRadarCivicoCards(
  alertas: RadarCivicoAlertaDTO[] | undefined,
  portalSlug: string,
  options: BuildRadarCivicoCardsOptions = {},
): RadarCivicoCardItem[] {
  const {
    portalName,
    anoContexto = new Date().getFullYear(),
    entidade,
    semProvedorMunicipal,
  } = options;
  if (!alertas || alertas.length === 0) {
    return [];
  }

  return alertas.map((alerta) => {
    const titulo = getCardTitulo(alerta);
    const badgeSeveridade = getBadgeSeveridade(alerta.grauSeveridade, alerta);
    const metodologiaBadge = getBadgeMetodologia(alerta);
    const tipoMetodologia: "homologa" | "estoque" = (() => {
      if (
        alerta.tipoAnomalia === "pico_despesa_homologa" ||
        alerta.tipoAnomalia === "concentracao_dispensa"
      ) {
        return "homologa";
      }
      return "estoque";
    })();
    const esperadoLabel = (() => {
      if (alerta.tipoAnomalia === "opacidade_gastos_genericos") {
        return "Limite de Alerta";
      }
      if (alerta.tipoAnomalia === "inadimplencia_aporte_rpps") {
        return "Aporte Exigido";
      }
      if (alerta.tipoAnomalia === "retencao_patronal_rpps") {
        return "Passivo Tolerado";
      }
      if (alerta.tipoAnomalia === "desconto_nulo_pregao") {
        return "Margem Esperada";
      }
      if (alerta.tipoAnomalia === "desagio_extremo_inexequibilidade") {
        return "Limite de Exequibilidade";
      }
      if (alerta.tipoAnomalia === "inconsistencia_vinculo_pessoal") {
        return "Padrão Constitucional";
      }
      if (alerta.tipoAnomalia === "dependencia_transferencias") {
        return "Parâmetro LRF";
      }
      if (alerta.tipoAnomalia === "desidratacao_patrimonio_rpps") {
        return "Saldo Inicial (Triênio)";
      }
      if (alerta.tipoAnomalia === "despesa_pessoal_limite_lrf") {
        return "Teto Máximo Legal";
      }
      return "Média Histórica";
    })();
    const fundamentacaoLegal = (() => {
      if (alerta.tipoAnomalia === "inadimplencia_aporte_rpps") {
        return {
          label: "Lei nº 9.717/1998",
          url: urlLegislacao("lei9717", "art1"),
        };
      }
      if (alerta.tipoAnomalia === "retencao_patronal_rpps") {
        return {
          label: "Art. 40 da CF/88",
          url: urlLegislacao("constituicao", "art40"),
        };
      }
      if (alerta.tipoAnomalia === "desconto_nulo_pregao") {
        return {
          label: "Art. 5º da Lei nº 14.133/2021",
          url: urlLegislacao("lei14133", "art5"),
        };
      }
      if (alerta.tipoAnomalia === "desagio_extremo_inexequibilidade") {
        return {
          label: "Art. 59, III da Lei nº 14.133/2021",
          url: urlLegislacao("lei14133", "art59"),
        };
      }
      if (alerta.tipoAnomalia === "inconsistencia_vinculo_pessoal") {
        return {
          label: "Art. 37 da CF/88",
          url: urlLegislacao("constituicao", "art37"),
        };
      }
      if (alerta.tipoAnomalia === "dependencia_transferencias") {
        return {
          label: "Art. 11 da LRF",
          url: urlLegislacao("lrf", "art11"),
        };
      }
      if (alerta.tipoAnomalia === "desidratacao_patrimonio_rpps") {
        return [
          {
            label: "Resolução CMN nº 4.963/2021",
            url: "https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20CMN&numero=4963",
          },
          {
            label: "Lei nº 9.717/1998",
            url: urlLegislacao("lei9717"),
          },
        ];
      }
      if (alerta.tipoAnomalia === "despesa_pessoal_limite_lrf") {
        return {
          label: "Art. 20, III, b da LRF",
          url: urlLegislacao("lrf", "art20"),
        };
      }
      return undefined;
    })();
    const textoFactual = formatFactualNarrative(alerta, anoContexto);
    const ctaUrl = buildAlertaUrl(
      {
        portalSlug: alerta.portalSlug || portalSlug,
        tipoAnomalia: alerta.tipoAnomalia,
        ano: alerta.ano || anoContexto,
        licitacaoNumero: alerta.licitacaoNumero,
      },
      {
        entidade,
        semProvedorMunicipal,
      },
    );
    const ctaLabel = getCardCtaLabel(alerta);
    const { whatsappShareUrl, whatsappShareText } = buildWhatsAppShareUrl({
      textoFactual,
      ctaUrl,
      portalName,
    });

    const desvioPercentualFormatted = (() => {
      const val = alerta.desvioPercentual ?? 0;
      if (alerta.tipoAnomalia === "despesa_pessoal_limite_lrf") {
        if (val === 0) return "0 p.p.";
        const s = val > 0 ? "+" : "-";
        return `${s}${formatPercentNumber(Math.abs(val))} p.p.`;
      }
      if (val === 0) return "0%";
      if (
        alerta.tipoAnomalia === "rombo_caixa" ||
        alerta.tipoAnomalia === "inadimplencia_aporte_rpps" ||
        alerta.tipoAnomalia === "desconto_nulo_pregao" ||
        alerta.tipoAnomalia === "dependencia_transferencias" ||
        alerta.tipoAnomalia === "desidratacao_patrimonio_rpps"
      ) {
        return `-${formatDesvioPercentual(val)}%`;
      }
      const sinal = val > 0 ? "+" : "-";
      return `${sinal}${formatDesvioPercentual(val)}%`;
    })();

    const valorObservadoFormatted = (() => {
      if (alerta.tipoAnomalia === "explosao_comissionados") {
        return `${fmtNumber(Math.round(alerta.valorObservado))} cargos`;
      }
      if (alerta.tipoAnomalia === "inconsistencia_vinculo_pessoal") {
        return `${fmtNumber(Math.round(alerta.valorObservado))} vínculos`;
      }
      if (
        alerta.tipoAnomalia === "concentracao_dispensa" ||
        alerta.tipoAnomalia === "opacidade_gastos_genericos" ||
        alerta.tipoAnomalia === "desconto_nulo_pregao" ||
        alerta.tipoAnomalia === "desagio_extremo_inexequibilidade" ||
        alerta.tipoAnomalia === "dependencia_transferencias" ||
        alerta.tipoAnomalia === "despesa_pessoal_limite_lrf"
      ) {
        return `${formatPercentNumber(alerta.valorObservado)}%`;
      }
      return fmtCompact(alerta.valorObservado);
    })();

    const valorEsperadoFormatted = (() => {
      if (alerta.tipoAnomalia === "explosao_comissionados") {
        return `${fmtNumber(Math.round(alerta.valorEsperado))} cargos`;
      }
      if (alerta.tipoAnomalia === "inconsistencia_vinculo_pessoal") {
        return "0 vínculos";
      }
      if (
        alerta.tipoAnomalia === "concentracao_dispensa" ||
        alerta.tipoAnomalia === "opacidade_gastos_genericos" ||
        alerta.tipoAnomalia === "desconto_nulo_pregao" ||
        alerta.tipoAnomalia === "desagio_extremo_inexequibilidade" ||
        alerta.tipoAnomalia === "dependencia_transferencias" ||
        alerta.tipoAnomalia === "despesa_pessoal_limite_lrf"
      ) {
        return `${formatPercentNumber(alerta.valorEsperado)}%`;
      }
      if (alerta.tipoAnomalia === "retencao_patronal_rpps") {
        return "R$ 0";
      }
      return fmtCompact(alerta.valorEsperado);
    })();

    return {
      id: alerta.anomaliaId,
      anomaliaId: alerta.anomaliaId,
      tipoAnomalia: alerta.tipoAnomalia,
      titulo,
      dimensaoReferencia: alerta.dimensaoReferencia,
      grauSeveridade: alerta.grauSeveridade,
      badgeSeveridade,
      metodologiaBadge,
      badgeMetodologia: metodologiaBadge,
      tipoMetodologia,
      esperadoLabel,
      textoFactual,
      resumoFactual: textoFactual,
      desvioPercentual: alerta.desvioPercentual,
      desvioPercentualFormatted,
      valorObservado: alerta.valorObservado,
      valorEsperado: alerta.valorEsperado,
      valorObservadoFormatted,
      valorEsperadoFormatted,
      ctaLabel,
      ctaUrl,
      whatsappShareUrl,
      whatsappShareText,
      fundamentacaoLegal,
    };
  });
}
