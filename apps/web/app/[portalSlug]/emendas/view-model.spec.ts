import { describe, expect, it } from "vitest";
import { emendaMultipla, makeEmendas, makeFavorecidos } from "./fixtures";
import { buildEmendasFederaisViewModel } from "./view-model";

const base = { portalSlug: "cidade" };

describe("buildEmendasFederaisViewModel", () => {
  it("agrupa os fornecedores por emenda e traduz os códigos em rótulos", () => {
    const viewModel = buildEmendasFederaisViewModel({
      ...base,
      emendas: makeEmendas(),
      favorecidos: makeFavorecidos(),
    });
    const [primeira, segunda] = viewModel.linhas;
    expect(primeira.tipoRotulo).toBe("Individual, transferência especial");
    expect(primeira.fornecedores).toHaveLength(2);
    expect(segunda.fornecedores).toEqual([]);
    expect(viewModel.semRecebido).toBe(false);
  });

  it("empresário individual sem nome vira o rótulo da categoria, nunca vazio", () => {
    const viewModel = buildEmendasFederaisViewModel({
      ...base,
      emendas: makeEmendas(),
      favorecidos: makeFavorecidos(),
    });
    expect(viewModel.linhas[0].fornecedores.map((f) => f.nomeExibicao)).toEqual(
      ["EMPRESA X LTDA", "Empresário individual"],
    );
  });

  it("só emenda de vários municípios: não diz que chegou", () => {
    const viewModel = buildEmendasFederaisViewModel({
      ...base,
      emendas: makeEmendas([emendaMultipla]),
      favorecidos: null,
    });
    expect(viewModel.semRecebido).toBe(true);
    expect(viewModel.entesMunicipais).toEqual([]);
  });

  it("sem emendas", () => {
    const viewModel = buildEmendasFederaisViewModel({
      ...base,
      emendas: makeEmendas([]),
      favorecidos: null,
    });
    expect(viewModel.semEmendas).toBe(true);
  });
});
