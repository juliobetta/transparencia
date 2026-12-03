import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "../../client";
import { getComprasPncp, getPrimeiroAnoComprasPncp } from "../compras-pncp";

const PORTAL = "portal_pncp_busca_teste";
const OUTRO_PORTAL = "portal_pncp_busca_outro_teste";

const compra = (dados: {
  portalSlug?: string;
  controle: string;
  objeto: string;
  numeroCompra?: string;
  processo?: string;
  modalidade?: string;
  situacao?: string;
  estimado: number;
  publicacao: string;
}) => ({
  portal_slug: dados.portalSlug ?? PORTAL,
  numero_controle_pncp: dados.controle,
  ano: 2033,
  objeto: dados.objeto,
  numero_compra: dados.numeroCompra ?? null,
  processo: dados.processo ?? null,
  modalidade: dados.modalidade ?? "pregao_eletronico",
  situacao_compra: dados.situacao ?? "divulgada_no_pncp",
  valor_total_estimado: dados.estimado,
  data_publicacao_pncp: dados.publicacao,
  registro_de_precos: false,
});

const item = (controle: string, fornecedor: string, portalSlug = PORTAL) => ({
  portal_slug: portalSlug,
  origem_dado: "repositorio_comprasgov",
  item_id: `item-${portalSlug}-${controle}`,
  numero_controle_pncp: controle,
  modalidade: "pregao_eletronico",
  ano: 2033,
  licitacao_numero: controle,
  numero_item: 1,
  fornecedor_nome: fornecedor,
});

async function limpar() {
  await db
    .deleteFrom("fct_pncp_compras")
    .where("portal_slug", "in", [PORTAL, OUTRO_PORTAL])
    .execute();
  await db
    .deleteFrom("fct_licitacoes_itens")
    .where("portal_slug", "in", [PORTAL, OUTRO_PORTAL])
    .execute();
}

describe("getComprasPncp com limite, corte e fornecedores", () => {
  beforeAll(async () => {
    await limpar();
    await db
      .insertInto("fct_pncp_compras")
      .values([
        compra({
          controle: "b1",
          objeto: "Aquisição de merenda escolar",
          numeroCompra: "14",
          processo: "Processo 1744",
          modalidade: "dispensa",
          estimado: 1000,
          publicacao: "2033-05-04",
        }),
        compra({
          controle: "b2",
          objeto: "Manutenção de ambulância",
          numeroCompra: "15",
          estimado: 50000,
          publicacao: "2033-05-03",
        }),
        compra({
          controle: "b3",
          objeto: "Locação de veículos",
          modalidade: "dispensa",
          situacao: "revogada",
          estimado: 200000,
          publicacao: "2033-05-02",
        }),
        compra({
          controle: "b4",
          objeto: "Merenda 100% natural_ora",
          estimado: 300,
          publicacao: "2033-05-01",
        }),
        compra({
          portalSlug: OUTRO_PORTAL,
          controle: "o1",
          objeto: "Aquisição de merenda escolar",
          estimado: 1000,
          publicacao: "2033-05-04",
        }),
      ])
      .execute();
    await db
      .insertInto("fct_licitacoes_itens")
      .values([
        item("b2", "Auto Mecânica São José Ltda"),
        item("o1", "Fornecedora Alheia Ltda", OUTRO_PORTAL),
      ])
      .execute();
  });

  afterAll(limpar);

  const controles = async (
    parametros: Omit<Parameters<typeof getComprasPncp>[0], "portalSlug">,
  ) =>
    (
      await getComprasPncp({ portalSlug: PORTAL, ano: 2033, ...parametros })
    ).compras.map((compraEncontrada) => compraEncontrada.numeroControlePncp);

  it("corta a lista em limit, em ordem estável, e informa o total e o corte", async () => {
    const primeira = await getComprasPncp({
      portalSlug: PORTAL,
      ano: 2033,
      limit: 3,
    });
    expect(primeira.compras.map((c) => c.numeroControlePncp)).toEqual([
      "b1",
      "b2",
      "b3",
    ]);
    expect(primeira.totais.quantidadeCompras).toBe(4);
    expect(primeira.comprasTruncadas).toBe(true);
    const completa = await getComprasPncp({ portalSlug: PORTAL, ano: 2033 });
    expect(completa.compras).toHaveLength(4);
    expect(completa.comprasTruncadas).toBe(false);
  });

  it("devolve os fornecedores dos itens de cada compra, só do próprio município", async () => {
    const { compras } = await getComprasPncp({ portalSlug: PORTAL, ano: 2033 });
    const fornecedoresPorCompra = Object.fromEntries(
      compras.map((compra) => [compra.numeroControlePncp, compra.fornecedores]),
    );
    expect(fornecedoresPorCompra.b2).toEqual(["Auto Mecânica São José Ltda"]);
    expect(fornecedoresPorCompra.b1).toEqual([]);
  });

  it("nunca leva NaN, infinito ou negativo ao SQL: limite inválido cai no padrão ou em zero", async () => {
    expect(await controles({ limit: Number.NaN })).toHaveLength(4);
    expect(await controles({ limit: -3 })).toEqual([]);
  });
});

describe("getComprasPncp por número de controle", () => {
  beforeAll(async () => {
    await limpar();
    await db
      .insertInto("fct_pncp_compras")
      .values([
        compra({
          controle: "n1",
          objeto: "Primeira",
          estimado: 1,
          publicacao: "2033-01-01",
        }),
        compra({
          portalSlug: OUTRO_PORTAL,
          controle: "n2",
          objeto: "De outro município",
          estimado: 1,
          publicacao: "2033-01-01",
        }),
      ])
      .execute();
  });

  afterAll(limpar);

  it("acha a compra do município sem depender do ano", async () => {
    const resultado = await getComprasPncp({
      portalSlug: PORTAL,
      numeroControlePncp: "n1",
    });
    expect(resultado.compras.map((c) => c.numeroControlePncp)).toEqual(["n1"]);
  });

  it("nunca devolve compra de outro município", async () => {
    const resultado = await getComprasPncp({
      portalSlug: PORTAL,
      numeroControlePncp: "n2",
    });
    expect(resultado.compras).toEqual([]);
  });
});

describe("getPrimeiroAnoComprasPncp", () => {
  beforeAll(async () => {
    await limpar();
    await db
      .insertInto("fct_pncp_compras")
      .values([
        {
          ...compra({
            controle: "p1",
            objeto: "Ano novo",
            estimado: 1,
            publicacao: "2034-01-01",
          }),
          ano: 2034,
        },
        {
          ...compra({
            controle: "p2",
            objeto: "Ano velho",
            estimado: 1,
            publicacao: "2032-01-01",
          }),
          ano: 2032,
        },
      ])
      .execute();
  });

  afterAll(limpar);

  it("devolve o menor ano do município", async () => {
    expect(await getPrimeiroAnoComprasPncp(PORTAL)).toBe(2032);
  });

  it("devolve nulo sem compras ou sem portal", async () => {
    expect(await getPrimeiroAnoComprasPncp(OUTRO_PORTAL)).toBeNull();
    expect(await getPrimeiroAnoComprasPncp("  ")).toBeNull();
  });
});
