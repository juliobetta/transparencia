import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupFixtures,
  createFixturePortalSlug,
  seedAnoRecente,
  seedDividaRgf,
} from "../../../tests/fixtures/seed";
import { getRgfDividaPorAno } from "../divida-metrics";

const PORTAL = createFixturePortalSlug();
const OUTRO_PORTAL = createFixturePortalSlug();

afterEach(async () => {
  await cleanupFixtures(PORTAL);
  await cleanupFixtures(OUTRO_PORTAL);
});

describe("divida-metrics", () => {
  it("devolve o último período do ano com o limite derivado e a base legal do seed", async () => {
    await seedDividaRgf({
      portalSlug: PORTAL,
      ano: 2024,
      periodo: 2,
      dividaConsolidadaLiquida: 10,
      statusDivida: "abaixo_do_alerta",
    });
    await seedDividaRgf({
      portalSlug: PORTAL,
      ano: 2024,
      periodo: 3,
      dividaConsolidada: 150,
      deducoesDividaConsolidada: 90,
      dividaConsolidadaLiquida: 60,
      receitaCorrenteLiquidaAjustada: 100,
      limitePercentualReceita: 120,
      alertaPercentualDoLimite: 90,
      limiteDividaReais: 120,
      percentualDoLimite: 50,
      statusDivida: "abaixo_do_alerta",
    });

    const porAno = await getRgfDividaPorAno({
      years: [2024],
      portalSlug: PORTAL,
    });
    const ano = porAno.get(2024);

    expect(ano?.rgf).toMatchObject({
      periodicidade: "quadrimestral",
      periodo: 3,
      origemAnexo: "divida_consolidada",
      dividaConsolidadaLiquida: 60,
      limiteDividaReais: 120,
      percentualDoLimite: 50,
      motivoDadoAConferir: null,
      statusDivida: "abaixo_do_alerta",
    });
    expect(ano?.baseLegalLimite?.baseLegal).toContain("Res. SF 40/2001");
    expect(ano?.baseLegalLimite?.urlBaseLegal).toMatch(/^https:\/\//);
    expect(ano?.baseLegalAlerta?.baseLegal).toContain("59");
  });

  it("devolve rgf nulo, nunca um veredito, quando o ano não tem dívida publicada", async () => {
    const porAno = await getRgfDividaPorAno({
      years: [2024],
      portalSlug: PORTAL,
    });

    expect(porAno.get(2024)?.rgf).toBeNull();
  });

  it("preserva a dívida líquida negativa sem percentual do limite", async () => {
    await seedDividaRgf({
      portalSlug: PORTAL,
      ano: 2024,
      periodo: 1,
      dividaConsolidadaLiquida: -50,
      receitaCorrenteLiquidaAjustada: 100,
      limiteDividaReais: 120,
      statusDivida: "divida_liquida_negativa",
    });

    const rgf = (
      await getRgfDividaPorAno({ years: [2024], portalSlug: PORTAL })
    ).get(2024)?.rgf;

    expect(rgf?.dividaConsolidadaLiquida).toBe(-50);
    expect(rgf?.percentualDoLimite).toBeNull();
    expect(rgf?.statusDivida).toBe("divida_liquida_negativa");
  });

  it("entrega o motivo quando o período é a conferir", async () => {
    await seedDividaRgf({
      portalSlug: PORTAL,
      ano: 2023,
      periodo: 2,
      dividaConsolidadaLiquida: 900,
      receitaCorrenteLiquidaAjustada: 149,
      motivoDadoAConferir: "receita_destoa_dos_vizinhos",
      statusDivida: "dado_a_conferir",
    });

    const rgf = (
      await getRgfDividaPorAno({ years: [2023], portalSlug: PORTAL })
    ).get(2023)?.rgf;

    expect(rgf?.statusDivida).toBe("dado_a_conferir");
    expect(rgf?.motivoDadoAConferir).toBe("receita_destoa_dos_vizinhos");
  });

  it("não cruza a dívida entre portais", async () => {
    await seedDividaRgf({
      portalSlug: OUTRO_PORTAL,
      ano: 2024,
      periodo: 3,
      dividaConsolidadaLiquida: 999,
      statusDivida: "acima_do_limite",
    });

    const porAno = await getRgfDividaPorAno({
      years: [2024],
      portalSlug: PORTAL,
    });

    expect(porAno.get(2024)?.rgf).toBeNull();
  });

  it("aceita lista de anos vazia ou portal vazio", async () => {
    expect(
      (await getRgfDividaPorAno({ years: [], portalSlug: PORTAL })).size,
    ).toBe(0);
    expect(
      (await getRgfDividaPorAno({ years: [2024], portalSlug: "" })).size,
    ).toBe(0);
  });

  it("oculta o ano marcado dado_a_conferir anterior ao recente e mantém o recente e o ano limpo", async () => {
    await seedAnoRecente(PORTAL, 2025);
    await seedDividaRgf({
      portalSlug: PORTAL,
      ano: 2024,
      periodo: 1,
      dividaConsolidadaLiquida: 10,
      motivoDadoAConferir: "receita_destoa_dos_vizinhos",
      statusDivida: "dado_a_conferir",
    });
    await seedDividaRgf({
      portalSlug: PORTAL,
      ano: 2025,
      periodo: 1,
      dividaConsolidadaLiquida: 10,
      motivoDadoAConferir: "receita_destoa_dos_vizinhos",
      statusDivida: "dado_a_conferir",
    });
    await seedDividaRgf({
      portalSlug: PORTAL,
      ano: 2023,
      periodo: 1,
      dividaConsolidadaLiquida: 10,
      statusDivida: "abaixo_do_alerta",
    });

    const porAno = await getRgfDividaPorAno({
      years: [2023, 2024, 2025],
      portalSlug: PORTAL,
    });

    expect(porAno.get(2024)?.rgf).toMatchObject({
      ocultoPorAnoAnterior: true,
      motivoOcultacao: "valores_inconsistentes_entre_si",
    });
    expect(porAno.get(2025)?.rgf?.ocultoPorAnoAnterior).toBe(false);
    expect(porAno.get(2023)?.rgf?.ocultoPorAnoAnterior).toBe(false);
  });
});
