import { describe, expect, it } from "vitest";
import { resolverAnoDaSecao } from "./ano-padrao-secao";

const anoCorrente = 2031;

describe("resolverAnoDaSecao", () => {
  it("RGF só até o ano anterior: sem ?ano= redireciona para o ano mais recente com dado", () => {
    expect(resolverAnoDaSecao({ anos: [2030, 2029], anoCorrente })).toEqual({
      tipo: "redirecionar",
      ano: 2030,
    });
  });

  it("RGF só no ano corrente: sem ?ano= abre no ano corrente", () => {
    expect(resolverAnoDaSecao({ anos: [2031], anoCorrente })).toEqual({
      tipo: "ok",
      ano: 2031,
    });
  });

  it("sem nenhum RGF: seção indisponível", () => {
    expect(resolverAnoDaSecao({ anos: [], anoCorrente })).toEqual({
      tipo: "sem_dado",
    });
    expect(
      resolverAnoDaSecao({ anos: [], anoCorrente, anoPedido: "2030" }),
    ).toEqual({ tipo: "sem_dado" });
  });

  it("?ano= explícito com dado é respeitado", () => {
    expect(
      resolverAnoDaSecao({
        anos: [2030, 2029],
        anoCorrente,
        anoPedido: "2029",
      }),
    ).toEqual({ tipo: "ok", ano: 2029 });
  });

  it("?ano= explícito sem dado respeita o ano pedido e aponta o último com dado", () => {
    expect(
      resolverAnoDaSecao({
        anos: [2030, 2029],
        anoCorrente,
        anoPedido: "2031",
      }),
    ).toEqual({ tipo: "sem_dado_no_ano", ano: 2031, ultimoAno: 2030 });
  });

  it("?ano= inválido cai no padrão", () => {
    expect(
      resolverAnoDaSecao({ anos: [2030], anoCorrente, anoPedido: "abc" }),
    ).toEqual({ tipo: "redirecionar", ano: 2030 });
  });
});
