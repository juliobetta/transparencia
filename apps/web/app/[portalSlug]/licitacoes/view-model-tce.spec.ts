import { describe, expect, it } from "vitest";
import {
  contratoPessoaFisicaEmConferencia,
  makePncp,
  makeTce,
} from "./fixtures-tce";
import { buildContratosTceViewModel } from "./view-model-tce";

const base = { portalSlug: "cidade", selectedYear: 2031 };

describe("buildContratosTceViewModel", () => {
  it("sem contratos marcados: um só total", () => {
    const viewModel = buildContratosTceViewModel({
      ...base,
      tce: makeTce(),
      pncp: makePncp(),
    });
    expect(viewModel.doisTotais).toBe(false);
    expect(viewModel.semContratos).toBe(false);
  });

  it("com contrato marcado: dois totais lado a lado", () => {
    const tce = makeTce({
      contratos: [contratoPessoaFisicaEmConferencia],
      totais: {
        ...makeTce().totais,
        quantidadeValorAConferir: 1,
        pagoContrato: 5500,
        pagoContratoSemConferir: 500,
      },
    });
    const viewModel = buildContratosTceViewModel({
      ...base,
      tce,
      pncp: makePncp(),
    });
    expect(viewModel.doisTotais).toBe(true);
  });

  it("sem dado no ano e completude parcial", () => {
    const tce = makeTce({
      contratos: [],
      totais: { ...makeTce().totais, quantidadeContratos: 0 },
      completude: { ...makeTce().completude, parcial: true },
    });
    const viewModel = buildContratosTceViewModel({
      ...base,
      tce,
      pncp: makePncp(),
    });
    expect(viewModel.semContratos).toBe(true);
    expect(viewModel.semLicitacoes).toBe(true);
    expect(viewModel.completudeParcial).toBe(true);
  });

  it("PNCP: vazio sinaliza sem compras; falha (nulo) não sinaliza vazio", () => {
    expect(
      buildContratosTceViewModel({ ...base, tce: makeTce(), pncp: makePncp() })
        .semComprasPncp,
    ).toBe(true);
    const falhou = buildContratosTceViewModel({
      ...base,
      tce: makeTce(),
      pncp: null,
    });
    expect(falhou.pncp).toBeNull();
    expect(falhou.semComprasPncp).toBe(false);
  });
});
