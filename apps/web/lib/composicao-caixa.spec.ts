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

  it("todo o caixa vinculado com ruído de ponto flutuante não vira 'superam' nem passa de 100%", () => {
    const c = composicaoDoCaixa(0.3, -1e-9, 0.1 + 0.2 + 1e-9);
    expect(c.fraseVinculadosSuperam).toBeNull();
    expect(c.percentualLivres).toBe(0);
    expect(c.percentualVinculados).toBe(100);
  });

  it("vinculados negativos com livres positivos: frase neutra e sem percentuais", () => {
    const c = composicaoDoCaixa(100, 120, -20);
    expect(c.percentualLivres).toBeNull();
    expect(c.percentualVinculados).toBeNull();
    expect(c.fraseVinculadosSuperam).toMatch(
      /^Os valores enviados ao Tesouro não permitem calcular a divisão do caixa/,
    );
  });

  it("caixa zerado com vinculados positivos: frase em vez de 0% e 0%", () => {
    const c = composicaoDoCaixa(0, 0, 50);
    expect(c.percentualVinculados).toBeNull();
    expect(c.fraseVinculadosSuperam).toMatch(
      /^Os recursos com destino obrigatório/,
    );
    const d = composicaoDoCaixa(-10, 0, 0);
    expect(d.fraseVinculadosSuperam).not.toBeNull();
  });
});
