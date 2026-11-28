import { describe, expect, it } from "vitest";
import { makeEmendas } from "./emendas/fixtures";
import type { loadVisaoGeralData } from "./loader";
import { buildVisaoGeralViewModel } from "./view-model";

type RawData = Awaited<ReturnType<typeof loadVisaoGeralData>>;

function makeRawVisaoGeral(overrides: Record<string, unknown> = {}): RawData {
  return {
    portalSlug: "porciuncula",
    context: {
      selectedYear: 2024,
      isCurrentYear: false,
      entidadesIds: undefined,
    },
    portalConfig: { displayName: "Porciúncula" },
    posicao: {
      totalArrecadado: 1000000,
      restosPendentesTotal: 250000,
      restosPagosNoAno: 15000,
      restosPendentesAnteriores: 50000,
      totalCredoresAdmAtual: 12,
      restosPendentes: [
        {
          ano: 2023,
          administracao: "Adm. Atual",
          empenhado: 100000,
          liquidado: 80000,
          pago: 50000,
          pendente: 50000,
        },
        {
          ano: 2024,
          administracao: "Adm. Atual",
          empenhado: 300000,
          liquidado: 150000,
          pago: 100000,
          pendente: 200000,
        },
      ],
    },
    execSummary: {
      totalDotacao: 2000000,
      totalEmpenhado: 1500000,
      totalLiquidado: 1200000,
      totalPago: 1000000,
    },
    gaps: [],
    fonte: {
      totalArrecadado: 1000000,
      transferenciasUniaoArrecadado: 500000,
      transferenciasEstadoArrecadado: 300000,
      receitaPropriaArrecadado: 200000,
    },
    folha: {
      percentualFolha: 45.5,
    },
    lrfLimiteMaximo: 54,
    pctChefiasEfetivas: 80,
    contratosServicos: {
      totalContratosVigentes: 5,
      totalContratosComPendencia: 1,
      totalEmpenhado: 500000,
    },
    radarAlertas: [],
    resumoObras: {
      totalObras: 5,
      emExecucao: 2,
      paralisadas: 1,
      concluidas: 2,
      cadastradas: 0,
      canceladas: 0,
      valorTotalInvestimento: 15000000,
      valorEmExecucao: 8000000,
      valorParalisadas: 2000000,
      valorConcluidas: 5000000,
      valorCadastradas: 0,
      percentualMedioExecucaoFisica: 65,
      obrasSemMedicaoCount: 0,
    },
    ...overrides,
  } as unknown as RawData;
}

describe("buildVisaoGeralViewModel - despesasCardData", () => {
  it("monta despesasCardData com totais formatados de restos a pagar e liquidado secundário", () => {
    const raw = makeRawVisaoGeral();
    const vm = buildVisaoGeralViewModel(raw);

    expect(vm.despesasCardData.title).toBe("Restos a pagar");
    expect(vm.despesasCardData.totalRestosPagarFormatted).toBeDefined();
    expect(vm.despesasCardData.totalEmpenhadoFormatted).toBeDefined();
    expect(vm.despesasCardData.totalLiquidadoFormatted).toBeDefined();
    expect(vm.despesasCardData.secondaryTextFormatted).toBeDefined();
    expect(vm.despesasCardData.secondaryTextFormatted).toContain("liquidados");
    expect(vm.despesasCardData.subtext).toContain("12 fornecedores");
  });

  it("calcula percentuais bipartidos (percentageLiquidado e percentageEmpenhado) para antiguidadeBars", () => {
    const raw = makeRawVisaoGeral();
    const vm = buildVisaoGeralViewModel(raw);

    const bars = vm.despesasCardData.antiguidadeBars;
    expect(bars).toHaveLength(2);

    const bar2023 = bars.find((b) => b.year === "2023");
    expect(bar2023).toBeDefined();
    expect(bar2023?.isCurrentYear).toBe(false);
    expect(bar2023?.percentageLiquidado).toBeGreaterThan(0);
    expect(bar2023?.percentageEmpenhado).toBeGreaterThanOrEqual(0);
    expect(
      (bar2023?.percentageLiquidado ?? 0) + (bar2023?.percentageEmpenhado ?? 0),
    ).toBe(bar2023?.percentage);

    const bar2024 = bars.find((b) => b.year === "2024");
    expect(bar2024?.isCurrentYear).toBe(true);
  });

  it("não expõe sanitizedCredores e credoresCols no ViewModel retornado", () => {
    const raw = makeRawVisaoGeral();
    const vm = buildVisaoGeralViewModel(raw) as unknown as Record<
      string,
      unknown
    >;

    expect(vm.sanitizedCredores).toBeUndefined();
    expect(vm.credoresCols).toBeUndefined();
  });
});

describe("buildVisaoGeralViewModel - pessoalCardData", () => {
  it("monta pessoalCardData com limite LRF dinâmico vindo da constante fiscal", () => {
    const raw = makeRawVisaoGeral({ lrfLimiteMaximo: 54 });
    const vm = buildVisaoGeralViewModel(raw);

    expect(vm.pessoalCardData.title).toBe("Pessoal");
    expect(vm.pessoalCardData.lrfLimitPercentValue).toBe(54);
    expect(vm.pessoalCardData.lrfLimitPercentFormatted).toBe("54% LRF");
    expect(vm.pessoalCardData.receitaFolhaPercentValue).toBe(45.5);
  });

  it("utiliza fallback para 54 quando lrfLimiteMaximo for nulo", () => {
    const raw = makeRawVisaoGeral({ lrfLimiteMaximo: null });
    const vm = buildVisaoGeralViewModel(raw);

    expect(vm.pessoalCardData.lrfLimitPercentValue).toBe(54);
    expect(vm.pessoalCardData.lrfLimitPercentFormatted).toBe("54% LRF");
  });

  it("adapta subtexto e legenda de LRF quando há entidade filtrada", () => {
    const raw = makeRawVisaoGeral({
      context: {
        selectedYear: 2026,
        isCurrentYear: false,
        entidadesIds: ["3"],
      },
      folha: {
        percentualFolha: 2.3,
      },
    });
    const vm = buildVisaoGeralViewModel(raw);

    expect(vm.pessoalCardData.subtext).toBe(
      "da receita municipal consumida por esta entidade",
    );
    expect(vm.pessoalCardData.lrfLimitPercentFormatted).toBe("54% LRF (total)");
  });
});

