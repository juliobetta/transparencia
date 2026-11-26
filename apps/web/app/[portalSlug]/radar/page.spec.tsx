import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { loadRadarData } from "./loader";

type RawData = Awaited<ReturnType<typeof loadRadarData>>;

const { loadRadarDataMock } = vi.hoisted(() => ({
  loadRadarDataMock: vi.fn(),
}));

vi.mock("./loader", () => ({
  loadRadarData: loadRadarDataMock,
}));

const { default: RadarPage } = await import("./page");

function makeRaw(overrides: Partial<RawData> = {}): RawData {
  return {
    portalSlug: "porciuncula",
    portalConfig: {
      displayName: "Porciúncula",
      stateUF: "RJ",
    } as unknown as RawData["portalConfig"],
    entidades: [],
    alertas: [],
    semProvedorMunicipal: false,
    entidade: undefined,
    ...overrides,
  };
}

describe("RadarPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useRealTimers();
  });

  it("renderiza empty-state global de conformidade quando não houver alertas em nenhum exercício", async () => {
    loadRadarDataMock.mockResolvedValue(makeRaw({ alertas: [] }));

    const page = await RadarPage({
      params: Promise.resolve({ portalSlug: "porciuncula" }),
      searchParams: Promise.resolve({}),
    });

    render(page);

    expect(screen.getByText("Radar Cívico Municipal")).toBeInTheDocument();
    expect(screen.getByTestId("radar-empty-state")).toBeInTheDocument();
    expect(
      screen.getByText("Contas e Indicadores em Plena Conformidade Histórica"),
    ).toBeInTheDocument();
  });

  it("cidade sem provedor municipal: aviso informativo com links, nunca 'Plena Conformidade'", async () => {
    loadRadarDataMock.mockResolvedValue(
      makeRaw({ alertas: [], semProvedorMunicipal: true }),
    );

    const page = await RadarPage({
      params: Promise.resolve({ portalSlug: "porciuncula" }),
      searchParams: Promise.resolve({}),
    });

    const { container } = render(page);

    expect(
      screen.getByText("Só as licitações desta cidade foram analisadas"),
    ).toBeInTheDocument();
    expect(container.textContent).toMatch(/não encontrou aviso nelas/);
    expect(container.textContent).toMatch(/não quer dizer que está tudo certo/);
    expect(container.textContent).not.toMatch(/Plena Conformidade/);
    expect(screen.queryByTestId("radar-empty-state")).toBeNull();
    expect(screen.getByRole("link", { name: "Saúde" })).toHaveAttribute(
      "href",
      "/porciuncula/saude",
    );
    expect(screen.getByRole("link", { name: "Educação" })).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Licitações" }),
    ).toBeInTheDocument();
  });

  it("cidade sem provedor municipal com alertas: lista os alertas com o aviso de alcance e o link do PNCP", async () => {
    loadRadarDataMock.mockResolvedValue(
      makeRaw({
        portalSlug: "cidade-sem-portal",
        semProvedorMunicipal: true,
        alertas: [
          {
            anomaliaId: "anomalia-pncp-1",
            portalSlug: "cidade-sem-portal",
            ano: 2025,
            tipoAnomalia: "desagio_extremo_inexequibilidade",
            dimensaoReferencia: "licitacao_pe_001_2025",
            grauSeveridade: "critico",
            desvioPercentual: 30,
            valorObservado: 80,
            valorEsperado: 50,
            mesInicial: 1,
            mesFinal: 12,
            licitacaoNumero: "PE 001/2025",
            metodoDeteccao: "limite_inexequibilidade_art59",
          },
        ] as unknown as RawData["alertas"],
      }),
    );

    const page = await RadarPage({
      params: Promise.resolve({ portalSlug: "cidade-sem-portal" }),
      searchParams: Promise.resolve({}),
    });

    const { container } = render(page);

    expect(
      screen.getByText("Esta análise cobre só as licitações"),
    ).toBeInTheDocument();
    expect(container.textContent).toMatch(/não quer dizer que está tudo certo/);
    expect(
      screen.queryByText("Só as licitações desta cidade foram analisadas"),
    ).toBeNull();
    expect(screen.getByTestId("radar-secao-ano-2025")).toBeInTheDocument();
    expect(
      container.querySelector(
        'a[href="/cidade-sem-portal/licitacoes?ano=2025#compras-pncp"]',
      ),
    ).not.toBeNull();
  });

  it("cidade com provedor municipal e alertas: sem aviso de alcance", async () => {
    loadRadarDataMock.mockResolvedValue(
      makeRaw({
        portalSlug: "cidade-sem-portal",
        alertas: [
          {
            anomaliaId: "anomalia-pncp-1",
            portalSlug: "cidade-sem-portal",
            ano: 2025,
            tipoAnomalia: "desagio_extremo_inexequibilidade",
            dimensaoReferencia: "licitacao_pe_001_2025",
            grauSeveridade: "critico",
            desvioPercentual: 30,
            valorObservado: 80,
            valorEsperado: 50,
            mesInicial: 1,
            mesFinal: 12,
            licitacaoNumero: "PE 001/2025",
            metodoDeteccao: "limite_inexequibilidade_art59",
          },
        ] as unknown as RawData["alertas"],
      }),
    );

    const page = await RadarPage({
      params: Promise.resolve({ portalSlug: "cidade-sem-portal" }),
      searchParams: Promise.resolve({}),
    });

    render(page);

    expect(
      screen.queryByText("Esta análise cobre só as licitações"),
    ).toBeNull();
    expect(screen.getByTestId("radar-secao-ano-2025")).toBeInTheDocument();
  });

  it("renderiza seções anuais cronológicas, barra de âncoras e cards de alerta", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-31T12:00:00"));
    loadRadarDataMock.mockResolvedValue(
      makeRaw({
        alertas: [
          {
            anomaliaId: "anomalia-2026-1",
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
            metodoDeteccao: "limite_normativo",
          },
          {
            anomaliaId: "anomalia-2024-1",
            portalSlug: "porciuncula",
            ano: 2024,
            tipoAnomalia: "rombo_caixa",
            dimensaoReferencia: "recursos_livres",
            grauSeveridade: "critico",
            desvioPercentual: 60,
            valorObservado: 200000,
            valorEsperado: 1500000,
            mesInicial: 12,
            mesFinal: 12,
            licitacaoNumero: null,
            metodoDeteccao: "iqr_estoque",
          },
        ],
      }),
    );

    const page = await RadarPage({
      params: Promise.resolve({ portalSlug: "porciuncula" }),
      searchParams: Promise.resolve({}),
    });

    render(page);

    // Título e resumo geral
    expect(screen.getByText("Radar Cívico Municipal")).toBeInTheDocument();
    expect(screen.queryByText("Alertas apurados")).not.toBeInTheDocument();
    expect(
      screen.queryByText("Controle Social e Auditoria Fiscal"),
    ).not.toBeInTheDocument();

    // Seções por ano
    expect(screen.getByTestId("radar-secao-ano-2026")).toBeInTheDocument();
    expect(screen.getByTestId("radar-secao-ano-2024")).toBeInTheDocument();

    // Eyebrow da seção: contagem no singular e marcador só no ano corrente
    const secao2024 = within(screen.getByTestId("radar-secao-ano-2024"));
    expect(secao2024.getByText(/^1 alerta apurado/)).toBeInTheDocument();
    expect(secao2024.queryByText(/em andamento/)).not.toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Exercício 2024" }),
    ).toBeInTheDocument();
    const secaoAnoCorrente = within(screen.getByTestId("radar-secao-ano-2026"));
    expect(secaoAnoCorrente.getByText(/em andamento/)).toBeInTheDocument();

    // Cards renderizados
    expect(
      screen.getByText("Elevada Opacidade em Gastos Genéricos"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Disponibilidade em Recursos Livres"),
    ).toBeInTheDocument();

    // Barra de navegação rápida por exercício
    const navAnchors = screen.getByRole("navigation", {
      name: "Navegação por exercício",
    });
    expect(navAnchors).toBeInTheDocument();
    expect(screen.getByText("2026")).toBeInTheDocument();
    expect(screen.getByText("2024")).toBeInTheDocument();
  });
});
