import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { emendaComRecebido, makeEmendas, makeFavorecidos } from "./fixtures";

const { semProvedorMock, loadMock, redirectMock } = vi.hoisted(() => ({
  semProvedorMock: vi.fn(),
  loadMock: vi.fn(),
  redirectMock: vi.fn(() => {
    throw new Error("NEXT_REDIRECT");
  }),
}));

vi.mock("@/components/secao-indisponivel", () => ({
  cidadeSemProvedorMunicipal: semProvedorMock,
  SecaoIndisponivel: () => <p>pagina neutra</p>,
}));
vi.mock("next/navigation", () => ({ redirect: redirectMock }));
vi.mock("./loader", () => ({ loadEmendasFederaisData: loadMock }));

const { default: EmendasPage } = await import("./page");

const props = {
  params: Promise.resolve({ portalSlug: "cidade" }),
  searchParams: Promise.resolve({}),
};

describe("EmendasPage", () => {
  beforeEach(() => {
    semProvedorMock.mockReset();
    loadMock.mockReset();
    redirectMock.mockClear();
  });

  it("cidade sem provedor: mostra o que chegou e o pago segundo a União lado a lado, com o aviso de conferência", async () => {
    semProvedorMock.mockResolvedValue(true);
    loadMock.mockResolvedValue({
      portalSlug: "cidade",
      emendas: makeEmendas(),
      favorecidos: makeFavorecidos(),
    });
    render(await EmendasPage(props));
    expect(
      screen.getByRole("heading", { name: "Emendas federais" }),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText(/Recebido pela Prefeitura e pelos fundos municipais/)
        .length,
    ).toBeGreaterThan(0);
    expect(
      screen.getByText("Quanto a União diz ter pago?"),
    ).toBeInTheDocument();
    expect(screen.getByText("FUNDO MUNICIPAL DE TESTE")).toBeInTheDocument();
    expect(
      screen.getByText(/não conseguiu comparar estes valores/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/gasto com emendas/i)).toBeNull();
    expect(
      screen.getByText(/os dois números não batem e não se somam/),
    ).toBeInTheDocument();
  });

  it("mostra a data do arquivo da fonte em dd/mm/aaaa, nunca em formato ISO", async () => {
    semProvedorMock.mockResolvedValue(true);
    loadMock.mockResolvedValue({
      portalSlug: "cidade",
      emendas: makeEmendas(),
      favorecidos: null,
    });
    const { container } = render(await EmendasPage(props));
    expect(container.textContent).toMatch(/Dados de 01\/04\/2031/);
    // A fonte tem link oficial (abre em nova aba).
    const fonte = screen.getAllByRole("link", {
      name: /Portal da Transparência da União/,
    })[0];
    expect(fonte).toHaveAttribute(
      "href",
      expect.stringContaining("portaldatransparencia.gov.br"),
    );
    expect(fonte).toHaveAttribute("target", "_blank");
    expect(container.textContent).not.toMatch(/\d{4}-\d{2}-\d{2}/);
  });

  it("cidade sem nenhuma emenda federal: redireciona para a página da cidade, sem âncora", async () => {
    semProvedorMock.mockResolvedValue(false);
    loadMock.mockResolvedValue({
      portalSlug: "cidade",
      emendas: makeEmendas([]),
      favorecidos: null,
    });
    await expect(EmendasPage(props)).rejects.toThrow("NEXT_REDIRECT");
    expect(redirectMock).toHaveBeenCalledWith("/cidade");
  });

  it("cidade com provedor e emendas federais: mostra a página, sem o aviso de portal ausente", async () => {
    semProvedorMock.mockResolvedValue(false);
    loadMock.mockResolvedValue({
      portalSlug: "cidade",
      emendas: makeEmendas(),
      favorecidos: makeFavorecidos(),
    });
    const { container } = render(await EmendasPage(props));
    expect(redirectMock).not.toHaveBeenCalled();
    expect(
      screen.getByRole("heading", { name: "Emendas federais" }),
    ).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/ainda não tem o portal/);
  });

  it("filtra pelo ano do pagamento da URL e mostra as duas perguntas do hero", async () => {
    semProvedorMock.mockResolvedValue(true);
    loadMock.mockResolvedValue({
      portalSlug: "cidade",
      selectedYear: 2025,
      emendas: makeEmendas(),
      favorecidos: makeFavorecidos(),
    });
    render(
      await EmendasPage({
        ...props,
        searchParams: Promise.resolve({ ano: "2025" }),
      }),
    );
    expect(loadMock).toHaveBeenCalledWith("cidade", 2025);
    expect(
      screen.getByText("Quanto de emendas federais chegou à cidade?"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Quanto a União diz ter pago?"),
    ).toBeInTheDocument();
  });

  it("ano sem pagamento: diz o ano e nunca mostra R$ 0", async () => {
    semProvedorMock.mockResolvedValue(true);
    // A consulta do ano vem vazia; a de todos os anos mostra que a cidade tem emendas.
    loadMock
      .mockResolvedValueOnce({
        portalSlug: "cidade",
        selectedYear: 2024,
        emendas: makeEmendas([]),
        favorecidos: null,
      })
      .mockResolvedValueOnce({
        portalSlug: "cidade",
        emendas: makeEmendas(),
        favorecidos: null,
      });
    const { container } = render(await EmendasPage(props));
    expect(
      screen.getByText(/Nenhuma emenda federal foi paga à cidade em 2024/),
    ).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/R\$\s*0,00/);
  });

  it("consulta principal falha: página neutra, sem 404", async () => {
    semProvedorMock.mockResolvedValue(true);
    loadMock.mockResolvedValue({
      portalSlug: "cidade",
      emendas: null,
      favorecidos: null,
    });
    render(await EmendasPage(props));
    expect(screen.getByText("pagina neutra")).toBeInTheDocument();
  });

  it("emendas sem nenhum valor recebido: mostra '—' com a causa, nunca R$ 0", async () => {
    semProvedorMock.mockResolvedValue(true);
    loadMock.mockResolvedValue({
      portalSlug: "cidade",
      emendas: makeEmendas([
        {
          ...emendaComRecebido,
          recebidoFavorecido: null,
          chegouComBaseNoRecebido: false,
        },
      ]),
      favorecidos: null,
    });
    render(await EmendasPage(props));
    expect(
      screen.getByText(/Nenhuma emenda aparece como recebida/),
    ).toBeInTheDocument();
  });

  const emendaSemPagamento = { ...emendaComRecebido, pagoEmenda: 0 };

  it("pago da União zero: troca a pergunta do segundo destaque e não mostra R$ 0 nem a nota de critérios", async () => {
    semProvedorMock.mockResolvedValue(true);
    loadMock.mockResolvedValue({
      portalSlug: "cidade",
      emendas: makeEmendas([emendaSemPagamento]),
      favorecidos: makeFavorecidos(),
    });

    render(await EmendasPage(props));

    expect(
      screen.getByText("A União já registrou pagamento?"),
    ).toBeInTheDocument();
    expect(screen.getByText("Ainda não")).toBeInTheDocument();
    expect(
      screen.getByText(
        "A União ainda não registrou pagamento nas emendas da lista. Isso não quer dizer que nada tenha chegado à Prefeitura.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText("Quanto a União diz ter pago?")).toBeNull();
    expect(
      screen.queryByText(
        "Recebido e pago usam critérios diferentes e não se somam.",
      ),
    ).toBeNull();
    expect(screen.getByTestId("emendas-destaque-pago").textContent).not.toMatch(
      /R\$\s?0/,
    );
  });

  it("pago maior que zero e recebido maior que zero: mantém a pergunta e mostra a nota de critérios", async () => {
    semProvedorMock.mockResolvedValue(true);
    loadMock.mockResolvedValue({
      portalSlug: "cidade",
      emendas: makeEmendas(),
      favorecidos: makeFavorecidos(),
    });

    render(await EmendasPage(props));

    expect(
      screen.getByText("Quanto a União diz ter pago?"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Recebido e pago usam critérios diferentes e não se somam.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText("Ainda não")).toBeNull();
  });

  it("pago maior que zero sem nenhum recebido: não mostra a nota de critérios", async () => {
    semProvedorMock.mockResolvedValue(true);
    loadMock.mockResolvedValue({
      portalSlug: "cidade",
      emendas: makeEmendas([
        {
          ...emendaComRecebido,
          recebidoFavorecido: 0,
          chegouComBaseNoRecebido: false,
        },
      ]),
      favorecidos: makeFavorecidos(),
    });

    render(await EmendasPage(props));

    expect(
      screen.getByText("Quanto a União diz ter pago?"),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(
        "Recebido e pago usam critérios diferentes e não se somam.",
      ),
    ).toBeNull();
  });
});