describe("buildVisaoGeralViewModel - licitacoesCardData", () => {
  it("exibe contagem de compras em andamento no plural quando maior que 1 ou zero", () => {
    const rawZero = makeRawVisaoGeral({ licitacoesEmAndamentoCount: 0 });
    const vmZero = buildVisaoGeralViewModel(rawZero);
    const itemZero = vmZero.licitacoesCardData.items.find((i) =>
      i.label.includes("ompras em andamento"),
    );
    expect(itemZero).toBeDefined();
    expect(itemZero?.count).toBe(0);
    expect(itemZero?.label).toBe("Compras em andamento");

    const rawPlural = makeRawVisaoGeral({ licitacoesEmAndamentoCount: 5 });
    const vmPlural = buildVisaoGeralViewModel(rawPlural);
    const itemPlural = vmPlural.licitacoesCardData.items.find((i) =>
      i.label.includes("ompras em andamento"),
    );
    expect(itemPlural).toBeDefined();
    expect(itemPlural?.count).toBe(5);
    expect(itemPlural?.label).toBe("Compras em andamento");
  });

  it("exibe contagem de compras em andamento no singular quando igual a 1", () => {
    const rawSingular = makeRawVisaoGeral({ licitacoesEmAndamentoCount: 1 });
    const vmSingular = buildVisaoGeralViewModel(rawSingular);
    const itemSingular = vmSingular.licitacoesCardData.items.find((i) =>
      i.label.includes("ompra em andamento"),
    );
    expect(itemSingular).toBeDefined();
    expect(itemSingular?.count).toBe(1);
    expect(itemSingular?.label).toBe("Compra em andamento");
  });
});

