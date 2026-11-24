import { describe, expect, it } from "vitest";
import { resolverAnoDaSecao, TEXTOS_SEM_DADO_NO_ANO } from "./ano-padrao-secao";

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

describe("TEXTOS_SEM_DADO_NO_ANO", () => {
  it("frases aprovadas de cada seção", () => {
    expect(TEXTOS_SEM_DADO_NO_ANO.saude(2031)).toBe(
      "Os dados de saúde de 2031 ainda não estão disponíveis no sistema do Ministério da Saúde (SIOPS). Isso não quer dizer que a cidade não aplicou em saúde.",
    );
    expect(TEXTOS_SEM_DADO_NO_ANO.educacao(2031)).toBe(
      "Os dados de educação de 2031 ainda não estão disponíveis no sistema do FNDE (SIOPE). Isso não quer dizer que a cidade não aplicou em educação.",
    );
    expect(TEXTOS_SEM_DADO_NO_ANO.pessoal(2031)).toBe(
      "O relatório de gasto com pessoal de 2031 ainda não está disponível no Tesouro.",
    );
    expect(TEXTOS_SEM_DADO_NO_ANO.caixa(2031)).toBe(
      "O saldo em caixa e nos bancos de 2031 ainda não está disponível no Tesouro.",
    );
    expect(TEXTOS_SEM_DADO_NO_ANO.caixaPrevidencia(2031)).toBe(
      "O saldo em caixa do fundo de aposentadoria de 2031 ainda não está disponível no Tesouro.",
    );
    expect(TEXTOS_SEM_DADO_NO_ANO.verUltimoAno(2030)).toBe(
      "Ver o último ano com dado (2030)",
    );
  });
});
