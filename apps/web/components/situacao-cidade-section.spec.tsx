import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import posthog from "posthog-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SituacaoCidadeSection } from "./situacao-cidade-section";

vi.mock("posthog-js", () => ({ default: { capture: vi.fn() } }));
vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...resto
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...resto}>
      {children}
    </a>
  ),
}));

const semAtencao = { emAtencao: false, motivo: null };

const propsBase = {
  situacao: {
    saude: { estado: "normal", ...semAtencao },
    obras: { estado: "normal", ...semAtencao },
    educacao: { estado: "normal", ...semAtencao },
  },
  ano: 2024,
  farmaciaStatus: "conforme",
  minimoSaude: null,
  resumoObras: {
    totalObras: 5,
    emExecucao: 2,
    paralisadas: 1,
    concluidas: 2,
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
  educacaoResumo: null,
  minimoEducacao: null,
  saudeDetailUrl: "/p/saude?ano=2024",
  obrasDetailUrl: "/p/obras?ano=2024",
  educacaoDetailUrl: "/p/educacao?ano=2024",
  farmaciaDetailUrl: "/p/farmacia",
  farmaciaIndiceUrl: "/p/farmacia#indice",
  farmaciaExemplos: [
    { codigoPrincipioAtivo: "1", nomePrincipioAtivo: "Dipirona", href: "/x" },
  ],
} as unknown as React.ComponentProps<typeof SituacaoCidadeSection>;

describe("SituacaoCidadeSection compartilhar", () => {
  afterEach(() => {
    vi.clearAllMocks();
    delete (navigator as unknown as { share?: unknown }).share;
  });

  it("compartilha a URL da página de detalhe do card, sem wa.me", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "share", {
      value: share,
      configurable: true,
    });
    const abrir = vi.spyOn(window, "open");

    render(<SituacaoCidadeSection {...propsBase} />);
    const botoes = screen.getAllByRole("button", { name: /Compartilhar/ });
    fireEvent.click(botoes[1] as HTMLElement);

    await waitFor(() => expect(share).toHaveBeenCalled());
    expect(share.mock.calls[0]?.[0].url).toContain("/p/obras?ano=2024");
    expect(abrir).not.toHaveBeenCalled();
    expect(posthog.capture).toHaveBeenCalledWith(
      "situacao_card_compartilhado",
      expect.objectContaining({ area: "obras", method: "native" }),
    );
  });

  it("remédios de exemplo viram links depois de 'Remédios comuns:'", () => {
    render(<SituacaoCidadeSection {...propsBase} />);
    expect(screen.getByText("Remédios comuns:")).toBeInTheDocument();
    const link = screen.getByRole("link", { name: "Dipirona" });
    // display: contents apaga a semântica de lista no Safari; o role explícito a devolve.
    expect(link.closest("ul")?.getAttribute("role")).toBe("list");
    expect(link.className).not.toContain("border");
    expect(link.className).toContain("underline");
  });

  it("leva ao índice A–Z da farmácia pelo link 'Ver todos os remédios'", () => {
    render(<SituacaoCidadeSection {...propsBase} />);
    expect(
      screen.getByRole("link", { name: "Ver todos os remédios de A a Z" }),
    ).toHaveAttribute("href", "/p/farmacia#indice");
  });
});

describe("SituacaoCidadeSection mini mapa de obras", () => {
  it("leva direto à seção do mapa, e 'Ver detalhes' abre a página do topo", () => {
    render(
      <SituacaoCidadeSection
        {...propsBase}
        obrasCenter={[-21, -42]}
        obrasMarkers={[]}
      />,
    );
    expect(
      screen.getByRole("link", {
        name: "Ver no mapa interativo de obras públicas",
      }),
    ).toHaveAttribute("href", "/p/obras?ano=2024#secao-mapa-obras");
    const detalhes = screen
      .getAllByRole("link", { name: /Ver detalhes/ })
      .map((link) => link.getAttribute("href"));
    expect(detalhes).toContain("/p/obras?ano=2024");
  });
});

