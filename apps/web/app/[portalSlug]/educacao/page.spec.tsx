import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { loadEducacaoData } from "./loader";

// Sem banco nos testes de página: nenhuma cidade fica sem provedor municipal e as consultas
// da própria página (emendas estaduais, fontes, anos do Siope) respondem vazio. Sem isso, cada
// teste esperava a conexão com o Postgres e estourava o limite de 5 s quando o banco não respondia.
vi.mock("@transparencia/db", async (importOriginal) => {
  const original = await importOriginal<typeof import("@transparencia/db")>();
  return {
    ...original,
    getPortalConfig: vi.fn().mockResolvedValue(null),
    getEmendasEstaduais: vi
      .fn()
      .mockResolvedValue(original.emendasEstaduaisVazio),
    getFontesEmendas: vi.fn().mockResolvedValue([]),
    getAnosComSiope: vi.fn().mockResolvedValue([]),
  };
});

type RawEducacaoData = Awaited<ReturnType<typeof loadEducacaoData>>;

const { loadEducacaoDataMock } = vi.hoisted(() => ({
  loadEducacaoDataMock: vi.fn(),
}));

vi.mock("./loader", () => ({
  loadEducacaoData: loadEducacaoDataMock,
}));

// Os testes de página não inspecionam o desenho dos gráficos: os contêineres viram vazios para o JSDOM
// não calcular o SVG do Recharts (custo alto sob carga paralela, que estourava o limite de 5 s).
vi.mock("recharts", async () => {
  const original = await vi.importActual<Record<string, unknown>>("recharts");
  const containerVazio = () => null;
  return {
    ...original,
    ResponsiveContainer: containerVazio,
    AreaChart: containerVazio,
    BarChart: containerVazio,
    ComposedChart: containerVazio,
    LineChart: containerVazio,
    PieChart: containerVazio,
  };
});

const { default: EducacaoPage } = await import("./page");

