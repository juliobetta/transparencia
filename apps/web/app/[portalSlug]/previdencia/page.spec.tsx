import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { loadPrevidenciaData } from "./loader";

type RawData = Awaited<ReturnType<typeof loadPrevidenciaData>>;

const { loadPrevidenciaDataMock } = vi.hoisted(() => ({
  loadPrevidenciaDataMock: vi.fn(),
}));

vi.mock("./loader", () => ({
  loadPrevidenciaData: loadPrevidenciaDataMock,
  parsePrevidenciaContext: () => ({
    selectedYear: 2026,
    isCurrentYear: true,
  }),
}));

vi.mock("@transparencia/db", () => ({
  portalSemProvedorMunicipal: (config: { baseHost: string }) =>
    config.baseHost.trim() === "",
  getAnosComCaixaSiconfi: vi.fn().mockResolvedValue([new Date().getFullYear()]),
  getPrevidenciaPatrimonioHistoricoMetrics: vi.fn().mockResolvedValue([
    {
      ano: 2030,
      patrimonioTotal: 40_000_000,
      inconsistenciaDeclaracaoFlag: false,
      variacaoAbs: null,
      variacaoPct: null,
    },
    {
      ano: 2031,
      patrimonioTotal: 50_000_000,
      inconsistenciaDeclaracaoFlag: false,
      variacaoAbs: 10_000_000,
      variacaoPct: 25,
    },
  ]),
  getSiconfiPosicaoFinanceira: vi.fn().mockResolvedValue({
    previdencia: [
      {
        entidadeNome: "Previdência",
        saldoCaixaBancos: 50100000,
        saldoRecursosVinculados: 50100000,
        saldoRecursosLivres: 0,
        mesReferencia: 9,
        saldoDescobertoFlag: false,
        recursosLivresNegativosFlag: false,
      },
    ],
    totalCaixaPrevidencia: 50100000,
    totalRecursosPrevidencia: 50100000,
    mesMaisRecente: 9,
  }),
  getPortalConfig: vi.fn().mockImplementation((slug?: string) => {
    if (slug === "municipio_sem_rpps") {
      return Promise.resolve({
        portalSlug: "municipio_sem_rpps",
        displayName: "Município Sem RPPS",
        baseHost: "https://portal.exemplo",
        previdencia: {
          habilitado: false,
          sigla: "INSS",
          nome: "Regime Geral",
        },
      });
    }
    if (slug === "cidade_sem_provedor") {
      return Promise.resolve({
        portalSlug: "cidade_sem_provedor",
        displayName: "Cidade Sem Provedor",
        baseHost: "",
        previdencia: { habilitado: true, sigla: "", nome: "" },
      });
    }
    if (slug === "natividade") {
      return Promise.resolve({
        portalSlug: "natividade",
        displayName: "Prefeitura de Natividade",
        baseHost: "https://portal.exemplo",
        previdencia: {
          habilitado: true,
          sigla: "NATPREVI",
          nome: "Instituto de Previdência de Natividade",
        },
      });
    }
    return Promise.resolve({
      portalSlug: "porciuncula-rj",
      displayName: "Prefeitura de Porciúncula",
      baseHost: "https://portal.exemplo",
      previdencia: {
        habilitado: true,
        sigla: "CAPREM",
        nome: "Fundo de Previdência",
      },
    });
  }),
}));

const { default: PrevidenciaPage, generateMetadata } = await import("./page");
const { PrevidenciaSemProvedor } = await import("./previdencia-sem-provedor");

