import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeCompra, makePncp, makeTce } from "./fixtures-tce";

const {
  getTceMock,
  getPncpMock,
  getPrimeiroAnoMock,
  getOpcoesMock,
  captureExceptionMock,
} = vi.hoisted(() => ({
  getTceMock: vi.fn(),
  getPncpMock: vi.fn(),
  getPrimeiroAnoMock: vi.fn(),
  getOpcoesMock: vi.fn(),
  captureExceptionMock: vi.fn(),
}));

vi.mock("@transparencia/db", () => ({
  getContratosLicitacoesTce: getTceMock,
  getComprasPncp: getPncpMock,
  getPrimeiroAnoComprasPncp: getPrimeiroAnoMock,
  getOpcoesFiltroComprasPncp: getOpcoesMock,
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
    getPrimeiroAnoMock.mockReset().mockResolvedValue(2024);
    getOpcoesMock
      .mockReset()
      .mockResolvedValue({ modalidades: ["dispensa"], situacoes: [] });
    captureExceptionMock.mockClear();
  });

  it("consulta o TCE com o limite e o PNCP com a primeira página de 25", async () => {
    const dados = await loadContratosTceData(" cidade ", {});
    expect(getTceMock).toHaveBeenCalledWith({
      portalSlug: "cidade",
      ano: 2031,
      limit: LIMITE_LISTA_FONTE,
    });
    expect(getPncpMock).toHaveBeenCalledWith(
      expect.objectContaining({
        portalSlug: "cidade",
        ano: 2031,
        limit: 25,
        offset: 0,
      }),
    );
    expect(dados.tce).not.toBeNull();
    expect(dados.pncp).not.toBeNull();
    expect(dados.primeiroAnoPncp).toBe(2024);
    expect(dados.opcoesFiltroPncp.modalidades).toEqual(["dispensa"]);
  });

  it("passa a página e os filtros da URL para a consulta do PNCP", async () => {
    const dados = await loadContratosTceData("cidade", {
      q: "merenda",
      modalidade: "dispensa",
      valorMin: "100",
      pagina: "3",
    });
    expect(getPncpMock).toHaveBeenCalledWith(
      expect.objectContaining({
        busca: "merenda",
        modalidade: "dispensa",
        valorMinimo: 100,
        offset: 50,
      }),
    );
    expect(dados.filtrosPncp.pagina).toBe(3);
  });

  it("busca a compra do deep link pelo número de controle, sem ano", async () => {
    const compra = makeCompra();
    getPncpMock.mockResolvedValue(makePncp({ compras: [compra] }));
    const dados = await loadContratosTceData("cidade", { compra: " c-9 " });
    expect(getPncpMock).toHaveBeenCalledWith({
      portalSlug: "cidade",
      numeroControlePncp: "c-9",
      limit: 1,
    });
    expect(dados.compraEmDestaque).toEqual(compra);
  });

  it("sem ?compra= não faz a consulta extra", async () => {
    const dados = await loadContratosTceData("cidade", {});
    expect(getPncpMock).toHaveBeenCalledTimes(1);
    expect(dados.compraEmDestaque).toBeNull();
  });

  it("página além do fim: reconsulta a última página em vez de devolver lista vazia", async () => {
    const totais = {
      quantidadeCompras: 60,
      valorEstimado: 1,
      valorHomologado: 0,
    };
    getPncpMock
      .mockResolvedValueOnce(makePncp({ compras: [], totais }))
      .mockResolvedValueOnce(makePncp({ compras: [makeCompra()], totais }));
    const dados = await loadContratosTceData("cidade", { pagina: "99" });
    expect(getPncpMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ offset: 50, limit: 25 }),
    );
    expect(dados.filtrosPncp.pagina).toBe(3);
    expect(dados.pncp?.compras).toHaveLength(1);
  });

  it("sem compras no conjunto (total zero) não reconsulta", async () => {
    getPncpMock.mockResolvedValue(makePncp());
    await loadContratosTceData("cidade", { pagina: "99" });
    expect(getPncpMock).toHaveBeenCalledTimes(1);
  });

  it("?compra= que não existe marca compraNaoEncontrada", async () => {
    getPncpMock.mockResolvedValue(makePncp());
    const dados = await loadContratosTceData("cidade", {
      compra: "inexistente",
    });
    expect(dados.compraNaoEncontrada).toBe(true);
    expect(dados.compraEmDestaque).toBeNull();
  });

  it("?compra= achada ou ausente não marca compraNaoEncontrada", async () => {
    getPncpMock.mockResolvedValue(makePncp({ compras: [makeCompra()] }));
    expect(
      (await loadContratosTceData("cidade", { compra: "c-1" }))
        .compraNaoEncontrada,
    ).toBe(false);
    expect((await loadContratosTceData("cidade", {})).compraNaoEncontrada).toBe(
      false,
    );
  });

  it("falha das consultas auxiliares não derruba a página", async () => {
    getPrimeiroAnoMock.mockRejectedValue(new Error("falha"));
    getOpcoesMock.mockRejectedValue(new Error("falha"));
    const dados = await loadContratosTceData("cidade", {});
    expect(dados.primeiroAnoPncp).toBeNull();
    expect(dados.opcoesFiltroPncp).toEqual({ modalidades: [], situacoes: [] });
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
