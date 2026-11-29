import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanupFixtures,
  createFixturePortalSlug,
  seedAnoRecente,
} from "../../../tests/fixtures/seed";
import { db } from "../../client";
import { getAnoRecenteInicial, ocultacaoPorAnoAnterior } from "../ano-recente";

const PORTAL = createFixturePortalSlug();

afterEach(async () => {
  vi.restoreAllMocks();
  await cleanupFixtures(PORTAL);
});

describe("ano-recente", () => {
  it("oculta só período marcado de ano anterior ao recente", () => {
    const base = { anoRecenteInicial: 2025 };

    expect(
      ocultacaoPorAnoAnterior({ ...base, ano: 2024, marcado: true }),
    ).toEqual({
      ocultoPorAnoAnterior: true,
      motivoOcultacao: "valores_inconsistentes_entre_si",
    });
    expect(
      ocultacaoPorAnoAnterior({ ...base, ano: 2025, marcado: true }),
    ).toEqual({ ocultoPorAnoAnterior: false, motivoOcultacao: null });
    expect(
      ocultacaoPorAnoAnterior({ ...base, ano: 2024, marcado: false }),
    ).toEqual({ ocultoPorAnoAnterior: false, motivoOcultacao: null });
  });

  it("não oculta nada quando a cidade não tem ano recente", () => {
    expect(
      ocultacaoPorAnoAnterior({
        ano: 2020,
        marcado: true,
        anoRecenteInicial: null,
      }).ocultoPorAnoAnterior,
    ).toBe(false);
  });

  it("lê o primeiro ano recente da cidade em fct_qualidade_por_cidade", async () => {
    expect(await getAnoRecenteInicial(PORTAL)).toBeNull();

    await seedAnoRecente(PORTAL, 2025);

    expect(await getAnoRecenteInicial(PORTAL)).toBe(2025);
  });

  it("falha aberta: erro na leitura devolve null e não derruba a seção", async () => {
    vi.spyOn(db, "selectFrom").mockImplementation(() => {
      throw new Error("tabela ausente");
    });

    await expect(getAnoRecenteInicial(PORTAL)).resolves.toBeNull();
  });
});
