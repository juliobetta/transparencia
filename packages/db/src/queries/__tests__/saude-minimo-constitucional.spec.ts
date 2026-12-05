import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupFixtures,
  createFixturePortalSlug,
  seedAnoRecente,
  seedSaudeMinimo,
} from "../../../tests/fixtures/seed";
import { getSaudeMinimoConstitucional } from "../saude-minimo-constitucional";

const PORTAL_A = createFixturePortalSlug();
const PORTAL_B = createFixturePortalSlug();

afterEach(async () => {
  await Promise.all([cleanupFixtures(PORTAL_A), cleanupFixtures(PORTAL_B)]);
});

describe("getSaudeMinimoConstitucional", () => {
  it("compara o ano encerrado com o mínimo em pontos percentuais", async () => {
    await seedSaudeMinimo([
      {
        portalSlug: PORTAL_A,
        ano: 2023,
        percentualAplicadoSaude: 14.2,
        minimoAplicacaoSaudePercentual: 15,
        cumpreMinimo: false,
      },
      {
        portalSlug: PORTAL_A,
        ano: 2024,
        percentualAplicadoSaude: 21.4,
        minimoAplicacaoSaudePercentual: 15,
        cumpreMinimo: true,
        coletadoEm: "2026-11-01T10:00:00Z",
      },
    ]);

    const resultado = await getSaudeMinimoConstitucional({
      portalSlug: PORTAL_A,
      ano: 2024,
    });

    expect(resultado.minimo).toMatchObject({
      limite: 15,
      percentualAplicado: 21.4,
      resultado: "cumpriu",
    });
    expect(resultado.atual?.coletadoEm).toBe("2026-11-01T10:00:00.000Z");
    expect(resultado.serie.map((item) => item.ano)).toEqual([2023, 2024]);
    expect([resultado.anoInicial, resultado.anoFinal]).toEqual([2023, 2024]);
  });

  it("sinaliza transferências do SUS acima da despesa total só quando o 3.1 passa de 100%, sem alterar o valor", async () => {
    await seedSaudeMinimo([
      { portalSlug: PORTAL_A, ano: 2022, percentualTransferenciasSaude: 100 },
      { portalSlug: PORTAL_A, ano: 2023, percentualTransferenciasSaude: 125.2 },
      { portalSlug: PORTAL_A, ano: 2024, percentualTransferenciasSaude: null },
    ]);

    const anoDe = async (ano: number) =>
      (await getSaudeMinimoConstitucional({ portalSlug: PORTAL_A, ano })).atual;

    expect(await anoDe(2023)).toMatchObject({
      percentualTransferenciasSaude: 125.2,
      transferenciasSaudeAcimaDaDespesaTotal: true,
    });
    expect((await anoDe(2022))?.transferenciasSaudeAcimaDaDespesaTotal).toBe(
      false,
    );
    expect((await anoDe(2024))?.transferenciasSaudeAcimaDaDespesaTotal).toBe(
      false,
    );
  });

  it("marca abaixo do mínimo sem tratar como zero", async () => {
    await seedSaudeMinimo({
      portalSlug: PORTAL_A,
      ano: 2023,
      percentualAplicadoSaude: 14.2,
      minimoAplicacaoSaudePercentual: 15,
      cumpreMinimo: false,
    });

    const { minimo } = await getSaudeMinimoConstitucional({
      portalSlug: PORTAL_A,
      ano: 2023,
    });

    expect(minimo.resultado).toBe("abaixo");
  });

  it("não compara o ano parcial com o mínimo, mesmo acima de 100%", async () => {
    await seedSaudeMinimo({
      portalSlug: PORTAL_A,
      ano: 2026,
      periodo: 3,
      situacao: "parcial",
      percentualAplicadoSaude: 121.91,
      minimoAplicacaoSaudePercentual: 15,
      cumpreMinimo: null,
    });

    const resultado = await getSaudeMinimoConstitucional({
      portalSlug: PORTAL_A,
      ano: 2026,
    });

    expect(resultado.minimo.resultado).toBe("parcial");
    expect(resultado.atual?.situacao).toBe("parcial");
    expect(resultado.serie).toEqual([]);
  });

  it("ano parcial com aplicado zerado e 3.1 absurdo vira dados_incompletos e anula os números do ano", async () => {
    await seedSaudeMinimo({
      portalSlug: PORTAL_A,
      ano: 2026,
      periodo: 4,
      situacao: "parcial",
      transmissaoIncompleta: true,
      percentualAplicadoSaude: 0,
      despesaSaudePorHabitante: 9.07,
      percentualTransferenciasSaude: 7673.15,
      minimoAplicacaoSaudePercentual: 15,
      cumpreMinimo: null,
    });

    const resultado = await getSaudeMinimoConstitucional({
      portalSlug: PORTAL_A,
      ano: 2026,
    });

    expect(resultado.minimo.resultado).toBe("dados_incompletos");
    expect(resultado.minimo.percentualAplicado).toBeNull();
    expect(resultado.minimo.comparavel).toBe(false);
    expect(resultado.minimo.mesesCobertos).toBeNull();
    expect(resultado.atual?.anoEmTransmissaoIncompleta).toBe(true);
    expect(resultado.atual?.percentualAplicadoSaude).toBeNull();
    expect(resultado.atual?.despesaSaudePorHabitante).toBeNull();
    expect(resultado.atual?.percentualTransferenciasSaude).toBeNull();
    expect(resultado.atual?.transferenciasSaudeAcimaDaDespesaTotal).toBe(false);
    expect(resultado.serie).toEqual([]);
  });

  it("aplicado zerado com 3.1 e gasto por habitante plausíveis também é dados_incompletos", async () => {
    await seedSaudeMinimo({
      portalSlug: PORTAL_A,
      ano: 2026,
      periodo: 5,
      situacao: "parcial",
      transmissaoIncompleta: true,
      percentualAplicadoSaude: 0,
      despesaSaudePorHabitante: 844.24,
      percentualTransferenciasSaude: 59.29,
      minimoAplicacaoSaudePercentual: 15,
      cumpreMinimo: null,
    });

    const resultado = await getSaudeMinimoConstitucional({
      portalSlug: PORTAL_A,
      ano: 2026,
    });

    expect(resultado.minimo.resultado).toBe("dados_incompletos");
    expect(resultado.atual?.despesaSaudePorHabitante).toBeNull();
    expect(resultado.atual?.percentualTransferenciasSaude).toBeNull();
  });

  it("3.1 acima de 100% com aplicado normal no ano parcial continua parcial e mantém o número e a nota", async () => {
    await seedSaudeMinimo({
      portalSlug: PORTAL_A,
      ano: 2026,
      periodo: 4,
      situacao: "parcial",
      transmissaoIncompleta: false,
      percentualAplicadoSaude: 21.36,
      despesaSaudePorHabitante: 768.5,
      percentualTransferenciasSaude: 108.56,
      minimoAplicacaoSaudePercentual: 15,
      cumpreMinimo: null,
    });

    const resultado = await getSaudeMinimoConstitucional({
      portalSlug: PORTAL_A,
      ano: 2026,
    });

    expect(resultado.minimo.resultado).toBe("parcial");
    expect(resultado.minimo.percentualAplicado).toBe(21.36);
    expect(resultado.atual?.anoEmTransmissaoIncompleta).toBe(false);
    expect(resultado.atual?.percentualTransferenciasSaude).toBe(108.56);
    expect(resultado.atual?.transferenciasSaudeAcimaDaDespesaTotal).toBe(true);
  });

  it("devolve indeterminado quando as vias divergem e cita os indicadores", async () => {
    await seedSaudeMinimo({
      portalSlug: PORTAL_A,
      ano: 2024,
      percentualAplicadoSaude: 20,
      minimoAplicacaoSaudePercentual: 15,
      cumpreMinimo: null,
      divergenciaEntreVias: true,
      indicadoresDivergentes:
        "percentual_aplicado_saude,despesa_saude_por_habitante",
    });

    const resultado = await getSaudeMinimoConstitucional({
      portalSlug: PORTAL_A,
      ano: 2024,
    });

    expect(resultado.minimo.resultado).toBe("indeterminado");
    expect(resultado.atual?.divergenciaEntreVias).toBe(true);
    expect(resultado.atual?.indicadoresDivergentes).toEqual([
      "percentual_aplicado_saude",
      "despesa_saude_por_habitante",
    ]);
  });

  it("devolve sem_dado e preserva nulo quando não há linha ou transmissão", async () => {
    await seedSaudeMinimo({
      portalSlug: PORTAL_A,
      ano: 2022,
      situacao: "sem_dado",
      minimoAplicacaoSaudePercentual: 15,
    });

    const semTransmissao = await getSaudeMinimoConstitucional({
      portalSlug: PORTAL_A,
      ano: 2022,
    });
    const semLinha = await getSaudeMinimoConstitucional({
      portalSlug: PORTAL_A,
      ano: 2026,
    });

    expect(semTransmissao.minimo.resultado).toBe("sem_dado");
    expect(semTransmissao.atual?.percentualAplicadoSaude).toBeNull();
    expect(semLinha.atual).toBeNull();
    expect(semLinha.minimo.percentualAplicado).toBeNull();
    expect(semLinha.minimo.resultado).toBe("sem_dado");
    expect(semTransmissao.serie).toEqual([]);
    expect(semTransmissao.anoInicial).toBeNull();
  });

  it("isola os portais e devolve vazio para slug em branco", async () => {
    await seedSaudeMinimo([
      { portalSlug: PORTAL_A, ano: 2024, percentualAplicadoSaude: 18 },
      { portalSlug: PORTAL_B, ano: 2024, percentualAplicadoSaude: 30 },
    ]);

    const b = await getSaudeMinimoConstitucional({
      portalSlug: PORTAL_B,
      ano: 2024,
    });
    const vazio = await getSaudeMinimoConstitucional({
      portalSlug: "  ",
      ano: 2024,
    });

    expect(b.atual?.percentualAplicadoSaude).toBe(30);
    expect(b.serie).toHaveLength(1);
    expect(vazio.atual).toBeNull();
    expect(vazio.minimo.resultado).toBe("sem_dado");
  });

  it("usa a lei do seed quando o mart não traz o mínimo", async () => {
    await seedSaudeMinimo({
      portalSlug: PORTAL_A,
      ano: 2024,
      percentualAplicadoSaude: 18,
      cumpreMinimo: true,
    });

    const { minimo } = await getSaudeMinimoConstitucional({
      portalSlug: PORTAL_A,
      ano: 2024,
    });

    expect(minimo.limite).toBe(15);
    expect(minimo.resultado).toBe("cumpriu");
    expect(minimo.comparavel).toBe(true);
    expect(minimo.baseLegal).toMatch(/Lei Complementar 141\/2012/);
    expect(minimo.urlBaseLegal).toMatch(/^https:\/\/www\.planalto\.gov\.br\//);
  });

  it("sem lei cadastrada para o ano, não inventa limite nem base legal", async () => {
    await seedSaudeMinimo({
      portalSlug: PORTAL_A,
      ano: 2005,
      percentualAplicadoSaude: 18,
      cumpreMinimo: true,
    });

    const { minimo } = await getSaudeMinimoConstitucional({
      portalSlug: PORTAL_A,
      ano: 2005,
    });

    expect(minimo.limite).toBeNull();
    expect(minimo.baseLegal).toBeNull();
    expect(minimo.urlBaseLegal).toBeNull();
    expect(minimo.resultado).toBe("sem_dado");
    expect(minimo.comparavel).toBe(false);
  });

  it("ano parcial informa os meses cobertos e não é comparável", async () => {
    await seedSaudeMinimo({
      portalSlug: PORTAL_A,
      ano: 2026,
      periodo: 3,
      situacao: "parcial",
      percentualAplicadoSaude: 10,
      minimoAplicacaoSaudePercentual: 15,
    });

    const { minimo } = await getSaudeMinimoConstitucional({
      portalSlug: PORTAL_A,
      ano: 2026,
    });

    expect(minimo.comparavel).toBe(false);
    expect(minimo.mesesCobertos).toBe(6);
  });

  it("a série vai do ano inicial do portal até o ano pedido", async () => {
    await seedSaudeMinimo(
      [2019, 2020, 2021, 2022, 2023].map((ano) => ({
        portalSlug: PORTAL_A,
        ano,
        percentualAplicadoSaude: 18,
        minimoAplicacaoSaudePercentual: 15,
        cumpreMinimo: true,
      })),
    );

    const resultado = await getSaudeMinimoConstitucional({
      portalSlug: PORTAL_A,
      ano: 2022,
      anoInicial: 2020,
    });

    expect(resultado.serie.map((item) => item.ano)).toEqual([2020, 2021, 2022]);
    expect([resultado.anoInicial, resultado.anoFinal]).toEqual([2020, 2022]);
  });

  it("oculta o 3.1 divergente acima do limiar em ano anterior ao recente e mantém o do ano recente", async () => {
    await seedAnoRecente(PORTAL_A, 2025);
    const divergente = (ano: number) =>
      seedSaudeMinimo({
        portalSlug: PORTAL_A,
        ano,
        percentualAplicadoSaude: 20,
        percentualTransferenciasSaude: 18,
        percentualTransferenciasSaudeTabnet: 40,
        divergenciaEntreVias: true,
        divergenciaTransferenciasAcimaDoLimiar: true,
      });
    await divergente(2024);
    await divergente(2025);

    const anoDe = async (ano: number) =>
      (await getSaudeMinimoConstitucional({ portalSlug: PORTAL_A, ano })).atual;

    expect(await anoDe(2024)).toMatchObject({
      ocultoPorAnoAnterior: true,
      motivoOcultacao: "valores_inconsistentes_entre_si",
    });
    expect((await anoDe(2025))?.ocultoPorAnoAnterior).toBe(false);
  });
});