function makeRawEducacaoData(
  overrides: Partial<RawEducacaoData> = {},
): RawEducacaoData {
  return {
    portalSlug: "porciuncula-rj",
    portalConfig: {
      portalSlug: "porciuncula-rj",
      displayName: "Prefeitura Municipal de Porciúncula",
      cidadeClean: "Porciúncula",
      municipioNome: "Porciúncula",
      uf: "RJ",
      dataExtracao: "2026-03-31",
    } as never,
    allMetrics: [
      {
        educacaoMetricaId: "1",
        portalSlug: "porciuncula-rj",
        codIbge: 3304102,
        ano: 2021,
        rede: "municipal",
        etapaEnsino: "anosIniciais",
        notaIdeb: 5.2,
        metaIdeb: 6.4,
        atingiuMeta: false,
        saebMatematica: 210.79,
        saebLinguaPortuguesa: 198.28,
        indicadorFluxoAprovacao: 0.925,
        crescimentoPontosIdeb: null,
        variacaoSaebMatematica: null,
        variacaoSaebPortugues: null,
      },
      {
        educacaoMetricaId: "2",
        portalSlug: "porciuncula-rj",
        ano: 2023,
        codIbge: 3304102,
        rede: "municipal",
        etapaEnsino: "anosIniciais",
        notaIdeb: 4.5,
        metaIdeb: null,
        atingiuMeta: null,
        saebMatematica: 202.1,
        saebLinguaPortuguesa: 194.5,
        indicadorFluxoAprovacao: 0.942,
        crescimentoPontosIdeb: -0.7,
        variacaoSaebMatematica: -8.69,
        variacaoSaebPortugues: -3.78,
      },
      {
        educacaoMetricaId: "3",
        portalSlug: "porciuncula-rj",
        codIbge: 3304102,
        ano: 2025,
        rede: "municipal",
        etapaEnsino: "anosIniciais",
        notaIdeb: 5.9,
        metaIdeb: null,
        atingiuMeta: null,
        saebMatematica: 218.39,
        saebLinguaPortuguesa: 210.91,
        indicadorFluxoAprovacao: 0.985,
        crescimentoPontosIdeb: 1.4,
        variacaoSaebMatematica: 16.29,
        variacaoSaebPortugues: 16.41,
      },
      {
        educacaoMetricaId: "4",
        portalSlug: "porciuncula-rj",
        codIbge: 3304102,
        ano: 2025,
        rede: "municipal",
        etapaEnsino: "anosFinais",
        notaIdeb: 5.3,
        metaIdeb: null,
        atingiuMeta: null,
        saebMatematica: 250.0,
        saebLinguaPortuguesa: 255.0,
        indicadorFluxoAprovacao: 0.96,
        crescimentoPontosIdeb: 0.4,
        variacaoSaebMatematica: 5.0,
        variacaoSaebPortugues: 6.0,
      },
    ],
    resumo: {
      portalSlug: "porciuncula-rj",
      ano: 2025,
      notaIdeb: 5.9,
      crescimentoPontosIdeb: 1.4,
      despesaLiquidadaEducacao: 34291936.64,
      posicaoRanking: 46,
      totalMunicipios: 92,
      variacaoPosicoes: 32,
      mdePercentual: 26.8,
      fundebPercentual: 78.4,
      metaIdeb: null,
      atingiuMeta: null,
      saebMatematica: 218.39,
      saebLinguaPortuguesa: 210.91,
      indicadorFluxoAprovacao: 0.985,
      anosIniciais: null,
      anosFinais: null,
    },
    contratos: [
      {
        contratoId: "ctr_pnae_1",
        portalSlug: "porciuncula-rj",
        ano: 2025,
        empresaId: "1",
        contratoNumero: "0443/25",
        licitacaoNumero: "012/2025",
        modalidade: "pregao_eletronico",
        fornecedorNome: "DISTRIBUIDORA ALIMENTAR LTDA",
        fornecedorCpfCnpj: "12.345.678/0001-90",
        objeto: "Fornecimento de merenda escolar PNAE para escolas municipais",
        categoria: "merenda_pnae",
        valorContrato: 450000,
        valorAditado: 0,
        totalEmpenhado: 450000,
        totalLiquidado: 200000,
        totalPago: 180000,
        saldoAPagar: 270000,
        fontePrincipal: "PNAE - FNDE",
        fontesRecursos: "PNAE - FNDE; Recursos Próprios",
        orgaoNome: "Secretaria Municipal de Educação",
        principalFuncao: "Educação",
        principalPrograma: "Alimentação Escolar",
        principalAcao: "Merenda Escolar",
        dataInicio: "2025-02-01",
        vencimentoAtual: "2025-12-31",
      },
      {
        contratoId: "ctr_pnate_2",
        portalSlug: "porciuncula-rj",
        ano: 2025,
        empresaId: "2",
        contratoNumero: "0550/25",
        licitacaoNumero: "015/2025",
        modalidade: "pregao_eletronico",
        fornecedorNome: "VIACAO ESCOLAR LTDA",
        fornecedorCpfCnpj: "98.765.432/0001-10",
        objeto: "Serviço de transporte escolar rural PNATE",
        categoria: "transporte_pnate",
        valorContrato: 320000,
        valorAditado: 0,
        totalEmpenhado: 320000,
        totalLiquidado: 150000,
        totalPago: 140000,
        saldoAPagar: 180000,
        fontePrincipal: "PNATE",
        fontesRecursos: "Recurso Federal PNATE",
        orgaoNome: "Secretaria Municipal de Educação",
        principalFuncao: "Educação",
        principalPrograma: "Transporte do Estudante",
        principalAcao: "Transporte Escolar",
        dataInicio: "2025-02-15",
        vencimentoAtual: "2025-12-31",
      },
      {
        contratoId: "ctr_locacao_3",
        portalSlug: "porciuncula-rj",
        ano: 2025,
        empresaId: "1",
        contratoNumero: "0034/26",
        licitacaoNumero: "005/2025",
        modalidade: "dispensa",
        fornecedorNome: "IMOBILIARIA CENTRAL LTDA",
        fornecedorCpfCnpj: "11.222.333/0001-44",
        objeto:
          "Locação de imóvel para funcionamento de classe anexa de creche",
        categoria: "locacao_imoveis",
        valorContrato: 24000,
        valorAditado: 0,
        totalEmpenhado: 24000,
        totalLiquidado: 12000,
        totalPago: 12000,
        saldoAPagar: 12000,
        fontePrincipal: "Recursos Próprios",
        fontesRecursos: "Recursos Próprios - Educação",
        orgaoNome: "Secretaria Municipal de Educação",
        principalFuncao: "Educação",
        principalPrograma: "Infraestrutura Escolar",
        principalAcao: "Locação Predial",
        dataInicio: "2025-01-01",
        vencimentoAtual: "2025-12-31",
      },
      {
        contratoId: "ctr_outros_4",
        portalSlug: "porciuncula-rj",
        ano: 2025,
        empresaId: "1",
        contratoNumero: "0453/25",
        licitacaoNumero: "020/2025",
        modalidade: "inexigibilidade",
        fornecedorNome: "ASSESSORIA EDUCACIONAL LTDA",
        fornecedorCpfCnpj: "55.666.777/0001-88",
        objeto: "Assessoria técnica e alimentação do sistema PDDE Interativo",
        categoria: "outros",
        valorContrato: 36000,
        valorAditado: 0,
        totalEmpenhado: 36000,
        totalLiquidado: 36000,
        totalPago: 36000,
        saldoAPagar: 0,
        fontePrincipal: "Recursos Próprios",
        fontesRecursos: "Recursos Próprios",
        orgaoNome: "Secretaria Municipal de Educação",
        principalFuncao: "Educação",
        principalPrograma: "Gestão Educacional",
        principalAcao: "Suporte Técnico",
        dataInicio: "2025-01-01",
        vencimentoAtual: "2025-12-31",
      },
    ],
    context: {
      selectedYear: 2025,
      isCurrentYear: false,
      selectedEtapa: "anosIniciais",
    },
    emendas: {
      totalAutorizado: 0,
      totalEmpenhado: 0,
      totalRecebidoFundo: 0,
      totalReceitaPossivel: 0,
      taxaEmpenho: 0,
      maiorEmenda: 0,
      lista: [],
    },
    mediasEstaduais: {
      anosIniciais: {},
      anosFinais: {},
    },
    mediasNacionais: {
      anosIniciais: {},
      anosFinais: {},
    },
    matriculas: null,
    siope: {
      portalSlug: "porciuncula-rj",
      ano: 2025,
      atual: null,
      minimos: {
        mde: {
          limite: null,
          percentualAplicado: null,
          resultado: "sem_dado",
          baseLegal: null,
          urlBaseLegal: null,
        },
        fundebProfissionais: {
          limite: null,
          percentualAplicado: null,
          resultado: "sem_dado",
          baseLegal: null,
          urlBaseLegal: null,
        },
      },
      serie: [],
    },
    origemRecursos: null,
    execucaoAnual: [
      {
        ano: 2024,
        empenhado: 30_000_000,
        liquidado: 29_000_000,
        pago: 28_000_000,
        pagoSemPessoal: 28_000_000,
      },
      {
        ano: 2025,
        empenhado: 36_000_000,
        liquidado: 34_291_936.64,
        pago: 32_000_000,
        pagoSemPessoal: 32_000_000,
      },
    ],
    topFornecedores: [
      {
        fornecedorNome: "FORNECEDORA GERAL DA EDUCACAO LTDA",
        fornecedorCpfCnpj: "98.765.432/0001-10",
        totalPago: 800_000,
        totalEmpenhado: 900_000,
        percentualPago: 100,
      },
    ],
    rankingAnosIniciais: {
      posicaoRanking: 46,
      totalMunicipios: 92,
      variacaoPosicoes: 43,
      anoCicloAnterior: 2023,
      totalMunicipiosCicloAnterior: 92,
    },
    rankingAnosFinais: null,
    semPortalMunicipal: false,
    fiscalizacaoFederal: null,
    searchParams: {},
    ...overrides,
  };
}