describe("buildVisaoGeralViewModel - radarCivicoFeedData", () => {
  it("converte alertas de diferentes tipos para cards com narrativa factual e URLs de compartilhamento", () => {
    const raw = makeRawVisaoGeral({
      radarAlertas: [
        {
          anomaliaId: "anomalia-comiss",
          portalSlug: "porciuncula",
          ano: 2024,
          tipoAnomalia: "explosao_comissionados",
          dimensaoReferencia: "comissionados",
          grauSeveridade: "critico",
          desvioPercentual: 65,
          valorObservado: 165,
          valorEsperado: 100,
          mesInicial: 1,
          mesFinal: 12,
          licitacaoNumero: null,
          numeroControlePncp: null,
          metodoDeteccao: "iqr_estoque",
        },
        {
          anomaliaId: "anomalia-caixa",
          portalSlug: "porciuncula",
          ano: 2024,
          tipoAnomalia: "rombo_caixa",
          dimensaoReferencia: "recursos_livres",
          grauSeveridade: "critico",
          desvioPercentual: 80,
          valorObservado: 500000,
          valorEsperado: 2500000,
          mesInicial: 12,
          mesFinal: 12,
          licitacaoNumero: null,
          numeroControlePncp: null,
          metodoDeteccao: "iqr_estoque",
        },
        {
          anomaliaId: "anomalia-saude",
          portalSlug: "porciuncula",
          ano: 2024,
          tipoAnomalia: "pico_despesa_homologa",
          dimensaoReferencia: "saude",
          grauSeveridade: "alto",
          desvioPercentual: 42,
          valorObservado: 15200000,
          valorEsperado: 10700000,
          mesInicial: 1,
          mesFinal: 8,
          licitacaoNumero: null,
          numeroControlePncp: null,
          metodoDeteccao: "iqr_fluxo_homologo",
        },
        {
          anomaliaId: "anomalia-dispensa",
          portalSlug: "porciuncula",
          ano: 2024,
          tipoAnomalia: "concentracao_dispensa",
          dimensaoReferencia: "dispensas",
          grauSeveridade: "moderado",
          desvioPercentual: 23.5,
          valorObservado: 48.5,
          valorEsperado: 25.0,
          mesInicial: 1,
          mesFinal: 8,
          licitacaoNumero: null,
          numeroControlePncp: null,
          metodoDeteccao: "iqr_fluxo_homologo",
        },
      ],
    });

    const vm = buildVisaoGeralViewModel(raw);
    const feed = vm.radarCivicoFeedData;

    expect(feed).toHaveLength(4);

    // Card 1: Comissionados
    const cardComiss = feed[0];
    expect(cardComiss.titulo).toBe("Variação em Cargos Comissionados");
    expect(cardComiss.metodologiaBadge).toBe("Quadro Atual");
    expect(cardComiss.tipoMetodologia).toBe("estoque");
    expect(cardComiss.grauSeveridade).toBe("critico");
    expect(cardComiss.badgeSeveridade?.label).toBe("Atenção Especial");
    expect(cardComiss.badgeSeveridade?.badgeVariant).toBe("danger");
    expect(cardComiss.textoFactual).toContain(
      "165 cargos comissionados ativos",
    );
    expect(cardComiss.textoFactual).toContain("+65% acima da média histórica");
    expect(cardComiss.ctaUrl).toBe(
      "/porciuncula/pessoal?ano=2024#comissionados",
    );
    expect(cardComiss.whatsappShareUrl).toContain(
      "api.whatsapp.com/send?text=",
    );
    expect(decodeURIComponent(cardComiss.whatsappShareUrl)).toContain(
      "Porciúncula",
    );

    // Card 2: Rombo Caixa
    const cardCaixa = feed[1];
    expect(cardCaixa.titulo).toBe("Disponibilidade em Recursos Livres");
    expect(cardCaixa.metodologiaBadge).toBe("Quadro Atual");
    expect(cardCaixa.badgeSeveridade?.label).toBe("Atenção Especial");
    expect(cardCaixa.textoFactual).toContain(
      "recursos livres encerrou o período em",
    );
    expect(cardCaixa.ctaUrl).toBe("/porciuncula/receitas?ano=2024#saldo-caixa");

    // Card 3: Despesa Homóloga em Saúde (Investimento Social)
    const cardSaude = feed[2];
    expect(cardSaude.titulo).toBe("Aporte Expressivo em Saúde");
    expect(cardSaude.metodologiaBadge).toBe("Histórico Jan a Ago");
    expect(cardSaude.badgeSeveridade?.label).toBe("Aporte Relevante");
    expect(cardSaude.badgeSeveridade?.badgeVariant).toBe("accent");
    expect(cardSaude.tipoMetodologia).toBe("homologa");
    expect(cardSaude.textoFactual).toContain(
      "área de Saúde totalizaram R$ 15,2 mi",
    );
    expect(cardSaude.valorObservadoFormatted).toBe("R$ 15,2 mi");
    expect(cardSaude.valorEsperadoFormatted).toBe("R$ 10,7 mi");
    expect(cardSaude.ctaLabel).toBe("Conferir Aplicação em Saúde");
    expect(cardSaude.ctaUrl).toBe("/porciuncula/despesas?ano=2024");

    // Card 4: Compras sem Licitação (Dispensas)
    const cardDispensa = feed[3];
    expect(cardDispensa.titulo).toBe("Compras sem Licitação");
    expect(cardDispensa.metodologiaBadge).toBe("Histórico Jan a Ago");
    expect(cardDispensa.badgeSeveridade?.label).toBe("Acompanhamento");
    expect(cardDispensa.badgeSeveridade?.badgeVariant).toBe("default");
    expect(cardDispensa.tipoMetodologia).toBe("homologa");
    expect(cardDispensa.textoFactual).toContain(
      "48.5% dos processos de contratação foram realizados por dispensa",
    );
    expect(cardDispensa.valorObservadoFormatted).toBe("48.5%");
    expect(cardDispensa.ctaLabel).toBe("Ver as dispensas do ano");
    expect(cardDispensa.ctaUrl).toBe(
      "/porciuncula/licitacoes?ano=2024&modalidade=dispensa",
    );
  });

  it("mapeia dimensao_referencia com acentuação correta usando o dicionário (ex: habitacao -> Habitação)", () => {
    const raw = makeRawVisaoGeral({
      radarAlertas: [
        {
          anomaliaId: "anomalia-habitacao",
          portalSlug: "porciuncula",
          ano: 2024,
          tipoAnomalia: "pico_despesa_homologa",
          dimensaoReferencia: "habitacao",
          grauSeveridade: "critico",
          desvioPercentual: 376.11,
          valorObservado: 500000,
          valorEsperado: 105000,
          mesInicial: 1,
          mesFinal: 8,
          licitacaoNumero: null,
          numeroControlePncp: null,
          metodoDeteccao: "iqr_fluxo_homologo",
        },
      ],
    });

    const vm = buildVisaoGeralViewModel(raw);
    const card = vm.radarCivicoFeedData[0];
    expect(card.titulo).toBe("Aporte Expressivo em Habitação");
    expect(card.badgeSeveridade?.label).toBe("Aporte Relevante");
    expect(card.textoFactual).toContain(
      "área de Habitação totalizaram R$ 500,0 mil",
    );
    expect(card.valorObservadoFormatted).toBe("R$ 500,0 mil");
    expect(card.valorEsperadoFormatted).toBe("R$ 105,0 mil");
    expect(card.ctaLabel).toBe("Conferir Aplicação em Habitação");
  });

  it("monta card para opacidade de gastos genéricos (.99) quando acima de 30%", () => {
    const raw = makeRawVisaoGeral({
      radarAlertas: [
        {
          anomaliaId: "anomalia-opacidade",
          portalSlug: "porciuncula",
          ano: 2026,
          tipoAnomalia: "opacidade_gastos_genericos",
          dimensaoReferencia: "gastos_genericos",
          grauSeveridade: "alto",
          desvioPercentual: 1.03,
          valorObservado: 30.31,
          valorEsperado: 30.0,
          mesInicial: 1,
          mesFinal: 12,
          licitacaoNumero: null,
          numeroControlePncp: null,
          metodoDeteccao: "limite_prudencial",
        },
      ],
    });

    const vm = buildVisaoGeralViewModel(raw);
    const card = vm.radarCivicoFeedData[0];
    expect(card.titulo).toBe("Elevada Opacidade em Gastos Genéricos");
    expect(card.metodologiaBadge).toBe("Quota de Alerta (30%)");
    expect(card.esperadoLabel).toBe("Limite de Alerta");
    expect(card.tipoMetodologia).toBe("estoque");
    expect(card.valorObservadoFormatted).toBe("30.3%");
    expect(card.valorEsperadoFormatted).toBe("30%");
    expect(card.ctaLabel).toBe("Fiscalizar Gastos Genéricos");
    expect(card.ctaUrl).toBe("/porciuncula/despesas?ano=2026#gastos-genericos");
    expect(card.textoFactual).toContain(
      "superando o limite prudencial de 30% estabelecido para a transparência pública",
    );
  });

  it("monta card para inadimplência no aporte atuarial do RPPS com fundamentação legal", () => {
    const raw = makeRawVisaoGeral({
      radarAlertas: [
        {
          anomaliaId: "anomalia-caprem-atuarial",
          portalSlug: "porciuncula",
          ano: 2024,
          tipoAnomalia: "inadimplencia_aporte_rpps",
          dimensaoReferencia: "aporte_atuarial",
          grauSeveridade: "critico",
          desvioPercentual: 35.0,
          valorObservado: 650000,
          valorEsperado: 1000000,
          mesInicial: 1,
          mesFinal: 12,
          licitacaoNumero: null,
          numeroControlePncp: null,
          metodoDeteccao: "limite_normativo_adimplencia",
        },
      ],
    });

    const vm = buildVisaoGeralViewModel(raw);
    const card = vm.radarCivicoFeedData[0];
    expect(card.titulo).toBe("Inadimplência no Aporte Atuarial (RPPS)");
    expect(card.metodologiaBadge).toBe("Meta Atuarial");
    expect(card.esperadoLabel).toBe("Aporte Exigido");
    expect(card.tipoMetodologia).toBe("estoque");
    expect(card.valorObservadoFormatted).toBe("R$ 650,0 mil");
    expect(card.valorEsperadoFormatted).toBe("R$ 1,0 mi");
    expect(card.desvioPercentualFormatted).toBe("-35%");
    expect(card.ctaLabel).toBe("Auditar Aporte Atuarial");
    expect(card.ctaUrl).toBe("/porciuncula/previdencia?ano=2024#atuarial");
    expect(card.fundamentacaoLegal).toEqual({
      label: "Lei nº 9.717/1998",
      url: "https://www.planalto.gov.br/ccivil_03/leis/l9717.htm#art1",
    });
    expect(card.textoFactual).toContain(
      "déficit de recolhimento de 35% no plano de amortização previdenciária",
    );
  });

  it("monta card para retenção patronal do RPPS com fundamentação legal e valor esperado zero", () => {
    const raw = makeRawVisaoGeral({
      radarAlertas: [
        {
          anomaliaId: "anomalia-caprem-patronal",
          portalSlug: "porciuncula",
          ano: 2024,
          tipoAnomalia: "retencao_patronal_rpps",
          dimensaoReferencia: "contribuicao_patronal",
          grauSeveridade: "critico",
          desvioPercentual: 100.0,
          valorObservado: 50000,
          valorEsperado: 0,
          mesInicial: 1,
          mesFinal: 12,
          licitacaoNumero: null,
          numeroControlePncp: null,
          metodoDeteccao: "fluxo_patronal_em_aberto",
        },
      ],
    });

    const vm = buildVisaoGeralViewModel(raw);
    const card = vm.radarCivicoFeedData[0];
    expect(card.titulo).toBe("Retenção de Contribuição Patronal (RPPS)");
    expect(card.metodologiaBadge).toBe("Fluxo em Aberto");
    expect(card.esperadoLabel).toBe("Passivo Tolerado");
    expect(card.tipoMetodologia).toBe("estoque");
    expect(card.valorObservadoFormatted).toBe("R$ 50,0 mil");
    expect(card.valorEsperadoFormatted).toBe("R$ 0");
    expect(card.desvioPercentualFormatted).toBe("+100%");
    expect(card.ctaLabel).toBe("Verificar Repasse Patronal");
    expect(card.ctaUrl).toBe("/porciuncula/previdencia?ano=2024#patronal");
    expect(card.fundamentacaoLegal).toEqual({
      label: "Art. 40 da CF/88",
      url: "https://www.planalto.gov.br/ccivil_03/constituicao/constituicao.htm#art40",
    });
    expect(card.textoFactual).toContain(
      "não repassadas tempestivamente ao RPPS",
    );
  });

  it("monta card para desconto nulo em pregão com fundamentação no Art. 5º da Lei 14.133/2021", () => {
    const raw = makeRawVisaoGeral({
      radarAlertas: [
        {
          anomaliaId: "anomalia-desconto-nulo",
          portalSlug: "porciuncula",
          ano: 2026,
          tipoAnomalia: "desconto_nulo_pregao",
          dimensaoReferencia: "licitacao_000517",
          grauSeveridade: "critico",
          desvioPercentual: 10.0,
          valorObservado: 0.0,
          valorEsperado: 10.0,
          mesInicial: 1,
          mesFinal: 12,
          licitacaoNumero: "000517",
          numeroControlePncp: "11111111000111-1-000517/2026",
          metodoDeteccao: "limite_competitividade_pregao",
        },
      ],
    });

    const vm = buildVisaoGeralViewModel(raw);
    const card = vm.radarCivicoFeedData[0];
    expect(card.titulo).toBe("Desconto Nulo em Pregão");
    expect(card.metodologiaBadge).toBe("Competitividade PNCP");
    expect(card.esperadoLabel).toBe("Margem Esperada");
    expect(card.tipoMetodologia).toBe("estoque");
    expect(card.valorObservadoFormatted).toBe("0%");
    expect(card.valorEsperadoFormatted).toBe("10%");
    expect(card.desvioPercentualFormatted).toBe("-10%");
    expect(card.ctaLabel).toBe("Ver esta compra");
    expect(card.ctaUrl).toBe(
      "/porciuncula/licitacoes?ano=2026&compra=11111111000111-1-000517%2F2026",
    );
    expect(card.fundamentacaoLegal).toEqual({
      label: "Art. 5º da Lei nº 14.133/2021",
      url: "https://www.planalto.gov.br/ccivil_03/_ato2019-2022/2021/lei/l14133.htm#art5",
    });
    expect(card.textoFactual).toContain(
      "indicando ausência de competitividade efetiva em relação à margem prudencial esperada (10%)",
    );
  });

  it("monta card de preço muito abaixo do estimado sem citar artigo de lei", () => {
    const raw = makeRawVisaoGeral({
      radarAlertas: [
        {
          anomaliaId: "anomalia-desagio-extremo",
          portalSlug: "porciuncula",
          ano: 2026,
          tipoAnomalia: "desagio_extremo_inexequibilidade",
          dimensaoReferencia: "licitacao_000290",
          grauSeveridade: "critico",
          desvioPercentual: 22.37,
          valorObservado: 72.37,
          valorEsperado: 50.0,
          mesInicial: 1,
          mesFinal: 12,
          licitacaoNumero: "000290",
          numeroControlePncp: "11111111000111-1-000290/2026",
          metodoDeteccao: "limite_desagio_extremo",
        },
      ],
    });

    const vm = buildVisaoGeralViewModel(raw);
    const card = vm.radarCivicoFeedData[0];
    expect(card.titulo).toBe("Preço muito abaixo do estimado");
    expect(card.metodologiaBadge).toBe("Preço muito abaixo do estimado");
    expect(card.esperadoLabel).toBe("Limite para Atenção");
    expect(card.tipoMetodologia).toBe("estoque");
    expect(card.valorObservadoFormatted).toBe("72.4%");
    expect(card.valorEsperadoFormatted).toBe("50%");
    expect(card.desvioPercentualFormatted).toBe("+22.4%");
    expect(card.ctaLabel).toBe("Ver esta compra");
    expect(card.ctaUrl).toBe(
      "/porciuncula/licitacoes?ano=2026&compra=11111111000111-1-000290%2F2026",
    );
    expect(card.fundamentacaoLegal).toBeUndefined();
    expect(card.textoFactual).toContain("Merece atenção");
    expect(card.textoFactual).not.toMatch(/inexequ/i);
  });

  it("monta card para inconsistência em vínculos de pessoal com fundamentação no Art. 37 da CF/88", () => {
    const raw = makeRawVisaoGeral({
      radarAlertas: [
        {
          anomaliaId: "anomalia-inconsistencia-vinculo",
          portalSlug: "porciuncula",
          ano: 2026,
          tipoAnomalia: "inconsistencia_vinculo_pessoal",
          dimensaoReferencia: "quadro_pessoal",
          grauSeveridade: "critico",
          desvioPercentual: 100.0,
          valorObservado: 187,
          valorEsperado: 0,
          mesInicial: 1,
          mesFinal: 12,
          licitacaoNumero: null,
          numeroControlePncp: null,
          metodoDeteccao: "harmonizacao_vinculo_art37",
        },
      ],
    });

    const vm = buildVisaoGeralViewModel(raw);
    const card = vm.radarCivicoFeedData[0];
    expect(card.titulo).toBe("Inconsistência em Vínculos de Pessoal");
    expect(card.metodologiaBadge).toBe("Harmonização Cadastral");
    expect(card.esperadoLabel).toBe("Padrão Constitucional");
    expect(card.tipoMetodologia).toBe("estoque");
    expect(card.valorObservadoFormatted).toBe("187 vínculos");
    expect(card.valorEsperadoFormatted).toBe("0 vínculos");
    expect(card.desvioPercentualFormatted).toBe("+100%");
    expect(card.ctaLabel).toBe("Auditar Vínculos Cadastrais");
    expect(card.ctaUrl).toBe("/porciuncula/pessoal?ano=2026#regime");
    expect(card.fundamentacaoLegal).toEqual({
      label: "Art. 37 da CF/88",
      url: "https://www.planalto.gov.br/ccivil_03/constituicao/constituicao.htm#art37",
    });
    expect(card.textoFactual).toContain(
      "foram identificados 187 profissionais cadastrados com categorias funcionais atípicas no portal de origem, exigindo harmonização com base no Art. 37 da Constituição Federal.",
    );
  });

  it("monta card para dependência de transferências externas com fundamentação no Art. 11 da LRF", () => {
    const raw = makeRawVisaoGeral({
      radarAlertas: [
        {
          anomaliaId: "anomalia-dependencia",
          portalSlug: "porciuncula",
          ano: 2024,
          tipoAnomalia: "dependencia_transferencias",
          dimensaoReferencia: "receita_propria",
          grauSeveridade: "critico",
          desvioPercentual: 5.0,
          valorObservado: 5.0,
          valorEsperado: 10.0,
          mesInicial: 1,
          mesFinal: 12,
          licitacaoNumero: null,
          numeroControlePncp: null,
          metodoDeteccao: "art11_lrf_arrecadacao_propria",
        },
      ],
    });

    const vm = buildVisaoGeralViewModel(raw);
    const card = vm.radarCivicoFeedData[0];
    expect(card.titulo).toBe("Dependência de Transferências Externas");
    expect(card.metodologiaBadge).toBe("Art. 11 da LRF");
    expect(card.esperadoLabel).toBe("Parâmetro LRF");
    expect(card.tipoMetodologia).toBe("estoque");
    expect(card.valorObservadoFormatted).toBe("5%");
    expect(card.valorEsperadoFormatted).toBe("10%");
    expect(card.desvioPercentualFormatted).toBe("-5%");
    expect(card.ctaLabel).toBe("Analisar Fontes de Receita");
    expect(card.ctaUrl).toBe("/porciuncula/receitas?ano=2024");
    expect(card.fundamentacaoLegal).toEqual({
      label: "Art. 11 da LRF",
      url: "https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp101.htm#art11",
    });
    expect(card.textoFactual).toContain(
      "a receita própria representou apenas 5% da arrecadação, patamar inferior ao parâmetro referencial de 10% preconizado pelo Art. 11 da LRF.",
    );
  });

  it("monta card para desidratação do patrimônio do RPPS com fundamentação na Resolução CMN 4.963/2021 e Lei 9.717/1998", () => {
    const raw = makeRawVisaoGeral({
      radarAlertas: [
        {
          anomaliaId: "anomalia-desidratacao",
          portalSlug: "porciuncula",
          ano: 2025,
          tipoAnomalia: "desidratacao_patrimonio_rpps",
          dimensaoReferencia: "patrimonio_previdenciario",
          grauSeveridade: "critico",
          desvioPercentual: 20.78,
          valorObservado: 35980000,
          valorEsperado: 45420000,
          mesInicial: 1,
          mesFinal: 12,
          licitacaoNumero: null,
          numeroControlePncp: null,
          metodoDeteccao: "variacao_trienal_patrimonio",
        },
      ],
    });

    const vm = buildVisaoGeralViewModel(raw);
    const card = vm.radarCivicoFeedData[0];
    expect(card.titulo).toBe("Desidratação do Patrimônio (RPPS)");
    expect(card.metodologiaBadge).toBe("Variação Trienal");
    expect(card.esperadoLabel).toBe("Saldo Inicial (Triênio)");
    expect(card.tipoMetodologia).toBe("estoque");
    expect(card.grauSeveridade).toBe("critico");
    expect(card.valorObservadoFormatted).toBe("R$ 36,0 mi");
    expect(card.valorEsperadoFormatted).toBe("R$ 45,4 mi");
    expect(card.desvioPercentualFormatted).toBe("-20.8%");
    expect(card.ctaLabel).toBe("Auditar Patrimônio Previdenciário");
    expect(card.ctaUrl).toBe("/porciuncula/previdencia?ano=2025#patrimonio");
    expect(card.fundamentacaoLegal).toEqual([
      {
        label: "Resolução CMN nº 4.963/2021",
        url: "https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20CMN&numero=4963",
      },
      {
        label: "Lei nº 9.717/1998",
        url: "https://www.planalto.gov.br/ccivil_03/leis/l9717.htm",
      },
    ]);
    expect(card.textoFactual).toContain(
      "retração de 20.8% e consumo de R$ 9,4 mi ao longo do triênio",
    );
  });

  it("monta card para extrapolação do limite de despesa com pessoal da LRF com fundamentação legal", () => {
    const raw = makeRawVisaoGeral({
      radarAlertas: [
        {
          anomaliaId: "anomalia-pessoal-lrf-2024",
          portalSlug: "natividade",
          ano: 2024,
          tipoAnomalia: "despesa_pessoal_limite_lrf",
          dimensaoReferencia: "limite_maximo_executivo",
          grauSeveridade: "critico",
          desvioPercentual: 2.58,
          valorObservado: 56.58,
          valorEsperado: 54.0,
          mesInicial: 1,
          mesFinal: 12,
          licitacaoNumero: null,
          numeroControlePncp: null,
          metodoDeteccao: "art20_lrf_limite_maximo",
        },
      ],
    });

    const vm = buildVisaoGeralViewModel(raw);
    const card = vm.radarCivicoFeedData[0];
    expect(card.titulo).toBe("Extrapolação do Limite de Pessoal (LRF)");
    expect(card.metodologiaBadge).toBe("Teto LRF (54%)");
    expect(card.esperadoLabel).toBe("Teto Máximo Legal");
    expect(card.tipoMetodologia).toBe("estoque");
    expect(card.grauSeveridade).toBe("critico");
    expect(card.valorObservadoFormatted).toBe("56.6%");
    expect(card.valorEsperadoFormatted).toBe("54%");
    expect(card.desvioPercentualFormatted).toBe("+2.6 p.p.");
    expect(card.ctaLabel).toBe("Examinar Folha e Limite da LRF");
    expect(card.ctaUrl).toBe("/natividade/pessoal?ano=2024");
    expect(card.fundamentacaoLegal).toEqual({
      label: "Art. 20, III, b da LRF",
      url: "https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp101.htm#art20",
    });
    expect(card.textoFactual).toContain(
      "o gasto com pessoal ficou em 56.6% da receita corrente líquida (o que a prefeitura pode usar nas suas despesas), 2.6 pontos percentuais acima do limite de 54% da Lei de Responsabilidade Fiscal (LRF)",
    );
  });

  it("retorna array vazio quando não houver alertas", () => {
    const raw = makeRawVisaoGeral({ radarAlertas: [] });
    const vm = buildVisaoGeralViewModel(raw);
    expect(vm.radarCivicoFeedData).toEqual([]);
  });
});

