import { describe, expect, it } from "vitest";
import { composicaoDoCaixa } from "./composicao-caixa";

describe("composicaoDoCaixa", () => {
  it("composição normal: percentuais que somam o total, sem frase", () => {
    const c = composicaoDoCaixa(100, 30, 70);
    expect(c.percentualLivres).toBe(30);
    expect(c.percentualVinculados).toBe(70);
    expect(c.fraseVinculadosSuperam).toBeNull();
  });

  it("livres -35 mi, vinculados 48 mi e total 13 mi: sem percentuais e com a frase dos três valores", () => {
    const c = composicaoDoCaixa(13_000_000, -35_000_000, 48_000_000);
    expect(c.percentualLivres).toBeNull();
    expect(c.percentualVinculados).toBeNull();
    expect(c.fraseVinculadosSuperam).toMatch(
      /^Os recursos com destino obrigatório \(.*48.*\) superam o dinheiro em caixa \(.*13.*\)\. Por isso o que sobra de uso livre aparece negativo \(.*35.*\)\.$/,
    );
  });

  it("vinculados exatamente igual ao total e livres zero é proporcional", () => {
    const c = composicaoDoCaixa(100, 0, 100);
    expect([c.percentualLivres, c.percentualVinculados]).toEqual([0, 100]);
  });

  it("caixa zero ou negativo não calcula percentual", () => {
    expect(composicaoDoCaixa(0, 0, 0).percentualLivres).toBe(0);
  });
});
