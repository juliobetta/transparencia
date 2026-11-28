import { describe, expect, it } from "vitest";
import {
  contarFiltrosAtivos,
  parseComprasPncpFiltros,
} from "./compras-pncp-filtros";

describe("parseComprasPncpFiltros", () => {
  it("URL vazia vira página 1 sem filtros", () => {
    expect(parseComprasPncpFiltros({})).toEqual({
      busca: undefined,
      modalidade: undefined,
      situacao: undefined,
      valorMinimo: undefined,
      valorMaximo: undefined,
      pagina: 1,
    });
  });

  it("lê os filtros válidos", () => {
    expect(
      parseComprasPncpFiltros({
        q: "  merenda ",
        modalidade: "dispensa",
        situacao: "homologado",
        valorMin: "100",
        valorMax: "5000.5",
        pagina: "3",
      }),
    ).toEqual({
      busca: "merenda",
      modalidade: "dispensa",
      situacao: "homologado",
      valorMinimo: 100,
      valorMaximo: 5000.5,
      pagina: 3,
    });
  });

  it("ignora valor fora do formato em vez de falhar", () => {
    const filtros = parseComprasPncpFiltros({
      q: "   ",
      modalidade: "DROP TABLE;",
      valorMin: "abc",
      valorMax: "-5",
      pagina: "0",
    });
    expect(filtros).toEqual({
      busca: undefined,
      modalidade: undefined,
      situacao: undefined,
      valorMinimo: undefined,
      valorMaximo: undefined,
      pagina: 1,
    });
  });

  it("parâmetro repetido vale o primeiro", () => {
    expect(
      parseComprasPncpFiltros({ modalidade: ["dispensa", "credenciamento"] })
        .modalidade,
    ).toBe("dispensa");
  });

  it("aceita valor mínimo zero", () => {
    expect(parseComprasPncpFiltros({ valorMin: "0" }).valorMinimo).toBe(0);
  });

  it("corta a busca em 100 caracteres", () => {
    expect(parseComprasPncpFiltros({ q: "a".repeat(300) }).busca).toHaveLength(
      100,
    );
  });
});

describe("contarFiltrosAtivos", () => {
  it("não conta a página e conta o valor zero", () => {
    expect(
      contarFiltrosAtivos(
        parseComprasPncpFiltros({
          pagina: "4",
          modalidade: "dispensa",
          valorMin: "0",
        }),
      ),
    ).toBe(2);
  });
});