describe("buildVisaoGeralViewModel - resumoObras", () => {
  it("propaga resumoObras e gera deep link obrasDetailUrl com filtros de navegação", () => {
    const raw = makeRawVisaoGeral();
    const vm = buildVisaoGeralViewModel(raw);

    expect(vm.resumoObras).toEqual(raw.resumoObras);
    expect(vm.obrasDetailUrl).toBe("/porciuncula/obras?ano=2024");
  });

  it("propaga resumoObras nulo ou zerado quando informado", () => {
    const raw = makeRawVisaoGeral({
      resumoObras: {
        totalObras: 0,
        emExecucao: 0,
        paralisadas: 0,
        concluidas: 0,
        cadastradas: 0,
        canceladas: 0,
        valorTotalInvestimento: 0,
        valorEmExecucao: 0,
        valorParalisadas: 0,
        valorConcluidas: 0,
        valorCadastradas: 0,
        percentualMedioExecucaoFisica: null,
        obrasSemMedicaoCount: 0,
      },
    });
    const vm = buildVisaoGeralViewModel(raw);

    expect(vm.resumoObras?.totalObras).toBe(0);
    expect(vm.obrasDetailUrl).toBe("/porciuncula/obras?ano=2024");
  });

  it("não propaga parâmetro entidades em obrasDetailUrl mesmo quando context possuir entidades selecionadas", () => {
    const raw = makeRawVisaoGeral({
      context: {
        selectedYear: 2024,
        isCurrentYear: false,
        entidadesIds: ["1", "2"],
      },
    });
    const vm = buildVisaoGeralViewModel(raw);

    expect(vm.obrasDetailUrl).toBe("/porciuncula/obras?ano=2024");
    expect(vm.obrasDetailUrl).not.toContain("entidades");
  });
});