function makeRaw(
  overrides: { previdencia?: Record<string, unknown> } & Record<
    string,
    unknown
  > = {},
): RawData {
  const { previdencia: prevOverride, ...rest } = overrides;
  return {
    context: { selectedYear: 2024, isCurrentYear: false },
    portalConfig: {
      portalSlug: "porciuncula-rj",
      displayName: "Prefeitura de Porciúncula",
      baseHost: "https://portal.exemplo",
      previdencia: {
        habilitado: true,
        sigla: "CAPREM",
        nome: "Fundo de Previdência",
      },
    },
    previdencia: {
      entidades: [],
      natureza: [],
      cadprevParcelamentos: [],
      actuarialTrend: [],
      totalEmpenhado: 1000,
      totalLiquidado: 900,
      totalPago: 800,
      taxaExecucao: 0.8,
      totalAporteAtuarial: 500,
      totalDividaResgatada: 100,
      totalCaspPlanoSaude: 0,
      actuarialRisk: {
        totalAporteExigido: 500,
        totalAporteQuitado: 400,
        romboAporteNaoRepassado: 100,
        taxaAdimplenciaAporte: 80,
        totalEmpenhadoPatronal: 300,
        totalPagoPatronal: 250,
        romboPatronalNaoRepassado: 50,
        deficitMedioMensal: 5,
        totalAmortizacaoDivida: 100,
        variacaoAmortizacaoPct: 0,
        servidoresEfetivos: 20,
        servidoresTemporariosComissionados: 2,
        razaoTemporariosEfetivosPct: 10,
      },
      ...prevOverride,
    },
    caprem: {
      entidades: [],
      natureza: [],
      cadprevParcelamentos: [],
      actuarialTrend: [],
      totalEmpenhado: 1000,
      totalLiquidado: 900,
      totalPago: 800,
      taxaExecucao: 0.8,
      totalAporteAtuarial: 500,
      totalDividaResgatada: 100,
      totalCaspPlanoSaude: 0,
      actuarialRisk: {
        totalAporteExigido: 500,
        totalAporteQuitado: 400,
        romboAporteNaoRepassado: 100,
        taxaAdimplenciaAporte: 80,
        totalEmpenhadoPatronal: 300,
        totalPagoPatronal: 250,
        romboPatronalNaoRepassado: 50,
        deficitMedioMensal: 5,
        totalAmortizacaoDivida: 100,
        variacaoAmortizacaoPct: 0,
        servidoresEfetivos: 20,
        servidoresTemporariosComissionados: 2,
        razaoTemporariosEfetivosPct: 10,
      },
      ...prevOverride,
    },
    ...rest,
  } as unknown as RawData;
}

const props = {
  params: Promise.resolve({ portalSlug: "porciuncula-rj" }),
  searchParams: Promise.resolve({}),
};

