import { describe, expect, it, vi } from "vitest";

vi.mock("../client", () => ({ db: {} }));

import {
  classificarAlertasCaixa,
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

describe("classificarAlertasCaixa", () => {
  const base = {
    poderOrgao: "10131",
    entidadeNome: null,
    cnpj: null,
    empresaId: null,
    saldoRecursosLivres: 0,
    saldoRecursosVinculados: 0,
    mesReferencia: 10,
    dataReferencia: "2026-10-31",
  };

  it("sem_fonte negativo é resíduo de classificação: sem alerta (São João de Meriti)", () => {
    const resultado = classificarAlertasCaixa(
      {
        ...base,
        grupoDestinacao: "sem_fonte",
        saldoCaixaBancos: -5_429_832_833,
        saldoDescobertoFlag: true,
        recursosLivresNegativosFlag: false,
      },
      419_557_516,
    );
    expect(resultado).toEqual({
      saldoDescobertoFlag: false,
      recursosLivresNegativosFlag: false,
    });
  });

  it("grupo livre negativo com total do poder positivo vira aviso neutro (Angra dos Reis)", () => {
    const resultado = classificarAlertasCaixa(
      {
        ...base,
        grupoDestinacao: "livre",
        saldoCaixaBancos: -286_747_105,
        saldoDescobertoFlag: true,
        recursosLivresNegativosFlag: false,
      },
      571_729_626,
    );
    expect(resultado).toEqual({
      saldoDescobertoFlag: false,
      recursosLivresNegativosFlag: true,
    });
  });

  it("mantém saldo a descoberto de fundo com caixa negativo", () => {
    const resultado = classificarAlertasCaixa(
      {
        ...base,
        grupoDestinacao: "educacao",
        saldoCaixaBancos: -1_794_864.11,
        saldoDescobertoFlag: true,
        recursosLivresNegativosFlag: false,
      },
      1_000_000,
    );
    expect(resultado.saldoDescobertoFlag).toBe(true);
  });
});