describe("buildVisaoGeralViewModel - centro do mapa de obras", () => {
  const obra = (
    idProjeto: string,
    situacao: string,
    [latitude, longitude]: [number, number],
  ) => ({ idProjeto, situacao, latitude, longitude });

  it("centraliza no grupo com mais obras em andamento, não na mediana de todas", () => {
    const vm = buildVisaoGeralViewModel(
      makeRawVisaoGeral({
        obrasPreview: [
          obra("a", "em_execucao", [-21.0, -42.0]),
          obra("b", "em_execucao", [-21.002, -42.002]),
          obra("c", "em_execucao", [-21.004, -42.004]),
          obra("d", "em_execucao", [-21.3, -42.3]),
          obra("e", "concluida", [-21.3, -42.3]),
          obra("f", "concluida", [-21.3, -42.3]),
          obra("g", "cadastrada", [-21.3, -42.3]),
        ],
      }),
    );
    expect(vm.obrasMapCenter?.[0]).toBeCloseTo(-21.002, 3);
    expect(vm.obrasMapCenter?.[1]).toBeCloseTo(-42.002, 3);
  });

  it("sem obra em andamento, usa a mediana de todas as obras", () => {
    const vm = buildVisaoGeralViewModel(
      makeRawVisaoGeral({
        obrasPreview: [
          obra("a", "concluida", [-21.0, -42.0]),
          obra("b", "concluida", [-21.1, -42.1]),
          obra("c", "cadastrada", [-21.2, -42.2]),
        ],
      }),
    );
    expect(vm.obrasMapCenter).toEqual([-21.1, -42.1]);
  });
});

