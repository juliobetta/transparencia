import { describe, expect, it } from "vitest";
import { TEXTOS_PERIODO_OCULTO } from "./dado-a-conferir";
import {
  formatarPercentualDoLimite,
  type LrfDividaEntrada,
  montarSecaoDivida,
  TEXTOS_DIVIDA,
} from "./divida-lrf";
import { juntarSegmentos } from "./situacao-cidade";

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
    expect(juntarSegmentos(secao?.linhaReais ?? [])).toMatch(
      /^A Prefeitura devia .*, já descontados o caixa e os valores a receber, no fim do 2º quadrimestre de 2031\.$/,
    );
    expect(secao?.linhaReais?.filter((segmento) => segmento.destaque)).toEqual([
      { texto: "R$ 60,0 mi", destaque: true },
    ]);
    expect(secao?.medidor).toMatchObject({
      rotuloAplicado: "Dívida",
      rotuloLimite: "Limite",
      limiteTexto: "dívida de até 120% da receita",
      barraPercentual: 50,
      tracoLimitePercentual: 100,
      emAlerta: false,
      baseLegal: "Res. SF 40/2001 art. 3º II",
      urlBaseLegal: "https://exemplo.gov.br/resolucao-40",
    });
    expect(secao?.notaPercentual).toBe(TEXTOS_DIVIDA.notaPercentual);
    expect(secao?.notaPercentual).toMatch(/cálculo nosso/);
  });

  it("perto e acima do limite entram em alerta, citam a lei e não acusam", () => {
    const perto = montarSecaoDivida(
      divida({ statusDivida: "perto_do_limite", percentualDoLimite: 95 }),
    );
    const acima = montarSecaoDivida(
      divida({ statusDivida: "acima_do_limite", percentualDoLimite: 110 }),
    );
    expect(perto?.emAlerta).toBe(true);
    expect(perto?.manchete).toBe(
      "Perto do limite: 95,00% do que a lei permite.",
    );
    expect(perto?.links[0]?.texto).toMatch(/^O que a lei diz: .*art\. 59/);
    expect(acima?.emAlerta).toBe(true);
    expect(acima?.manchete).toBe("Acima do limite legal: 110,00% do limite.");
    expect(acima?.medidor?.barraPercentual).toBe(100);
    expect(acima?.notas).toContain(TEXTOS_DIVIDA.notaAcima);
    expect(acima?.links[0]?.texto).toMatch(/^O que a lei diz: .*art\. 31/);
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
    expect(juntarSegmentos(secao?.linhaReais ?? [])).toBe(
      "No fim do 2º quadrimestre de 2031, a Prefeitura tinha em caixa e a receber mais do que devia.",
    );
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

  it("período marcado de ano anterior ao recente não mostra número nem detalhes, só o motivo", () => {
    const secao = montarSecaoDivida(
      divida({
        statusDivida: "dado_a_conferir",
        percentualDoLimite: null,
        ocultoPorAnoAnterior: true,
      }),
    );
    expect(secao?.estado).toBe("oculto_por_ano_anterior");
    expect(secao?.manchete).toBe(TEXTOS_PERIODO_OCULTO.manchete);
    expect(secao?.manchete).not.toMatch(/R\$/);
    expect(secao?.linhaReais).toBeNull();
    expect(secao?.detalhes).toBeNull();
    expect(secao?.medidor).toBeNull();
    expect(secao?.emAlerta).toBe(false);
    expect(secao?.notas).toEqual([TEXTOS_PERIODO_OCULTO.motivo]);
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
      TEXTOS_DIVIDA.baseLegalLimiteFallback.texto,
    );
    expect(secao?.medidor?.urlBaseLegal).toBe(
      TEXTOS_DIVIDA.baseLegalLimiteFallback.url,
    );
    expect(secao?.detalhes?.linkDefinicao.url).toBe(
      TEXTOS_DIVIDA.baseLegalLimiteFallback.url,
    );
  });

  it("nunca mostra o nome da base legal sem o link oficial", () => {
    const semUrl = montarSecaoDivida(
      divida({
        baseLegalLimite: { baseLegal: "Norma do seed", urlBaseLegal: null },
      }),
    );
    expect(semUrl?.medidor?.urlBaseLegal).toBeTruthy();
    expect(semUrl?.medidor?.baseLegal).toBe(
      TEXTOS_DIVIDA.baseLegalLimiteFallback.texto,
    );
  });

  it("dado a conferir com valor negativo usa a frase do credor, nunca o sinal de menos", () => {
    const negativo = montarSecaoDivida(
      divida({
        statusDivida: "dado_a_conferir",
        percentualDoLimite: null,
        dividaConsolidadaLiquida: -7_000_000,
      }),
    );
    const positivo = montarSecaoDivida(
      divida({ statusDivida: "dado_a_conferir", percentualDoLimite: null }),
    );
    expect(negativo?.manchete).toMatch(/a mais do que devia$/);
    expect(negativo?.manchete).not.toMatch(/-|−/);
    expect(positivo?.manchete).toBe("R$ 60,0 mi");
    expect(juntarSegmentos(positivo?.linhaReais ?? [])).toBe(
      "Valor informado pela Prefeitura ao Tesouro no fim do 2º quadrimestre de 2031.",
    );
  });

  it("perto de um corte que o valor já passou, mostra casas a mais para não parecer igual ao corte", () => {
    const acima = montarSecaoDivida(
      divida({ statusDivida: "acima_do_limite", percentualDoLimite: 100.004 }),
    );
    expect(acima?.manchete).toBe("Acima do limite legal: 100,004% do limite.");
    expect(acima?.medidor?.aplicadoTexto).toBe("100,004% do limite");
    const perto = montarSecaoDivida(
      divida({ statusDivida: "perto_do_limite", percentualDoLimite: 90.003 }),
    );
    expect(perto?.manchete).toBe(
      "Perto do limite: 90,003% do que a lei permite.",
    );
  });
});

describe("formatarPercentualDoLimite", () => {
  it("usa 2 casas longe dos cortes e quando o valor é exatamente o corte", () => {
    expect(formatarPercentualDoLimite(50, [100, 90])).toBe("50,00%");
    expect(formatarPercentualDoLimite(100, [100, 90])).toBe("100,00%");
    expect(formatarPercentualDoLimite(95, [100, 90, null])).toBe("95,00%");
  });

  it("acrescenta casas até a diferença para o corte aparecer", () => {
    expect(formatarPercentualDoLimite(100.004, [100])).toBe("100,004%");
    expect(formatarPercentualDoLimite(100.0004, [100])).toBe("100,0004%");
    expect(formatarPercentualDoLimite(89.9996, [90])).toBe("89,9996%");
  });
});