describe("PrevidenciaPage", () => {
  it("happy-path: renderiza KPIs principais mesmo sem entidades/natureza", async () => {
    loadPrevidenciaDataMock.mockResolvedValue(makeRaw());

    const element = await PrevidenciaPage(props);
    render(element);

    expect(screen.getByText("Reservado (empenhado)")).toBeInTheDocument();
    expect(screen.getByText("Etapas do repasse")).toBeInTheDocument();
  });

  it("renderiza sigla institucional dinâmica da autarquia (ex: NATPREVI)", async () => {
    loadPrevidenciaDataMock.mockResolvedValue(
      makeRaw({
        portalConfig: {
          portalSlug: "natividade",
          displayName: "Prefeitura de Natividade",
          baseHost: "https://portal.exemplo",
          previdencia: {
            habilitado: true,
            sigla: "NATPREVI",
            nome: "Instituto de Previdência de Natividade",
          },
        },
      }),
    );

    const element = await PrevidenciaPage({
      params: Promise.resolve({ portalSlug: "natividade" }),
      searchParams: Promise.resolve({}),
    });
    render(element);

    expect(screen.getByText(/\(NATPREVI\)/)).toBeInTheDocument();
    expect(
      screen.queryByText(/NATPREVI\) · EXERCÍCIO/i),
    ).not.toBeInTheDocument();
  });

  it("esconde a seção de composição contábil quando natureza está vazia", async () => {
    loadPrevidenciaDataMock.mockResolvedValue(
      makeRaw({ previdencia: { natureza: [] } }),
    );

    const element = await PrevidenciaPage(props);
    render(element);

    expect(
      screen.queryByText("Composição Contábil dos Repasses"),
    ).not.toBeInTheDocument();
  });

  it("exibe a seção de composição contábil quando natureza tem dados", async () => {
    loadPrevidenciaDataMock.mockResolvedValue(
      makeRaw({
        previdencia: {
          natureza: [
            {
              elemento: "97",
              descricao: "Aporte",
              destino: "aporte_atuarial_caprem",
              empenhado: 100,
              pago: 90,
            },
          ],
        },
      }),
    );

    const element = await PrevidenciaPage(props);
    render(element);

    expect(
      screen.getByText(
        /^Para onde foi o dinheiro repassado à previdência em \d{4}\?$/,
      ),
    ).toBeInTheDocument();
  });

  it("renderiza a seção de disponibilidade financeira em caixa do RPPS (SICONFI)", async () => {
    loadPrevidenciaDataMock.mockResolvedValue(
      makeRaw({
        posicaoFinanceira: {
          portalSlug: "porciuncula-rj",
          ano: 2024,
          mesMaisRecente: 12,
          dataHomologacao: "2024-12-31",
          totalCaixaGeral: 15000000,
          totalRecursosLivres: 5000000,
          totalRecursosVinculados: 10000000,
          totalCaixaPrevidencia: 8500000,
          totalRecursosPrevidencia: 8500000,
          hasSaldoDescoberto: false,
          hasRecursosLivresNegativos: false,
          entidades: [],
          previdencia: [
            {
              poderOrgao: "10132",
              entidadeNome: "CAPREM",
              cnpj: "33.444.555/0001-66",
              empresaId: "4",
              grupoDestinacao: "previdencia",
              saldoCaixaBancos: 8500000,
              saldoRecursosLivres: 0,
              saldoRecursosVinculados: 8500000,
              saldoCaixaAnoAnterior: 7500000,
              variacaoAnualPercentual: 13.3,
              saldoDescobertoFlag: false,
              recursosLivresNegativosFlag: false,
              mesReferencia: 12,
              dataReferencia: "2024-12-31",
            },
          ],
        },
      }),
    );

    const element = await PrevidenciaPage(props);
    render(element);

    expect(
      screen.getByRole("heading", {
        name: "Quanto o fundo de aposentadoria tinha em caixa e aplicado em 2024?",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/segregado do caixa geral do município/i),
    ).toBeInTheDocument();
    expect(screen.getByText("R$ 8,5 mi")).toBeInTheDocument();
  });

  it("renderiza a seção de evolução do patrimônio histórico da previdência", async () => {
    loadPrevidenciaDataMock.mockResolvedValue(
      makeRaw({
        previdencia: {
          actuarialTrend: [
            {
              ano: 2021,
              patrimonioFinanceiroTotal: 60368778.97,
              inconsistenciaDeclaracaoFlag: false,
              variacaoPatrimonioAbs: null,
              variacaoPatrimonioPct: null,
            },
            {
              ano: 2022,
              patrimonioFinanceiroTotal: 588266.38,
              inconsistenciaDeclaracaoFlag: true,
              variacaoPatrimonioAbs: -59780512.59,
              variacaoPatrimonioPct: -99.03,
            },
            {
              ano: 2023,
              patrimonioFinanceiroTotal: 36971987.89,
              inconsistenciaDeclaracaoFlag: false,
              variacaoPatrimonioAbs: null,
              variacaoPatrimonioPct: null,
            },
            {
              ano: 2026,
              patrimonioFinanceiroTotal: 33383702.66,
              inconsistenciaDeclaracaoFlag: false,
              variacaoPatrimonioAbs: -2594863.09,
              variacaoPatrimonioPct: -7.21,
            },
          ],
        },
      }),
    );

    const element = await PrevidenciaPage(props);
    const { container } = render(element);

    expect(container.querySelector("#patrimonio")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: "Evolução do Patrimônio Financeiro da Previdência (2021–2026)",
      }),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Pico Histórico").length).toBeGreaterThanOrEqual(
      1,
    );
    expect(screen.getByText("R$ 60,4 mi")).toBeInTheDocument();
    expect(screen.getByText("Queima média anual")).toBeInTheDocument();
  });

  it("mantém o título do saldo em caixa com o ano ativo quando falta a remessa", async () => {
    loadPrevidenciaDataMock.mockResolvedValue(
      makeRaw({
        context: { selectedYear: 2030, isCurrentYear: false },
        posicaoFinanceira: { previdencia: [] },
      }),
    );

    render(await PrevidenciaPage(props));

    expect(
      screen.getByRole("heading", {
        name: "Quanto o fundo de aposentadoria tinha em caixa e aplicado em 2030?",
      }),
    ).toBeInTheDocument();
  });

  it("declara o escopo de cada bloco e não perde nenhum", async () => {
    loadPrevidenciaDataMock.mockResolvedValue(
      makeRaw({
        context: { selectedYear: 2030, isCurrentYear: false },
        posicaoFinanceira: { previdencia: [] },
        previdencia: {
          natureza: [
            {
              elemento: "97",
              descricao: "Aporte",
              destino: "aporte_atuarial_caprem",
              empenhado: 100,
              pago: 90,
            },
          ],
          actuarialTrend: [
            {
              ano: 2017,
              patrimonioFinanceiroTotal: 100,
              inconsistenciaDeclaracaoFlag: false,
              variacaoPatrimonioAbs: null,
              variacaoPatrimonioPct: null,
            },
            {
              ano: 2027,
              patrimonioFinanceiroTotal: 90,
              inconsistenciaDeclaracaoFlag: false,
              variacaoPatrimonioAbs: -10,
              variacaoPatrimonioPct: -10,
            },
          ],
        },
      }),
    );

    render(await PrevidenciaPage(props));

    const titulos = screen
      .getAllByRole("heading", { level: 2 })
      .map((titulo) => titulo.textContent);
    expect(titulos).toEqual(
      expect.arrayContaining([
        "Quanto o fundo de aposentadoria tinha em caixa e aplicado em 2030?",
        "Evolução do Patrimônio Financeiro da Previdência (2017–2027)",
        "Quanto a Prefeitura pagou em 2030 de dívidas parceladas com o fundo de aposentadoria?",
        "Para onde foi o dinheiro repassado à previdência em 2030?",
      ]),
    );
  });

  it("renderiza mensagem informativa quando portal sem RPPS (habilitado === false)", async () => {
    loadPrevidenciaDataMock.mockResolvedValue(
      makeRaw({
        portalConfig: {
          portalSlug: "municipio_sem_rpps",
          displayName: "Município Sem RPPS",
          baseHost: "https://portal.exemplo",
          previdencia: {
            habilitado: false,
            sigla: "INSS",
            nome: "Regime Geral",
          },
        },
      }),
    );

    const element = await PrevidenciaPage({
      params: Promise.resolve({ portalSlug: "municipio_sem_rpps" }),
      searchParams: Promise.resolve({}),
    });
    render(element);

    expect(
      screen.getByText(
        "Este município não tem fundo próprio de aposentadoria dos servidores",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/INSS \(Regime Geral de Previdência Social\)/i),
    ).toBeInTheDocument();
  });

  it("renderiza a seção de acordos CADPREV sem os cards de KPI redundantes", async () => {
    loadPrevidenciaDataMock.mockResolvedValue(
      makeRaw({
        previdencia: {
          cadprevParcelamentos: [
            {
              numeroCadprev: "00999/2024",
              descricao: "Termo de Confissão Cadprev Teste",
              elemento: "71",
              empenhado: 50000,
              pago: 45000,
            },
          ],
        },
      }),
    );

    const element = await PrevidenciaPage(props);
    render(element);

    expect(
      screen.getByRole("heading", {
        name: /dívidas parceladas com o fundo de aposentadoria/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Termo de Confissão Cadprev Teste"),
    ).toBeInTheDocument();
  });
});