describe("buildVisaoGeralViewModel - educacaoResumo", () => {
  const resumoBase = {
    portalSlug: "porciuncula",
    ano: 2023,
    notaIdeb: 5.9,
    metaIdeb: null,
    atingiuMeta: null,
    crescimentoPontosIdeb: 1.4,
    saebMatematica: null,
    saebLinguaPortuguesa: null,
    indicadorFluxoAprovacao: null,
    despesaLiquidadaEducacao: null,
    totalMatriculasRedeMunicipal: null,
    custoAnualPorAluno: 9000,
    anosIniciais: null,
    anosFinais: null,
  };
  const build = (overrides: Record<string, unknown>) =>
    buildVisaoGeralViewModel(
      makeRawVisaoGeral({
        resumoEducacao: { ...resumoBase, ...overrides },
      }),
    ).educacaoResumo;

  it("monta destaque positivo e deep link para /educacao", () => {
    const vm = buildVisaoGeralViewModel(
      makeRawVisaoGeral({ resumoEducacao: resumoBase }),
    );
    expect(vm.educacaoResumo).toMatchObject({
      ano: 2023,
      notaIdebTexto: "5,9",
      enfaseTom: "destaque",
      enfaseTitulo: "Destaque: evolução de +1,4 ponto no IDEB",
      evolucaoTexto: "+1,4 ponto",
      notaAnteriorTexto: "Ciclo anterior: 4,5",
      notaAnteriorValorTexto: "4,5",
      metaTexto: null,
      rankingTexto: null,
    });
    expect(vm.educacaoResumo).not.toHaveProperty("custoAnualPorAluno");
    expect(vm.educacaoResumo).not.toHaveProperty("mdePercentual");
    expect(vm.educacaoDetailUrl).toBe("/porciuncula/educacao?ano=2024");
  });

  it("destaca meta atingida mesmo com evolução pequena", () => {
    const resumo = build({ crescimentoPontosIdeb: 0.2, atingiuMeta: true });
    expect(resumo?.enfaseTom).toBe("destaque");
    expect(resumo?.enfaseTitulo).toBe("Destaque: meta do IDEB atingida");
    expect(resumo?.metaTexto).toBe("Meta do IDEB atingida");
    expect(resumo?.metaTom).toBe("destaque");
  });

  it("sinaliza atenção para meta não atingida", () => {
    const resumo = build({ crescimentoPontosIdeb: 0.2, atingiuMeta: false });
    expect(resumo?.enfaseTom).toBe("atencao");
    expect(resumo?.metaTexto).toBe("Meta do IDEB não atingida");
    expect(resumo?.metaTom).toBe("atencao");
  });

  it("sinaliza atenção para queda do IDEB", () => {
    const resumo = build({ crescimentoPontosIdeb: -0.3, notaIdeb: 5.1 });
    expect(resumo?.enfaseTom).toBe("atencao");
    expect(resumo?.enfaseTitulo).toBe("Atenção: queda de 0,3 ponto no IDEB");
    expect(resumo?.evolucaoTexto).toBe("-0,3 ponto");
    expect(resumo?.evolucaoTom).toBe("atencao");
    expect(resumo?.notaAnteriorTexto).toBe("Ciclo anterior: 5,4");
  });

  it("é neutro sem evolução relevante nem meta", () => {
    const resumo = build({ crescimentoPontosIdeb: null });
    expect(resumo?.enfaseTom).toBe("neutro");
    expect(resumo?.enfaseTitulo).toBeNull();
    expect(resumo?.evolucaoTexto).toBeNull();
    expect(resumo?.notaAnteriorTexto).toBeNull();
  });

  it("inclui ranking, despesa liquidada do exercício selecionado e não expõe etapas", () => {
    const resumo = build({
      posicaoRanking: 3,
      totalMunicipios: 92,
      despesaLiquidadaEducacao: 12300000,
      anosIniciais: { notaIdeb: 6.1 },
      anosFinais: { notaIdeb: 5.2 },
    });
    expect(resumo?.rankingTexto).toBe("3º de 92 municípios");
    expect(resumo).not.toHaveProperty("etapas");
    expect(resumo?.despesaLiquidadaEducacaoTexto).toBe("R$ 12,3 mi");
    expect(resumo?.despesaLiquidadaEducacaoCompleta).toContain("12.300.000");
    expect(resumo?.exercicioDespesa).toEqual(expect.any(Number));
  });

  it.each([
    [2, "+2 posições", "destaque"],
    [-3, "-3 posições", "atencao"],
    [0, "Estável", "neutro"],
    [null, null, "neutro"],
  ] as const)("variação de posições %s", (variacao, texto, tom) => {
    const resumo = build({
      posicaoRanking: 3,
      totalMunicipios: 92,
      variacaoPosicoes: variacao,
    });
    expect(resumo?.rankingVariacaoTexto).toBe(texto);
    expect(resumo?.rankingVariacaoTom).toBe(tom);
  });

  it("omite variação sem classificação válida", () => {
    const resumo = build({ variacaoPosicoes: 2 });
    expect(resumo?.rankingTexto).toBeNull();
    expect(resumo?.rankingVariacaoTexto).toBeNull();
  });

  it("retorna educacaoResumo nulo sem resumo", () => {
    const vm = buildVisaoGeralViewModel(
      makeRawVisaoGeral({ resumoEducacao: null }),
    );
    expect(vm.educacaoResumo).toBeNull();
  });
});