describe("SituacaoCidadeSection educação e saúde", () => {
  const educacaoResumo = {
    ano: 2024,
    notaIdebTexto: "6,1",
    enfaseTom: "neutro",
    enfaseTitulo: null,
    evolucaoTexto: null,
    evolucaoTom: "neutro",
    notaAnteriorTexto: null,
    metaTexto: null,
    metaTom: "neutro",
    rankingTexto: "1º de 92 municípios",
    rankingFraseEstado: "1º entre 92 municípios do estado no Ideb",
    rankingVariacaoTexto: null,
    rankingVariacaoTom: "neutro",
    exercicioDespesa: 2024,
    despesaLiquidadaEducacaoTexto: null,
    despesaLiquidadaEducacaoCompleta: null,
  };

  it("educação mostra a posição no estado como linha de texto simples, sem painel nem eyebrow", () => {
    render(
      <SituacaoCidadeSection
        {...propsBase}
        educacaoResumo={
          educacaoResumo as unknown as React.ComponentProps<
            typeof SituacaoCidadeSection
          >["educacaoResumo"]
        }
      />,
    );
    expect(
      screen.getByText("1º entre 92 municípios do estado no Ideb"),
    ).toBeInTheDocument();
    expect(screen.queryByText("Posição no estado")).toBeNull();
  });

  const gradeDoCard = (nome: string) =>
    screen.getByRole("article", { name: nome }).firstElementChild;

  it("educação sem mínimo constitucional não tem o que mostrar à direita e vira coluna única", () => {
    render(
      <SituacaoCidadeSection
        {...propsBase}
        educacaoResumo={
          educacaoResumo as unknown as React.ComponentProps<
            typeof SituacaoCidadeSection
          >["educacaoResumo"]
        }
      />,
    );
    expect(gradeDoCard("Educação")?.className).not.toContain("md:grid-cols-2");
  });

  it("educação com mínimo constitucional preenche a direita e segue em duas colunas", () => {
    render(
      <SituacaoCidadeSection
        {...propsBase}
        educacaoResumo={
          educacaoResumo as unknown as React.ComponentProps<
            typeof SituacaoCidadeSection
          >["educacaoResumo"]
        }
        minimoEducacao={{
          limite: 25,
          percentualAplicado: 27.3,
          baseLegal: "CF/88, art. 212",
          urlBaseLegal: "https://www.planalto.gov.br/x",
        }}
      />,
    );
    expect(gradeDoCard("Educação")?.className).toContain("md:grid-cols-2");
  });

  it("saúde sem farmácia e sem mínimo constitucional não gera card: nunca existe saúde sem detalhe", () => {
    render(
      <SituacaoCidadeSection
        {...propsBase}
        farmaciaStatus="indisponivel"
        minimoSaude={null}
      />,
    );
    expect(screen.queryByRole("article", { name: "Saúde" })).toBeNull();
  });

  it("saúde sem farmácia: barra Aplicado / Exigido por lei e só o SIOPS como fonte", () => {
    render(
      <SituacaoCidadeSection
        {...propsBase}
        farmaciaStatus="indisponivel"
        minimoSaude={{
          limite: 15,
          percentualAplicado: 21.4,
          baseLegal: "LC 141/2012",
          urlBaseLegal: "https://www.planalto.gov.br/x",
        }}
      />,
    );
    expect(screen.getByText(/Aplicado: 21,4%/)).toBeInTheDocument();
    expect(screen.getByText(/Exigido por lei: 15,0%/)).toBeInTheDocument();
    expect(screen.queryByText("BNAFAR")).toBeNull();
    expect(screen.getAllByText("SIOPS").length).toBeGreaterThan(0);
  });

  it("saúde com dados do ano incompletos: texto neutro, sem barra, sem 'Aplicado' e sem duplicar a manchete", () => {
    render(
      <SituacaoCidadeSection
        {...propsBase}
        ano={2026}
        farmaciaStatus="indisponivel"
        situacao={{
          ...propsBase.situacao,
          saude: { estado: "dados_incompletos", ...semAtencao },
        }}
        minimoSaude={{
          limite: 15,
          percentualAplicado: 0,
          baseLegal: "LC 141/2012",
          urlBaseLegal: "https://www.planalto.gov.br/x",
        }}
      />,
    );

    expect(
      screen.getAllByText(
        /Em andamento: ainda não há dados completos de saúde de 2026/,
      ),
    ).toHaveLength(1);
    expect(screen.queryByText(/Aplicado:/)).toBeNull();
    expect(screen.queryByText(/Exigido por lei/)).toBeNull();
    expect(screen.queryByRole("meter", { hidden: true })).toBeNull();
    expect(screen.queryByText(/0,0%/)).toBeNull();
  });
});

describe("SituacaoCidadeSection limite de gasto com pessoal e coluna única", () => {
  const lrfPessoal = {
    ano: 2024,
    periodo: 2,
    periodicidade: "quadrimestral",
    percentualDespesaPessoal: 37.65,
    despesaPessoal12Meses: 100_000_000,
    receitaCorrenteLiquidaAjustada: 265_000_000,
    statusLrf: "normal",
    limites: { maximo: 54, prudencial: 51.3, alerta: 48.6 },
  };
  const emendasResumo = {
    ano: 2024,
    recebidoFavorecido: 1_000_000,
    pagoEmenda: 900_000,
    quantidadeEmendas: 3,
    quantidadeChegou: 2,
  };
  const comCards = {
    ...propsBase,
    lrfPessoal,
    lrfDetailUrl: "/p/pessoal",
    emendasResumo,
    emendasDetailUrl: "/p/emendas",
  } as unknown as React.ComponentProps<typeof SituacaoCidadeSection>;

  const gradeDoCard = (nome: string) =>
    screen.getByRole("article", { name: nome }).firstElementChild;

  it("LRF preenche a direita com a barra do limite legal, a lei e os valores do RGF", () => {
    render(<SituacaoCidadeSection {...comCards} />);
    expect(
      screen.getByText("O gasto com pessoal passou do limite?"),
    ).toHaveClass("eyebrow");
    expect(
      screen.getByText(
        /^Em andamento: 37,65% da receita nos 12 meses até o fim do 2º quadrimestre de 2024 \(limite de 54,00%\)\.$/,
      ),
    ).toBeInTheDocument();
    // O par aplicado / limite não repete a linha de status.
    expect(screen.queryByText(/^Aplicado:/)).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", {
        name: "Lei de Responsabilidade Fiscal, art. 20",
      }),
    ).toHaveAttribute("href", expect.stringContaining("lcp101.htm#art20"));
    expect(
      screen.getByText(/em gasto com pessoal, para uma receita/),
    ).toBeInTheDocument();
    expect(gradeDoCard("Gasto com pessoal")?.className).toContain(
      "md:grid-cols-2",
    );
  });

  it("emendas, sem nada para a direita, vira coluna única; saúde e obras seguem em duas colunas", () => {
    render(<SituacaoCidadeSection {...comCards} />);
    expect(gradeDoCard("Emendas federais")?.className).not.toContain(
      "md:grid-cols-2",
    );
    expect(gradeDoCard("Saúde")?.className).toContain("md:grid-cols-2");
    expect(gradeDoCard("Obras")?.className).toContain("md:grid-cols-2");
  });
});
