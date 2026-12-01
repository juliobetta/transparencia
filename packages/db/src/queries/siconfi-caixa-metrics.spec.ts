import { describe, expect, it, vi } from "vitest";

vi.mock("../client", () => ({ db: {} }));

import {
  temRecursosLivresNegativos,
  temSaldoDescoberto,
} from "./siconfi-caixa-metrics";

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

describe("temRecursosLivresNegativos", () => {
  it("sinaliza prefeitura com livres negativos e caixa total positivo (Angra dos Reis)", () => {
    expect(temRecursosLivresNegativos("10131", 571_729_626, -286_747_105)).toBe(
      true,
    );
  });

  it("não sinaliza o RPPS (caixa todo vinculado)", () => {
    expect(temRecursosLivresNegativos("10132", 932_730_408, -272_477_154)).toBe(
      false,
    );
  });

  it("não sinaliza quando o caixa total é negativo (já é saldo a descoberto)", () => {
    expect(temRecursosLivresNegativos("10131", -1, -1)).toBe(false);
  });

  it("não sinaliza livres positivos", () => {
    expect(temRecursosLivresNegativos("10131", 100, 50)).toBe(false);
  });
});