describe("buildVisaoGeralViewModel - farmacia", () => {
  const resumo = (status: string) => ({
    status,
    dataPosicaoMaisRecente: "2026-01-10",
    diasDesdePosicaoMaisRecente: 20,
  });

  it("apagao: monta requerimento e texto do WhatsApp com o nome do portal", () => {
    const vm = buildVisaoGeralViewModel(
      makeRawVisaoGeral({ resumoFarmacia: resumo("apagao") }),
    );
    expect(vm.farmaciaRequerimento).toContain("Porciúncula");
    expect(vm.farmaciaRequerimento).toContain("Art. 6º-A");
    expect(vm.farmaciaTextoWhatsApp).toContain("Porciúncula");
  });

  it.each(["conforme", "indisponivel"])("%s: nao monta textos", (status) => {
    const vm = buildVisaoGeralViewModel(
      makeRawVisaoGeral({ resumoFarmacia: resumo(status) }),
    );
    expect(vm.farmaciaRequerimento).toBeUndefined();
    expect(vm.farmaciaTextoWhatsApp).toBeUndefined();
  });

  it("apagao sem nome de portal: nao monta textos", () => {
    const vm = buildVisaoGeralViewModel(
      makeRawVisaoGeral({
        resumoFarmacia: resumo("apagao"),
        portalConfig: undefined,
      }),
    );
    expect(vm.farmaciaRequerimento).toBeUndefined();
  });

  describe("farmaciaExemplos", () => {
    const sentinela = (
      codigo: string,
      ordem: number,
      extra: Record<string, unknown> = {},
    ) => ({
      codigoPrincipioAtivo: codigo,
      nomePrincipioAtivo: codigo.toUpperCase(),
      termoBusca: codigo,
      grupoTerapeutico: "dor_febre",
      ordemExibicao: ordem,
      destaqueCardInicial: true,
      unidadesComRegistro: 1,
      unidadesSomenteCombinacao: 0,
      ...extra,
    });
    const raw = (status: string, sentinelas: unknown[]) =>
      makeRawVisaoGeral({
        resumoFarmacia: resumo(status),
        sentinelasFarmacia: { totalUnidadesAtivas: 2, sentinelas },
      });

    it("conforme: filtra destaque com estoque, ordena e limita a 6", () => {
      const sentinelas = [
        ...[9, 8, 7, 6, 5, 4, 3].map((n) => sentinela(`med${n}`, n)),
        sentinela("fora", 1, { destaqueCardInicial: false }),
        sentinela("semestoque", 2, { unidadesComRegistro: 0 }),
      ];
      const vm = buildVisaoGeralViewModel(raw("conforme", sentinelas));
      expect(vm.farmaciaExemplos.map((e) => e.codigoPrincipioAtivo)).toEqual([
        "med3",
        "med4",
        "med5",
        "med6",
        "med7",
        "med8",
      ]);
      expect(vm.farmaciaExemplos[0].href).toBe(
        `${vm.farmaciaDetailUrl}?q=med3#resultados`,
      );
    });

    it.each(["apagao", "indisponivel"])("%s: sem exemplos", (status) => {
      const vm = buildVisaoGeralViewModel(
        raw(status, [sentinela("dipirona", 1)]),
      );
      expect(vm.farmaciaExemplos).toEqual([]);
    });
  });
});

describe("buildVisaoGeralViewModel - arrecadado e previsão de receita", () => {
  it("compara o arrecadado com a previsão de receita, não com a dotação de despesa", () => {
    const vm = buildVisaoGeralViewModel(
      makeRawVisaoGeral({
        fonte: { totalArrecadado: 1309, totalPrevisto: 1562 },
        execSummary: { totalDotacao: 2061 },
      }),
    );
    expect(vm.totalArrecadado).toBe(1309);
    expect(vm.previstoTotal).toBe(1562);
    expect(vm.realizationPercent).toBe(84);
  });

  it("sem previsão de receita o percentual fica zerado", () => {
    const vm = buildVisaoGeralViewModel(makeRawVisaoGeral({ fonte: null }));
    expect(vm.previstoTotal).toBe(0);
    expect(vm.realizationPercent).toBe(0);
  });

  it("calcula o pago sobre o orçamento autorizado e a régua do ano anterior", () => {
    const vm = buildVisaoGeralViewModel(
      makeRawVisaoGeral({
        execSummary: { totalPago: 1186, totalDotacao: 2061 },
        execucaoAnoAnterior: { anoAnterior: 2023, percentualPago: 90.6 },
      }),
    );
    expect(vm.execucaoPaga.percentualPago).toBe(58);
    expect(vm.execucaoPaga.percentualPagoAnoAnterior).toBe(91);
  });

  it("sem orçamento autorizado o percentual pago fica zerado e sem régua", () => {
    const vm = buildVisaoGeralViewModel(
      makeRawVisaoGeral({
        execSummary: { totalPago: 0, totalDotacao: 0 },
        execucaoAnoAnterior: { anoAnterior: 2023, percentualPago: null },
      }),
    );
    expect(vm.execucaoPaga.percentualPago).toBe(0);
    expect(vm.execucaoPaga.percentualPagoAnoAnterior).toBeNull();
  });

  it("aponta o detalhe da arrecadação para /receitas", () => {
    const vm = buildVisaoGeralViewModel(makeRawVisaoGeral());
    expect(vm.receitasDetailUrl).toContain("/receitas");
  });
});

