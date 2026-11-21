import { beforeEach, describe, expect, it, vi } from "vitest";
import { makePncp, makeTce } from "./fixtures-tce";

const { getTceMock, getPncpMock, captureExceptionMock } = vi.hoisted(() => ({
  getTceMock: vi.fn(),
  getPncpMock: vi.fn(),
  captureExceptionMock: vi.fn(),
}));

vi.mock("@transparencia/db", () => ({
  getContratosLicitacoesTce: getTceMock,
  getComprasPncp: getPncpMock,
}));
vi.mock("@/posthog-server", () => ({
  getPostHogServer: () => ({ captureException: captureExceptionMock }),
}));
vi.mock("./loader", () => ({
  parseLicitacoesContext: () => ({ selectedYear: 2031 }),
}));

const { loadContratosTceData, LIMITE_LISTA_FONTE } = await import(
  "./loader-tce"
);

describe("loadContratosTceData", () => {
  beforeEach(() => {
    getTceMock.mockReset().mockResolvedValue(makeTce());
    getPncpMock.mockReset().mockResolvedValue(makePncp());
    captureExceptionMock.mockClear();
  });

  it("consulta as duas fontes com portal, ano e limite", async () => {
    const dados = await loadContratosTceData(" cidade ", {});
    const params = {
      portalSlug: "cidade",
      ano: 2031,
      limit: LIMITE_LISTA_FONTE,
    };
    expect(getTceMock).toHaveBeenCalledWith(params);
    expect(getPncpMock).toHaveBeenCalledWith(params);
    expect(dados.tce).not.toBeNull();
    expect(dados.pncp).not.toBeNull();
  });

  it("falha do TCE vira nulo (página neutra) e é registrada; o PNCP segue", async () => {
    const erro = new Error("falha");
    getTceMock.mockRejectedValue(erro);
    const dados = await loadContratosTceData("cidade", {});
    expect(dados.tce).toBeNull();
    expect(dados.pncp).not.toBeNull();
    expect(captureExceptionMock).toHaveBeenCalledWith(erro, undefined, {
      route: "licitacoes:tce",
    });
  });

  it("falha do PNCP vira nulo e o TCE segue", async () => {
    getPncpMock.mockRejectedValue(new Error("falha"));
    const dados = await loadContratosTceData("cidade", {});
    expect(dados.pncp).toBeNull();
    expect(dados.tce).not.toBeNull();
  });
});
