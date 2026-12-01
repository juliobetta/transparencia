import { describe, expect, it, vi } from "vitest";

vi.mock("../client", () => ({ db: {} }));

import { temSaldoDescoberto } from "./siconfi-caixa-metrics";

describe("temSaldoDescoberto", () => {
  it("não alerta quando o caixa total é positivo, mesmo com recursos livres negativos", () => {
    // Campos dos Goytacazes (RPPS): livres -272 mi compensados por vinculados +1,2 bi
    expect(temSaldoDescoberto(932_730_408.49)).toBe(false);
  });

  it("não alerta com caixa total zerado", () => {
    expect(temSaldoDescoberto(0)).toBe(false);
  });

  it("alerta quando o caixa total é negativo", () => {
    expect(temSaldoDescoberto(-0.01)).toBe(true);
  });
});
