import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "../../client";
import { getComprasPncp } from "../compras-pncp";

const PORTAL_TESTE = "portal_pncp_compras_teste";
const OUTRO_PORTAL = "portal_pncp_compras_outro_teste";

function compra(dados: {
  portalSlug: string;
  controle: string;
  ano?: number;
  publicacao?: string | null;
  estimado?: number | null;
  homologado?: number | null;
}) {
  return {
    portal_slug: dados.portalSlug,
    numero_controle_pncp: dados.controle,
    ano: dados.ano ?? 2031,
    modalidade: "pregao_eletronico",
    situacao_compra: "divulgada_no_pncp",
    data_publicacao_pncp: dados.publicacao ?? null,
    valor_total_estimado: dados.estimado ?? 100,
    valor_total_homologado: dados.homologado ?? null,
    registro_de_precos: false,
  };
}

async function limpar() {
  await db
    .deleteFrom("fct_pncp_compras")
    .where("portal_slug", "in", [PORTAL_TESTE, OUTRO_PORTAL])
    .execute();
}

describe("getComprasPncp", () => {
  beforeAll(async () => {
    await limpar();
    await db
      .insertInto("fct_pncp_compras")
      .values([
        compra({
          portalSlug: PORTAL_TESTE,
          controle: "p1",
          publicacao: "2031-02-01",
          estimado: 100,
          homologado: 80,
        }),
        compra({ portalSlug: PORTAL_TESTE, controle: "p2", estimado: 50 }),
        compra({ portalSlug: OUTRO_PORTAL, controle: "p9", estimado: 999999 }),
      ])
      .execute();
  });

  afterAll(limpar);

  it("devolve vazio e sem erro para slug inválido", async () => {
    const resultado = await getComprasPncp({ portalSlug: "" });
    expect(resultado.compras).toEqual([]);
    expect(resultado.totais.quantidadeCompras).toBe(0);
  });

  it("isola o portal, identifica a fonte e soma só as compras do portal", async () => {
    const resultado = await getComprasPncp({ portalSlug: PORTAL_TESTE });
    expect(resultado.fonte).toBe("pncp");
    expect(resultado.declaradoPeloMunicipio).toBe(true);
    expect(resultado.compras).toHaveLength(2);
    expect(resultado.totais).toEqual({
      quantidadeCompras: 2,
      valorEstimado: 150,
      valorHomologado: 80,
    });
  });

  it("põe compra sem data de publicação depois das datadas e mantém valor ausente como nulo", async () => {
    const { compras } = await getComprasPncp({ portalSlug: PORTAL_TESTE });
    expect(compras.map((item) => item.numeroControlePncp)).toEqual([
      "p1",
      "p2",
    ]);
    expect(compras[1]?.valorHomologado).toBeNull();
  });

  it("sinaliza o corte da lista e mantém os totais completos", async () => {
    const resultado = await getComprasPncp({
      portalSlug: PORTAL_TESTE,
      limit: 1,
    });
    expect(resultado.compras).toHaveLength(1);
    expect(resultado.comprasTruncadas).toBe(true);
    expect(resultado.totais.quantidadeCompras).toBe(2);
  });

  it("filtra por ano", async () => {
    const resultado = await getComprasPncp({
      portalSlug: PORTAL_TESTE,
      ano: 2030,
    });
    expect(resultado.compras).toEqual([]);
    expect(resultado.comprasTruncadas).toBe(false);
  });
});