describe("buildVisaoGeralViewModel - cores das barras", () => {
  it("não define cor própria por item nas etapas", () => {
    const vm = buildVisaoGeralViewModel(makeRawVisaoGeral());
    expect(vm.pipelineStages.every((etapa) => !("corToken" in etapa))).toBe(
      true,
    );
  });
});

describe("buildVisaoGeralViewModel - contrato de situação da home", () => {
  it("propaga mínimos e situação por área vindos do loader, sem recalcular", () => {
    const raw = makeRawVisaoGeral({
      minimoSaude: {
        limite: 15,
        percentualAplicado: 12,
        resultado: "abaixo",
        comparavel: true,
        mesesCobertos: null,
        baseLegal: "LC 141/2012",
        urlBaseLegal: "https://example.test/lc141",
      },
      minimoEducacao: null,
      situacaoHome: {
        saude: { estado: "abaixo", emAtencao: true, motivo: "abaixo_minimo" },
        obras: {
          estado: "normal",
          emAtencao: true,
          motivo: "obra_paralisada",
        },
        educacao: { estado: "indisponivel", emAtencao: false, motivo: null },
      },
    });

    const vm = buildVisaoGeralViewModel(raw);

    expect(vm.minimoSaude).toBe(raw.minimoSaude);
    expect(vm.minimoEducacao).toBeNull();
    expect(vm.situacaoHome).toBe(raw.situacaoHome);
  });
});

describe("buildVisaoGeralViewModel - detailShortcuts", () => {
  const generico = [
    "Em que a Prefeitura gastou",
    "Compras e contratações",
    "Servidores e folha de pagamento",
  ];

  it("resume cada atalho com número e ano quando há dado", () => {
    const vm = buildVisaoGeralViewModel(
      makeRawVisaoGeral({
        totalContratacoes: 12,
        totalProfissionais: 340,
        mesReferenciaPessoal: 6,
      }),
    );
    const [despesas, licitacoes, pessoal] = vm.detailShortcuts;
    expect(despesas?.title).toContain("pagos em 2024");
    expect(despesas?.title).not.toContain("até agora");
    expect(licitacoes?.title).toBe("12 contratações em 2024");
    expect(pessoal?.title).toBe("340 servidores na folha de Jun/2024");
  });

  it("marca o valor como parcial no ano em andamento", () => {
    const vm = buildVisaoGeralViewModel(
      makeRawVisaoGeral({
        context: {
          selectedYear: 2024,
          isCurrentYear: true,
          entidadesIds: undefined,
        },
        totalContratacoes: 1,
      }),
    );
    expect(vm.detailShortcuts[0]?.title).toContain("até agora");
    expect(vm.detailShortcuts[1]?.title).toBe(
      "1 contratação em 2024 até agora",
    );
  });

  it("sem dado volta à descrição genérica, nunca zero", () => {
    const vm = buildVisaoGeralViewModel(
      makeRawVisaoGeral({
        execSummary: {
          totalDotacao: 0,
          totalEmpenhado: 0,
          totalLiquidado: 0,
          totalPago: 0,
        },
        totalContratacoes: 0,
        totalProfissionais: 0,
        mesReferenciaPessoal: 0,
      }),
    );
    expect(vm.detailShortcuts.map((atalho) => atalho.title)).toEqual(generico);
  });
});

describe("buildVisaoGeralViewModel - cidade sem provedor municipal", () => {
  it("atalhos só para páginas com conteúdo real, sem números nem Receitas, Despesas e Emendas", () => {
    const vm = buildVisaoGeralViewModel(
      makeRawVisaoGeral({ semProvedorMunicipal: true }),
    );
    expect(vm.somenteFederalEstadual).toBe(true);
    expect(vm.detailShortcuts.map((atalho) => atalho.label)).toEqual([
      "Execução Orçamentária",
      "Pessoal",
      "Previdência",
      "Licitações e Contratos",
    ]);
    expect(vm.detailShortcuts.map((atalho) => atalho.url)).toEqual([
      expect.stringContaining("/orcamento"),
      expect.stringContaining("/pessoal"),
      expect.stringContaining("/previdencia"),
      expect.stringContaining("/licitacoes"),
    ]);
    expect(vm.detailShortcuts.some((atalho) => /\d/.test(atalho.title))).toBe(
      false,
    );
  });

  it("portal municipal entregando: atalhos como hoje", () => {
    const vm = buildVisaoGeralViewModel(
      makeRawVisaoGeral({ semProvedorMunicipal: false }),
    );
    expect(vm.somenteFederalEstadual).toBe(false);
    expect(vm.detailShortcuts).toHaveLength(3);
  });
});

describe("buildVisaoGeralViewModel - emendas federais", () => {
  const dadosComEmendas = (
    emendas: ReturnType<typeof makeEmendas> | null,
    temEmendasEmOutrosAnos = false,
  ) =>
    makeRawVisaoGeral({
      emendasFederais: {
        portalSlug: "cidade",
        selectedYear: 2026,
        emendas,
        favorecidos: null,
        temEmendasEmOutrosAnos,
      },
    });

  it("sem consulta ou com falha: o card não existe", () => {
    expect(
      buildVisaoGeralViewModel(makeRawVisaoGeral()).emendasResumo,
    ).toBeNull();
    expect(
      buildVisaoGeralViewModel(dadosComEmendas(null)).emendasResumo,
    ).toBeNull();
  });

  it("com emendas no ano: entrega os totais que o db calculou, sem recalcular", () => {
    const emendas = makeEmendas();
    const vm = buildVisaoGeralViewModel(dadosComEmendas(emendas));
    expect(vm.emendasResumo).toEqual({
      ano: vm.selectedYear,
      recebidoFavorecido: emendas.totais.recebidoFavorecido,
      pagoEmenda: emendas.totais.pagoEmenda,
      quantidadeEmendas: emendas.totais.quantidadeEmendas,
      quantidadeChegou: emendas.totais.quantidadeChegou,
      dataArquivo: emendas.dataArquivo,
    });
    expect(vm.emendasDetailUrl).toContain("/emendas");
  });

  it("ano sem pagamento: some se a cidade nunca teve emendas, fica se tem em outros anos", () => {
    expect(
      buildVisaoGeralViewModel(dadosComEmendas(makeEmendas([]), false))
        .emendasResumo,
    ).toBeNull();
    expect(
      buildVisaoGeralViewModel(dadosComEmendas(makeEmendas([]), true))
        .emendasResumo?.quantidadeEmendas,
    ).toBe(0);
  });
});
