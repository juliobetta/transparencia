import { describe, expect, it } from "vitest";
import {
  countActiveFilters,
  parseComprasPncpFiltros,
} from "./compras-pncp-filtros";

describe("parseComprasPncpFiltros", () => {
  it("URL vazia vira página 1 sem filtros", () => {
    expect(parseComprasPncpFiltros({})).toEqual({
      busca: undefined,
      modalidade: undefined,
      situacao: undefined,
      pagina: 1,
    });
  });

  it("lê os filtros válidos", () => {
    expect(
      parseComprasPncpFiltros({
        q: "  merenda ",
        modalidade: "dispensa",
        situacao: "homologado",
        pagina: "3",
      }),
    ).toEqual({
      busca: "merenda",
      modalidade: "dispensa",
      situacao: "homologado",
      pagina: 3,
    });
  });

  it("ignora valor fora do formato em vez de falhar", () => {
    const filtros = parseComprasPncpFiltros({
      q: "   ",
      modalidade: "DROP TABLE;",
      pagina: "0",
    });
    expect(filtros).toEqual({
      busca: undefined,
      modalidade: undefined,
      situacao: undefined,
      pagina: 1,
    });
  });

  it("parâmetro repetido vale o primeiro", () => {
    expect(
      parseComprasPncpFiltros({ modalidade: ["dispensa", "credenciamento"] })
        .modalidade,
    ).toBe("dispensa");
  });

  it("corta a busca em 100 caracteres", () => {
    expect(parseComprasPncpFiltros({ q: "a".repeat(300) }).busca).toHaveLength(
      100,
    );
  });
});

describe("contarFiltrosAtivos", () => {
  it("não conta a página", () => {
    expect(
      countActiveFilters(
        parseComprasPncpFiltros({
          pagina: "4",
          modalidade: "dispensa",
          situacao: "homologado",
        }),
      ),
    ).toBe(2);
  });
});
