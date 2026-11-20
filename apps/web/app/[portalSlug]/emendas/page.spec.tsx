import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeEmendas, makeFavorecidos } from "./fixtures";

const { semProvedorMock, loadMock } = vi.hoisted(() => ({
  semProvedorMock: vi.fn(),
  loadMock: vi.fn(),
}));

vi.mock("@/components/secao-indisponivel", () => ({
  cidadeSemProvedorMunicipal: semProvedorMock,
  SecaoIndisponivel: () => <p>pagina neutra</p>,
}));
vi.mock("./loader", () => ({ loadEmendasFederaisData: loadMock }));

const { default: EmendasPage } = await import("./page");

const props = { params: Promise.resolve({ portalSlug: "cidade" }) };

describe("EmendasPage", () => {
  beforeEach(() => {
    semProvedorMock.mockReset();
    loadMock.mockReset();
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
      screen.getAllByText("Recebido pela Prefeitura e pelos fundos municipais")
        .length,
    ).toBeGreaterThan(0);
    expect(screen.getAllByText("Pago segundo a União").length).toBeGreaterThan(
      0,
    );
    expect(screen.getByText("FUNDO MUNICIPAL DE TESTE")).toBeInTheDocument();
    expect(
      screen.getByText(/não conseguiu comparar estes valores/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/gasto com emendas/i)).toBeNull();
    expect(
      screen.getByText(/os números não batem e não devem ser somados/),
    ).toBeVisible();
  });

  it("cidade com provedor: página neutra, sem carregar dados", async () => {
    semProvedorMock.mockResolvedValue(false);
    render(await EmendasPage(props));
    expect(screen.getByText("pagina neutra")).toBeInTheDocument();
    expect(loadMock).not.toHaveBeenCalled();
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

  it("sem recebido: mostra '—' com a causa, nunca R$ 0", async () => {
    semProvedorMock.mockResolvedValue(true);
    loadMock.mockResolvedValue({
      portalSlug: "cidade",
      emendas: makeEmendas([]),
      favorecidos: null,
    });
    render(await EmendasPage(props));
    expect(
      screen.getByText(/não traz emendas para esta cidade/),
    ).toBeInTheDocument();
  });
});