describe("generateMetadata", () => {
  it("gera metadata dinâmica com a sigla e nome da previdência (ex: CAPREM)", async () => {
    const meta = await generateMetadata({
      params: Promise.resolve({ portalSlug: "porciuncula-rj" }),
      searchParams: Promise.resolve({}),
    });

    expect(meta.title).toBe("CAPREM | Prefeitura de Porciúncula");
    expect(meta.description).toContain("CAPREM");
    expect(meta.description).toContain("Fundo de Previdência");
    expect(meta.keywords).toContain("CAPREM");
    expect(meta.keywords).toContain("RPPS");
  });

  it("gera metadata dinâmica para outra autarquia (ex: NATPREVI)", async () => {
    const meta = await generateMetadata({
      params: Promise.resolve({ portalSlug: "natividade" }),
      searchParams: Promise.resolve({}),
    });

    expect(meta.title).toBe("NATPREVI | Prefeitura de Natividade");
    expect(meta.description).toContain("NATPREVI");
    expect(meta.keywords).toContain("NATPREVI");
  });

  it("gera metadata com fallback quando previdência está desabilitada (habilitado === false)", async () => {
    const meta = await generateMetadata({
      params: Promise.resolve({ portalSlug: "municipio_sem_rpps" }),
      searchParams: Promise.resolve({}),
    });

    expect(meta.title).toBe("Previdência | Município Sem RPPS");
    expect(meta.description).toContain(
      "não possui Regime Próprio de Previdência Social",
    );
    expect(meta.keywords).toContain("RGPS");
    expect(meta.keywords).toContain("INSS");
  });

  it("cidade sem provedor mostra o caixa do RPPS pelo SICONFI sem afirmar ausência de fundo", async () => {
    const ui = await PrevidenciaPage({
      params: Promise.resolve({ portalSlug: "cidade_sem_provedor" }),
      searchParams: Promise.resolve({}),
    });
    expect(ui.type).toBe(PrevidenciaSemProvedor);
    render(await PrevidenciaSemProvedor(ui.props));

    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain(
      "instituto de aposentadoria",
    );
    expect(screen.queryByText(/não tem fundo próprio/i)).toBeNull();
    expect(loadPrevidenciaDataMock).not.toHaveBeenCalled();

    // Evolução do patrimônio (Siconfi) com o intervalo dos anos da série, sem literal de ano.
    expect(
      screen.getByText(
        "Evolução do Patrimônio Financeiro da Previdência (2030–2031)",
      ),
    ).toBeTruthy();
    expect(
      screen.getByText(/contas que a Prefeitura enviou ao Tesouro/),
    ).toBeTruthy();
    // Sem portal municipal não há aporte, adimplência nem dívida: nada disso pode aparecer como fato.
    expect(screen.queryByText(/adimplência/i)).toBeNull();
    expect(screen.queryByText(/Diagnóstico de Sustentabilidade/)).toBeNull();
    expect(screen.queryByText(/100%/)).toBeNull();
  });
});
