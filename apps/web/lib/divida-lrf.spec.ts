import { describe, expect, it } from "vitest";
import {
  type LrfDividaEntrada,
  montarSecaoDivida,
  TEXTOS_DIVIDA,
} from "./divida-lrf";

const divida = (parcial: Partial<LrfDividaEntrada> = {}): LrfDividaEntrada => ({
  ano: 2031,
  periodo: 2,
  periodicidade: "quadrimestral",
  origemAnexo: "divida_consolidada",
  dividaConsolidada: 150_000_000,
  deducoesDividaConsolidada: 90_000_000,
  dividaConsolidadaLiquida: 60_000_000,
  percentualDividaLiquidaReceita: 60,
  limiteDividaReais: 120_000_000,
  limitePercentualReceita: 120,
  alertaPercentualDoLimite: 90,
  percentualDoLimite: 50,
  statusDivida: "abaixo_do_alerta",
  baseLegalLimite: {
    baseLegal: "Res. SF 40/2001 art. 3º II",
    urlBaseLegal: "https://exemplo.gov.br/resolucao-40",
  },
  ...parcial,
});

describe("montarSecaoDivida", () => {
  it("abaixo do alerta: percentual do limite como manchete, régua com a base legal e o cálculo explicado", () => {
    const secao = montarSecaoDivida(divida());
    expect(secao?.estado).toBe("barra");
    expect(secao?.emAlerta).toBe(false);
    expect(secao?.manchete).toBe("50,00% do limite legal");
    expect(secao?.linhaReais).toMatch(
      /^Dívida líquida de .* no fim do 2º quadrimestre de 2031$/,
    );
    expect(secao?.medidor).toMatchObject({
      rotuloAplicado: "Dívida",
      barraPercentual: 50,
      tracoLimitePercentual: 100,
      emAlerta: false,
      baseLegal: "Res. SF 40/2001 art. 3º II",
      urlBaseLegal: "https://exemplo.gov.br/resolucao-40",
    });
    expect(secao?.notaPercentual).toBe(TEXTOS_DIVIDA.notaPercentual);
    expect(secao?.notaPercentual).toMatch(/calculado por nós/);
  });

  it("perto e acima do limite entram em alerta, citam a lei e não acusam", () => {
    const perto = montarSecaoDivida(
      divida({ statusDivida: "perto_do_limite", percentualDoLimite: 95 }),
    );
    const acima = montarSecaoDivida(
      divida({ statusDivida: "acima_do_limite", percentualDoLimite: 110 }),
    );
    expect(perto?.emAlerta).toBe(true);
    expect(perto?.manchete).toBe("Perto do limite: 95,00% do limite legal.");
    expect(perto?.links[0]?.texto).toMatch(/art\. 59/);
    expect(acima?.emAlerta).toBe(true);
    expect(acima?.manchete).toBe("Acima do limite legal: 110,00% do limite.");
    expect(acima?.medidor?.barraPercentual).toBe(100);
    expect(acima?.notas).toContain(TEXTOS_DIVIDA.notaAcima);
    expect(acima?.links[0]?.texto).toMatch(/art\. 31/);
    expect(JSON.stringify([perto, acima])).not.toMatch(/descumpr|irregular/i);
  });

  it("credor líquido: valor positivo sem sinal de menos, sem barra e sem percentual do limite", () => {
    const secao = montarSecaoDivida(
      divida({
        statusDivida: "divida_liquida_negativa",
        dividaConsolidadaLiquida: -53_000_000,
        percentualDoLimite: null,
      }),
    );
    expect(secao?.estado).toBe("credor");
    expect(secao?.manchete).toMatch(/a mais do que devia$/);
    expect(secao?.manchete).not.toMatch(/-|−|%/);
    expect(secao?.linhaReais).toBe(TEXTOS_DIVIDA.notaCredor);
    expect(secao?.medidor).toBeNull();
    expect(secao?.emAlerta).toBe(false);
  });

  it("dado a conferir: valor oficial sem barra, sem veredito e com o aviso", () => {
    const secao = montarSecaoDivida(
      divida({ statusDivida: "dado_a_conferir", percentualDoLimite: null }),
    );
    expect(secao?.estado).toBe("dado_a_conferir");
    expect(secao?.medidor).toBeNull();
    expect(secao?.emAlerta).toBe(false);
    expect(secao?.notas[0]).toBe(TEXTOS_DIVIDA.notaDadoAConferir);
    expect(secao?.manchete).not.toMatch(/limite|dentro/i);
    expect(secao?.detalhes?.percentualReceitaTexto).toBeNull();
  });

  it("sem dívida, sem limite cadastrado ou sem percentual, não há seção", () => {
    expect(montarSecaoDivida(null)).toBeNull();
    expect(montarSecaoDivida(undefined)).toBeNull();
    expect(
      montarSecaoDivida(divida({ statusDivida: "sem_limite_cadastrado" })),
    ).toBeNull();
    expect(montarSecaoDivida(divida({ percentualDoLimite: null }))).toBeNull();
  });

  it("detalhes só no Anexo 02; o simplificado mostra o número e o limite, sem composição", () => {
    const completa = montarSecaoDivida(divida());
    expect(completa?.detalhes?.linhas.map((linha) => linha.rotulo)).toEqual([
      "Dívida consolidada",
      "Dinheiro em caixa e valores a receber",
      "Dívida consolidada líquida",
    ]);
    expect(completa?.detalhes?.explicacao).toMatch(
      /dívida menos o dinheiro e os valores a receber/,
    );
    expect(completa?.detalhes?.linkDefinicao?.url).toBe(
      "https://exemplo.gov.br/resolucao-40",
    );
    const simplificada = montarSecaoDivida(
      divida({ origemAnexo: "simplificado", periodicidade: "semestral" }),
    );
    expect(simplificada?.detalhes).toBeNull();
    expect(simplificada?.notas).toEqual([
      TEXTOS_DIVIDA.notaSemestral,
      TEXTOS_DIVIDA.notaSimplificado,
    ]);
    expect(JSON.stringify(simplificada)).not.toMatch(
      /Anexo 06|RGF Simplificado/,
    );
  });

  it("sem link da base legal no seed, mostra só o nome da norma", () => {
    const secao = montarSecaoDivida(
      divida({ baseLegalLimite: { baseLegal: null, urlBaseLegal: null } }),
    );
    expect(secao?.medidor?.baseLegal).toBe(
      TEXTOS_DIVIDA.baseLegalLimiteFallback,
    );
    expect(secao?.medidor?.urlBaseLegal).toBeNull();
  });
});