describe("EducacaoPage (Server Component)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renderiza as seções na ordem da pergunta do cidadão", async () => {
    loadEducacaoDataMock.mockResolvedValue(makeRawEducacaoData());

    const PageComponent = await EducacaoPage({
      params: Promise.resolve({ portalSlug: "porciuncula-rj" }),
      searchParams: Promise.resolve({}),
    });

    render(PageComponent);

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      "Educação: quanto a Prefeitura investe e se as crianças aprendem",
    );

    const destaque = screen.getByRole("region", {
      name: /^Mínimos constitucionais da educação em \d{4}$/,
    });
    expect(
      within(destaque).getByText(
        /^A Prefeitura (aplica|aplicou) o mínimo em educação em \d{4}\?$/,
      ),
    ).toBeInTheDocument();
    expect(
      within(destaque).getByText(
        /^Quanto do Fundeb (vai|foi) para o salário dos profissionais da educação em \d{4}\?$/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Investimento anual por aluno"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Como vai o ensino do 1º ao 5º ano?"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Como vai o ensino do 6º ao 9º ano?"),
    ).toBeInTheDocument();
    const etapasDoGasto = within(screen.getByTestId("gasto-educacao"))
      .getAllByRole("term")
      .map((termo) => termo.textContent);
    expect(etapasDoGasto).toEqual([
      "Reservado (empenhado) no ano",
      "Serviço ou produto entregue (liquidado)",
      "Dinheiro que saiu (pago)",
    ]);

    const titulos = screen
      .getAllByRole("heading", { level: 2 })
      .map((titulo) => titulo.textContent);
    expect(titulos).toEqual([
      "Quanto do que a Prefeitura reservou para a educação já foi pago?",
      "Aprendizado dos alunos (2021–2025)",
      "Como mudou ao longo dos anos (2024–2025)",
      "Para fiscalizar",
      "Como o Fundo contratou em 2025",
      "Ver todos os contratos",
      "Quem recebeu o dinheiro da educação em 2025",
    ]);

    expect(screen.queryByTestId("trofeu-civico-card")).not.toBeInTheDocument();
    expect(
      screen.queryByText("Painel de Responsabilidade Fiscal da Educação"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("contrato-row-0443/25")).toBeInTheDocument();
    expect(screen.queryByText("Contratos do Fundo")).not.toBeInTheDocument();
  });

  const renderizarAprendizado = async (
    rankingAnosIniciais?: Partial<
      NonNullable<
        NonNullable<
          Parameters<typeof makeRawEducacaoData>[0]
        >["rankingAnosIniciais"]
      >
    >,
  ) => {
    loadEducacaoDataMock.mockResolvedValue(
      makeRawEducacaoData(
        rankingAnosIniciais
          ? {
              rankingAnosIniciais: {
                posicaoRanking: 46,
                totalMunicipios: 92,
                variacaoPosicoes: 0,
                redesComparadas: 92,
                anoCicloAnterior: 2023,
                totalMunicipiosCicloAnterior: 92,
                ...rankingAnosIniciais,
              },
            }
          : undefined,
      ),
    );
    render(
      await EducacaoPage({
        params: Promise.resolve({ portalSlug: "porciuncula-rj" }),
        searchParams: Promise.resolve({}),
      }),
    );
    return screen.getByRole("region", { name: "Aprendizado dos alunos" });
  };

  it("mostra o gráfico e a classificação numa frase, sem repetir o painel do topo", async () => {
    const secao = await renderizarAprendizado();
    const frase = within(secao).getByTestId("classificacao-ideb");
    expect(frase.textContent).toMatch(
      /^46º lugar entre 92 redes municipais do estado\. Subiu 43 posições desde \d{4}\.$/,
    );
    expect(
      Array.from(frase.querySelectorAll("strong")).map((n) => n.textContent),
    ).toEqual(["46º lugar", "Subiu 43 posições"]);
    expect(within(secao).queryByText("Nota do IDEB")).toBeNull();
    expect(
      within(secao).getByText("Média da rede pública do Brasil"),
    ).toBeInTheDocument();
    expect(within(secao).queryByText(/Meta do MEC/)).toBeNull();
    expect(within(secao).queryByRole("meter")).toBeNull();
  });

  it.each([
    [
      "compara só as redes avaliadas nos dois anos e diz a base",
      {
        variacaoPosicoes: 5,
        redesComparadas: 90,
        totalMunicipiosCicloAnterior: 90,
      },
      /Subiu 5 posições desde \d{4} \(entre as 90 redes avaliadas nos dois anos\)\./,
    ],
    [
      "diz a base quando só saíram redes do ano anterior",
      {
        variacaoPosicoes: 2,
        redesComparadas: 92,
        totalMunicipiosCicloAnterior: 95,
      },
      /Subiu 2 posições desde \d{4} \(entre as 92 redes avaliadas nos dois anos\)\./,
    ],
    [
      "sem posição anterior mostra só a posição atual",
      { variacaoPosicoes: null, redesComparadas: null },
      /^46º lugar entre 92 redes municipais do estado\.$/,
    ],
    [
      "posição que caiu",
      { variacaoPosicoes: -3, redesComparadas: 92 },
      /Caiu 3 posições desde \d{4}\./,
    ],
    [
      "posição igual",
      { variacaoPosicoes: 0, redesComparadas: 92 },
      /Mesma posição de \d{4}\./,
    ],
  ])("classificação: %s", async (_descricao, ranking, texto) => {
    const secao = await renderizarAprendizado(ranking);
    expect(within(secao).getByTestId("classificacao-ideb").textContent).toMatch(
      texto,
    );
  });

  it("sem portal municipal: omite 'Quanto do que a Prefeitura reservou' e mostra só licitações do Tribunal e emendas da educação", async () => {
    loadEducacaoDataMock.mockResolvedValue(
      makeRawEducacaoData({
        semPortalMunicipal: true,
        fiscalizacaoFederal: {
          licitacoes: [],
          quantidadeLicitacoes: 0,
          emendas: null,
          favorecidos: null,
        },
      }),
    );
    const { container } = render(
      await EducacaoPage({
        params: Promise.resolve({ portalSlug: "porciuncula-rj" }),
        searchParams: Promise.resolve({}),
      }),
    );
    expect(
      screen.queryByText(/Quanto do que a Prefeitura reservou/),
    ).toBeNull();
    expect(container.textContent).not.toMatch(/Como mudou ao longo dos anos/);
    // Sem licitação nem emenda da área, a seção some, sem texto de lacuna.
    expect(screen.queryByText("Para fiscalizar")).toBeNull();
  });

  it("mantém o hero no topo e põe o aprendizado logo depois, antes das seções financeiras", async () => {
    loadEducacaoDataMock.mockResolvedValue(makeRawEducacaoData());
    render(
      await EducacaoPage({
        params: Promise.resolve({ portalSlug: "porciuncula-rj" }),
        searchParams: Promise.resolve({}),
      }),
    );
    const secao = screen.getByRole("region", {
      name: /^Aprendizado dos alunos/,
    });
    const hero = screen.getByRole("heading", { level: 1 });
    const financeira = screen.getByRole("heading", {
      level: 2,
      name: /^Como mudou ao longo dos anos/,
    });
    expect(
      hero.compareDocumentPosition(secao) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      secao.compareDocumentPosition(financeira) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("abre automaticamente o modal padronizado via deep link (?contratoNumero=0443/25)", async () => {
    loadEducacaoDataMock.mockResolvedValue(
      makeRawEducacaoData({
        searchParams: { contratoNumero: "0443/25" },
      }),
    );

    const PageComponent = await EducacaoPage({
      params: Promise.resolve({ portalSlug: "porciuncula-rj" }),
      searchParams: Promise.resolve({ contratoNumero: "0443/25" }),
    });

    render(PageComponent);

    // O modal deve estar aberto exibindo o título canônico e detalhes
    expect(
      screen.getByRole("heading", { name: "Contrato nº 0443/25" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("contrato-detalhes-modal")).toBeInTheDocument();
    expect(
      screen.getAllByText(
        /Fornecimento de merenda escolar PNAE para escolas municipais/i,
      ).length,
    ).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Fechar")).toBeInTheDocument();
  });

  it("permite abrir e fechar o modal ao clicar em 'Ver detalhes' e 'Fechar'", async () => {
    loadEducacaoDataMock.mockResolvedValue(makeRawEducacaoData());

    const PageComponent = await EducacaoPage({
      params: Promise.resolve({ portalSlug: "porciuncula-rj" }),
      searchParams: Promise.resolve({}),
    });

    render(PageComponent);

    expect(
      screen.queryByTestId("contrato-detalhes-modal"),
    ).not.toBeInTheDocument();

    fireEvent.click(
      screen.getAllByRole("button", { name: "Expandir detalhes da linha" })[0],
    );
    const botoesDetalhes = screen.getAllByRole("button", {
      name: "Ver detalhes",
    });
    // O primeiro "Ver detalhes" da página é o do histórico do IDEB (aprendizado).
    fireEvent.click(botoesDetalhes[botoesDetalhes.length - 1]);

    expect(screen.getByTestId("contrato-detalhes-modal")).toBeInTheDocument();

    const fecharBtn = screen.getByText("Fechar");
    fireEvent.click(fecharBtn);

    expect(
      screen.queryByTestId("contrato-detalhes-modal"),
    ).not.toBeInTheDocument();
  });

  it("garante neutralidade institucional sem citar nomes de prefeitos ou agentes políticos", async () => {
    loadEducacaoDataMock.mockResolvedValue(makeRawEducacaoData());

    const PageComponent = await EducacaoPage({
      params: Promise.resolve({ portalSlug: "porciuncula-rj" }),
      searchParams: Promise.resolve({}),
    });

    const { container } = render(PageComponent);
    const htmlText = container.textContent?.toLowerCase() || "";

    expect(htmlText).not.toContain("prefeito");
  });

  it("permite alternar entre Anos Iniciais e Anos Finais no gráfico de histórico", async () => {
    loadEducacaoDataMock.mockResolvedValue(makeRawEducacaoData());

    const PageComponent = await EducacaoPage({
      params: Promise.resolve({ portalSlug: "porciuncula-rj" }),
      searchParams: Promise.resolve({}),
    });

    render(PageComponent);

    const btnIniciais = screen.getByRole("button", {
      name: "Anos Iniciais",
    });
    const btnFinais = screen.getByRole("button", {
      name: "Anos Finais",
    });

    expect(btnIniciais).toHaveAttribute("aria-pressed", "true");
    expect(btnFinais).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(btnFinais);

    expect(btnFinais).toHaveAttribute("aria-pressed", "true");
    expect(btnIniciais).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(btnIniciais);
    expect(btnIniciais).toHaveAttribute("aria-pressed", "true");
  });

  it("deixa SAEB e aprovação só em Detalhes do IDEB", async () => {
    const secao = await renderizarAprendizado();
    expect(within(secao).queryByText("SAEB — Língua Portuguesa")).toBeNull();
    fireEvent.click(
      within(secao).getByRole("button", { name: "Ver detalhes: IDEB" }),
    );
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Detalhes do IDEB")).toBeInTheDocument();
    expect(within(dialog).getByText("SAEB — Língua Portuguesa")).toBeTruthy();
    expect(within(dialog).getByText("SAEB — Matemática")).toBeTruthy();
    expect(within(dialog).getByText("Taxa de aprovação escolar")).toBeTruthy();
    expect(
      within(dialog).getByRole("heading", {
        name: "Como ler as médias do IDEB",
      }),
    ).toBeInTheDocument();
  });

  it("exibe cards por categoria e abre a lista da categoria no modal", async () => {
    loadEducacaoDataMock.mockResolvedValue(makeRawEducacaoData());

    const PageComponent = await EducacaoPage({
      params: Promise.resolve({ portalSlug: "porciuncula-rj" }),
      searchParams: Promise.resolve({}),
    });

    render(PageComponent);

    fireEvent.click(
      within(screen.getByTestId("categoria-card-transporte_pnate")).getByRole(
        "button",
      ),
    );
    const dialog = screen.getByRole("dialog");
    expect(
      within(dialog).getAllByText("VIACAO ESCOLAR LTDA").length,
    ).toBeGreaterThan(0);
    expect(
      within(dialog).queryByText("DISTRIBUIDORA ALIMENTAR LTDA"),
    ).toBeNull();
  });

  it("filtra contratos por busca textual na DenseTable", async () => {
    loadEducacaoDataMock.mockResolvedValue(makeRawEducacaoData());

    const PageComponent = await EducacaoPage({
      params: Promise.resolve({ portalSlug: "porciuncula-rj" }),
      searchParams: Promise.resolve({}),
    });

    render(PageComponent);

    const searchInput = screen.getByPlaceholderText(
      "Buscar por fornecedor, CNPJ ou objeto...",
    );

    fireEvent.change(searchInput, { target: { value: "VIACAO" } });

    expect(
      screen.getAllByText("VIACAO ESCOLAR LTDA").length,
    ).toBeGreaterThanOrEqual(1);
    expect(screen.queryAllByText("DISTRIBUIDORA ALIMENTAR LTDA").length).toBe(
      0,
    );

    // Limpa a busca
    fireEvent.change(searchInput, { target: { value: "" } });

    expect(
      screen.getAllByText("DISTRIBUIDORA ALIMENTAR LTDA").length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText("VIACAO ESCOLAR LTDA").length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("exibe a seção de emendas da Educação somente quando há emendas", async () => {
    const emendaItem = {
      id: "e1",
      numero: "1",
      objeto: "Reforma de escola",
      valorAutorizado: 300000,
      empenhado: 100000,
      autor: "AUTOR TESTE",
      tipoEmenda: "individual",
      esferaOrigem: "federal",
      atoNormativo: "",
      destinacao: "",
      valorRecebidoFundo: 0,
      recebimentoFundo: "nao_identificado",
      receitaCodigo: null,
      receitaDescricao: null,
      quantidadeEmpenhos: 0,
      empenhos: [],
    };
    loadEducacaoDataMock.mockResolvedValue(
      makeRawEducacaoData({
        emendas: {
          totalAutorizado: 300000,
          totalEmpenhado: 100000,
          totalRecebidoFundo: 0,
          totalReceitaPossivel: 0,
          taxaEmpenho: 1 / 3,
          maiorEmenda: 300000,
          lista: [emendaItem],
        },
      }),
    );
    render(
      await EducacaoPage({
        params: Promise.resolve({ portalSlug: "porciuncula-rj" }),
        searchParams: Promise.resolve({}),
      }),
    );
    expect(
      screen.getByRole("heading", {
        level: 2,
        name: /^Emendas na educação em \d{4}$/,
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/^Emendas parlamentares destinadas à Saúde em \d{4}$/),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("emendas-resumo-educacao")).toBeInTheDocument();
    const secaoEmendas = document.querySelector("section#emendas-educacao");
    expect(secaoEmendas?.querySelector("details")).not.toHaveAttribute("open");
    expect(secaoEmendas).toHaveTextContent(/1 emenda · .* autorizados/);
    expect(
      document.querySelector('a[href="#emendas-educacao"]'),
    ).not.toBeNull();
    expect(screen.getByText(/emenda por emenda/)).toBeInTheDocument();
  });

  it("mostra Alunos na rede municipal com o ano real do Censo quando há matrículas", async () => {
    loadEducacaoDataMock.mockResolvedValue(
      makeRawEducacaoData({
        matriculas: {
          portalSlug: "porciuncula-rj",
          anoCenso: 2024,
          matriculasEducacaoInfantil: 668,
          matriculasEnsinoFundamental: 1303,
          matriculasEducacaoBasica: 1971,
        },
      }),
    );
    render(
      await EducacaoPage({
        params: Promise.resolve({ portalSlug: "porciuncula-rj" }),
        searchParams: Promise.resolve({}),
      }),
    );
    expect(screen.getByText("Alunos na rede municipal")).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", {
        name: "Ver detalhes: alunos na rede municipal",
      }),
    );
    expect(
      within(screen.getByRole("dialog")).getByText(/Censo Escolar 2024, INEP/, {
        selector: "span",
      }),
    ).toBeInTheDocument();
  });

  it("omite a seção de emendas quando não há emendas da Educação", async () => {
    loadEducacaoDataMock.mockResolvedValue(makeRawEducacaoData());
    render(
      await EducacaoPage({
        params: Promise.resolve({ portalSlug: "porciuncula-rj" }),
        searchParams: Promise.resolve({}),
      }),
    );
    expect(
      screen.queryByRole("heading", {
        level: 2,
        name: /^Emendas na educação em \d{4}$/,
      }),
    ).not.toBeInTheDocument();
  });
  it("exibe O que entrou antes de Como mudou ao longo dos anos", async () => {
    loadEducacaoDataMock.mockResolvedValue(
      makeRawEducacaoData({
        origemRecursos: {
          portalSlug: "porciuncula-rj",
          ano: 2025,
          nomeOrgao: "Fundo Municipal de Educação",
          anoMin: 2020,
          anoMax: 2025,
          anoParcial: null,
          mesReferencia: null,
          totalArrecadado: 1000,
          fontes: [
            {
              grupoFonte: "fundeb",
              totalArrecadado: 1000,
              percentualTotal: 100,
              historicoAnual: [{ ano: 2025, totalArrecadado: 1000 }],
              composicao: [
                {
                  codigoNatureza: "1751.50",
                  descricaoNatureza: "Transferências do FUNDEB",
                  totalArrecadado: 1000,
                },
              ],
            },
          ],
        },
      }),
    );
    render(
      await EducacaoPage({
        params: Promise.resolve({ portalSlug: "porciuncula-rj" }),
        searchParams: Promise.resolve({}),
      }),
    );
    const origem = screen.getByRole("region", {
      name: "O que entrou no Fundo Municipal de Educação",
    });
    const evolucao = screen.getByRole("heading", {
      level: 2,
      name: /^Como mudou ao longo dos anos/,
    });
    expect(
      origem.compareDocumentPosition(evolucao) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      within(origem).getByRole("heading", {
        level: 2,
        name: /^O que entrou em \d{4}$/,
      }),
    ).toBeInTheDocument();
  });

  it("omite o bloco de origem dos recursos quando o portal não tem fundo de Educação", async () => {
    loadEducacaoDataMock.mockResolvedValue(makeRawEducacaoData());
    render(
      await EducacaoPage({
        params: Promise.resolve({ portalSlug: "porciuncula-rj" }),
        searchParams: Promise.resolve({}),
      }),
    );
    expect(
      screen.queryByRole("region", {
        name: "De onde vem o dinheiro da Educação",
      }),
    ).not.toBeInTheDocument();
  });

  describe("hierarquia: para entender e para fiscalizar", () => {
    const renderizar = async (
      searchParams: Record<string, string> = {},
    ): Promise<HTMLElement> => {
      loadEducacaoDataMock.mockResolvedValue(makeRawEducacaoData());
      const { container } = render(
        await EducacaoPage({
          params: Promise.resolve({ portalSlug: "porciuncula-rj" }),
          searchParams: Promise.resolve(searchParams),
        }),
      );
      return container;
    };

    it("as seções de fiscalização nascem recolhidas, com resumo visível", async () => {
      const container = await renderizar();
      const secoes = [
        "contratos-educacao",
        "todos-contratos-educacao",
        "fornecedores-educacao",
      ];
      secoes.forEach((id) => {
        const details = container.querySelector(`section#${id} details`);
        expect(details).not.toBeNull();
        expect(details).not.toHaveAttribute("open");
      });
      expect(
        screen.getByText(
          /contratos? vigentes? em \d+ tipos? de gasto · .* contratados/,
        ),
      ).toBeVisible();
    });

    it("sem emendas, a seção de emendas não aparece", async () => {
      const container = await renderizar();
      expect(container.querySelector("#emendas-educacao")).toBeNull();
    });

    it("o deep link ?contratoNumero= abre a lista de contratos recolhida", async () => {
      const container = await renderizar({ contratoNumero: "0443/25" });
      expect(
        container.querySelector("section#todos-contratos-educacao details"),
      ).toHaveAttribute("open");
    });

    it("o bloco Para fiscalizar vem depois de Como mudou e traz a frase de para quem serve", async () => {
      const container = await renderizar();
      const evolucao = container.querySelector("#evolucao-educacao");
      const fiscalizar = container.querySelector("#para-fiscalizar");
      expect(evolucao).not.toBeNull();
      expect(
        (evolucao as Element).compareDocumentPosition(fiscalizar as Element) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(
        within(fiscalizar as HTMLElement).getByText(/Para conferir/),
      ).toBeInTheDocument();
    });

    it("a ressalva de comparação com anos fechados aparece uma vez", async () => {
      loadEducacaoDataMock.mockResolvedValue(
        makeRawEducacaoData({
          context: {
            selectedYear: 2025,
            isCurrentYear: true,
            selectedEtapa: "anosIniciais",
          },
        }),
      );
      const { container } = render(
        await EducacaoPage({
          params: Promise.resolve({ portalSlug: "porciuncula-rj" }),
          searchParams: Promise.resolve({}),
        }),
      );
      const ocorrencias =
        container.textContent?.match(/não dá para compará-los com anos/g) ?? [];
      expect(ocorrencias).toHaveLength(1);
    });
  });
});
