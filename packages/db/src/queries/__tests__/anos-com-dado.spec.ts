import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupFixtures,
  createFixturePortalSlug,
  seedPessoalRgf,
} from "../../../tests/fixtures/seed";
import { anoMaisRecenteComRgf, getAnosComRgfPessoal } from "../pessoal-metrics";

const VALORES = {
  despesaPessoal12Meses: 50,
  receitaCorrenteLiquidaAjustada: 100,
  percentualDespesaPessoal: 50,
};
const PORTAL = createFixturePortalSlug();
const SEM_RGF = createFixturePortalSlug();

afterEach(async () => {
  await cleanupFixtures(PORTAL);
  await cleanupFixtures(SEM_RGF);
});

describe("ano mais recente com RGF de pessoal", () => {
  it("devolve os anos com dado, do mais recente ao mais antigo", async () => {
    for (const ano of [2023, 2025, 2024]) {
      await seedPessoalRgf({ portalSlug: PORTAL, ano, periodo: 3, ...VALORES });
    }
    expect(await getAnosComRgfPessoal(PORTAL)).toEqual([2025, 2024, 2023]);
    expect(await anoMaisRecenteComRgf(PORTAL)).toBe(2025);
  });

  it("cidade sem nenhum RGF devolve nulo, sem confundir com outra cidade", async () => {
    await seedPessoalRgf({
      portalSlug: PORTAL,
      ano: 2024,
      periodo: 3,
      ...VALORES,
    });
    expect(await anoMaisRecenteComRgf(SEM_RGF)).toBeNull();
    expect(await getAnosComRgfPessoal("")).toEqual([]);
  });
});
