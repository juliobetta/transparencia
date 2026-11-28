import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "../../client";
import {
  getComprasPncp,
  getOpcoesFiltroComprasPncp,
  getPrimeiroAnoComprasPncp,
} from "../compras-pncp";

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

describe("getComprasPncp com paginação, busca e filtros no servidor", () => {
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

  it("pagina com limit e offset em ordem estável e informa o total e se há mais", async () => {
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
    const segunda = await getComprasPncp({
      portalSlug: PORTAL,
      ano: 2033,
      limit: 3,
      offset: 3,
    });
    expect(segunda.compras.map((c) => c.numeroControlePncp)).toEqual(["b4"]);
    expect(segunda.totais.quantidadeCompras).toBe(4);
    expect(segunda.comprasTruncadas).toBe(false);
  });

  it("busca sem acento nem caixa no objeto, exigindo todos os termos", async () => {
    expect(await controles({ busca: "MANUTENCAO ambulancia" })).toEqual(["b2"]);
    expect(await controles({ busca: "merenda" })).toEqual(["b1", "b4"]);
    expect(await controles({ busca: "merenda ambulancia" })).toEqual([]);
  });

  it("busca pelo número da compra e pelo processo", async () => {
    expect(await controles({ busca: "14" })).toEqual(["b1"]);
    expect(await controles({ busca: "processo 1744" })).toEqual(["b1"]);
  });

  it("trata % e _ da busca como texto, não como curinga", async () => {
    expect(await controles({ busca: "100%" })).toEqual(["b4"]);
    expect(await controles({ busca: "natural_ora" })).toEqual(["b4"]);
    expect(await controles({ busca: "%" })).toEqual(["b4"]);
  });

  it("busca por fornecedor só do próprio município e só entre compras com item e fornecedor", async () => {
    expect(await controles({ busca: "jose mecanica" })).toEqual(["b2"]);
    expect(await controles({ busca: "alheia" })).toEqual([]);
  });

  it("devolve os fornecedores dos itens de cada compra, só do próprio município", async () => {
    const { compras } = await getComprasPncp({ portalSlug: PORTAL, ano: 2033 });
    const fornecedoresPorCompra = Object.fromEntries(
      compras.map((compra) => [compra.numeroControlePncp, compra.fornecedores]),
    );
    expect(fornecedoresPorCompra.b2).toEqual(["Auto Mecânica São José Ltda"]);
    expect(fornecedoresPorCompra.b1).toEqual([]);
  });

  it("filtra por modalidade, situação", async () => {
    expect(await controles({ modalidade: "dispensa" })).toEqual(["b1", "b3"]);
    expect(await controles({ situacao: "revogada" })).toEqual(["b3"]);
  });

  it("os totais cobrem só as compras que passam nos filtros", async () => {
    const resultado = await getComprasPncp({
      portalSlug: PORTAL,
      ano: 2033,
      modalidade: "dispensa",
    });
    expect(resultado.totais.quantidadeCompras).toBe(2);
    expect(resultado.totais.valorEstimado).toBe(201000);
  });

  it("nunca leva NaN, infinito ou negativo ao SQL: limite e deslocamento inválidos caem no padrão ou em zero", async () => {
    expect(await controles({ offset: Number.NaN })).toHaveLength(4);
    expect(await controles({ offset: -5 })).toHaveLength(4);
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

describe("getOpcoesFiltroComprasPncp", () => {
  beforeAll(async () => {
    await limpar();
    await db
      .insertInto("fct_pncp_compras")
      .values([
        compra({
          controle: "f1",
          objeto: "a",
          modalidade: "dispensa",
          estimado: 1,
          publicacao: "2033-01-01",
        }),
        compra({
          controle: "f2",
          objeto: "b",
          modalidade: "pregao_eletronico",
          situacao: "homologado",
          estimado: 1,
          publicacao: "2033-01-02",
        }),
        compra({
          controle: "f3",
          objeto: "c",
          modalidade: "dispensa",
          estimado: 1,
          publicacao: "2033-01-03",
        }),
        compra({
          portalSlug: OUTRO_PORTAL,
          controle: "f4",
          objeto: "d",
          modalidade: "leilao_eletronico",
          estimado: 1,
          publicacao: "2033-01-04",
        }),
      ])
      .execute();
  });

  afterAll(limpar);

  it("lista só os códigos existentes no município, sem repetir", async () => {
    expect(await getOpcoesFiltroComprasPncp(PORTAL, 2033)).toEqual({
      modalidades: ["dispensa", "pregao_eletronico"],
      situacoes: ["divulgada_no_pncp", "homologado"],
    });
  });

  it("devolve vazio sem portal ou em ano sem compras", async () => {
    expect(await getOpcoesFiltroComprasPncp("", 2033)).toEqual({
      modalidades: [],
      situacoes: [],
    });
    expect(await getOpcoesFiltroComprasPncp(PORTAL, 1999)).toEqual({
      modalidades: [],
      situacoes: [],
    });
  });
});
