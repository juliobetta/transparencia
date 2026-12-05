import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makePncp, makeTce } from "./fixtures-tce";

const { semProvedorMock, loadTceMock, loadLicitacoesMock } = vi.hoisted(() => ({
  semProvedorMock: vi.fn(),
  loadTceMock: vi.fn(),
  loadLicitacoesMock: vi.fn(),
}));

vi.mock("@/components/secao-indisponivel", () => ({
  cidadeSemProvedorMunicipal: semProvedorMock,
  SecaoIndisponivel: () => <p>pagina neutra</p>,
}));
vi.mock("./loader-tce", () => ({ loadContratosTceData: loadTceMock }));
vi.mock("./loader", () => ({ loadLicitacoesData: loadLicitacoesMock }));

const { default: LicitacoesPage } = await import("./page");

const props = {
  params: Promise.resolve({ portalSlug: "cidade" }),
  searchParams: Promise.resolve({}),
};

describe("LicitacoesPage sem provedor municipal", () => {
  beforeEach(() => {
    semProvedorMock.mockReset();
    loadTceMock.mockReset();
    loadLicitacoesMock.mockReset();
  });

  it("cidade sem provedor: renderiza a seção do TCE e do PNCP, sem tocar o fluxo municipal", async () => {
    semProvedorMock.mockResolvedValue(true);
    loadTceMock.mockResolvedValue({
      portalSlug: "cidade",
      selectedYear: 2031,
      tce: makeTce(),
      pncp: makePncp(),
    });
    render(await LicitacoesPage(props));
    expect(
      screen.getByRole("heading", { name: "Licitações e Contratos" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /\(PNCP\)/ }),
    ).toBeInTheDocument();
    expect(loadLicitacoesMock).not.toHaveBeenCalled();
  });

  it("consulta do TCE falha: página neutra, sem 404", async () => {
    semProvedorMock.mockResolvedValue(true);
    loadTceMock.mockResolvedValue({
      portalSlug: "cidade",
      selectedYear: 2031,
      tce: null,
      pncp: null,
    });
    render(await LicitacoesPage(props));
    expect(screen.getByText("pagina neutra")).toBeInTheDocument();
  });

  it("cidade com provedor municipal: segue o fluxo atual, sem consultar o TCE", async () => {
    semProvedorMock.mockResolvedValue(false);
    loadLicitacoesMock.mockRejectedValue(new Error("fluxo atual"));
    await expect(LicitacoesPage(props)).rejects.toThrow("fluxo atual");
    expect(loadLicitacoesMock).toHaveBeenCalledOnce();
    expect(loadTceMock).not.toHaveBeenCalled();
  });
});
