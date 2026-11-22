import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "../../client";
import { getEmendasFederaisFavorecidos } from "../emendas-federais-favorecidos";

const PORTAL_TESTE = "portal_favorecidos_teste";
const OUTRO_PORTAL_TESTE = "portal_favorecidos_outro_teste";

function pagamento(dados: {
  portalSlug?: string;
  codigo: string;
  documento: string;
  nome?: string | null;
  categoria?: string;
  mes: string;
  recebido: number;
}) {
  return {
    portal_slug: dados.portalSlug ?? PORTAL_TESTE,
    codigo_emenda: dados.codigo,
    documento_favorecido: dados.documento,
    mes_pagamento: dados.mes,
    ano_pagamento: Number(dados.mes.slice(0, 4)),
    nome_favorecido: dados.nome === undefined ? "NOME" : dados.nome,
    categoria_favorecido: dados.categoria ?? "fornecedor",
    natureza_juridica_codigo: "sociedade_empresaria_limitada",
    recebido_favorecido: dados.recebido,
    data_arquivo: "2031-04-01",
  };
}

async function limpar() {
  await db
    .deleteFrom("fct_emendas_federais_favorecido")
    .where("portal_slug", "in", [PORTAL_TESTE, OUTRO_PORTAL_TESTE])
    .execute();
}

describe("getEmendasFederaisFavorecidos", () => {
  beforeAll(async () => {
    await limpar();
    await db
      .insertInto("fct_emendas_federais_favorecido")
      .values([
        pagamento({
          codigo: "203100000001",
          documento: "11111111000111",
          nome: "FUNDO",
          categoria: "ente_municipal",
          mes: "2031-03-01",
          recebido: 300,
        }),
        pagamento({
          codigo: "203100000002",
          documento: "11111111000111",
          nome: "FUNDO",
          categoria: "ente_municipal",
          mes: "2031-04-01",
          recebido: 200,
        }),
        pagamento({
          codigo: "203100000001",
          documento: "22222222000122",
          mes: "2031-03-01",
          recebido: 40,
        }),
        pagamento({
          codigo: "203100000001",
          documento: "22222222000122",
          mes: "2031-05-01",
          recebido: 60,
        }),
        pagamento({
          codigo: "203100000001",
          documento: "33333333000133",
          nome: null,
          categoria: "empresario_individual",
          mes: "2031-03-01",
          recebido: 7,
        }),
        pagamento({
          portalSlug: OUTRO_PORTAL_TESTE,
          codigo: "203100000001",
          documento: "22222222000122",
          mes: "2031-03-01",
          recebido: 9999,
        }),
      ])
      .execute();
  });

  afterAll(limpar);

  it("devolve vazio e sem erro para slug inválido", async () => {
    const resultado = await getEmendasFederaisFavorecidos({ portalSlug: "" });
    expect(resultado.entesMunicipais).toEqual([]);
    expect(resultado.dataArquivo).toBeNull();
  });

  it("soma os entes municipais por documento em todas as emendas", async () => {
    const { entesMunicipais } = await getEmendasFederaisFavorecidos({
      portalSlug: PORTAL_TESTE,
    });
    expect(entesMunicipais).toEqual([
      {
        documentoFavorecido: "11111111000111",
        nomeFavorecido: "FUNDO",
        recebidoFavorecido: 500,
        quantidadeEmendas: 2,
      },
    ]);
  });

  it("junta os meses de cada fornecedor por emenda e mantém o nome nulo do empresário individual", async () => {
    const { fornecedores } = await getEmendasFederaisFavorecidos({
      portalSlug: PORTAL_TESTE,
    });
    expect(
      fornecedores.map((f) => [
        f.documentoFavorecido,
        f.nomeFavorecido,
        f.categoria,
        f.recebidoFavorecido,
        f.primeiroMesPagamento,
        f.ultimoMesPagamento,
      ]),
    ).toEqual([
      ["22222222000122", "NOME", "fornecedor", 100, "2031-03-01", "2031-05-01"],
      [
        "33333333000133",
        null,
        "empresario_individual",
        7,
        "2031-03-01",
        "2031-03-01",
      ],
    ]);
  });

  it("não mistura portais e separa os totais de entes e fornecedores", async () => {
    const { totais, dataArquivo } = await getEmendasFederaisFavorecidos({
      portalSlug: PORTAL_TESTE,
    });
    expect(totais).toEqual({
      recebidoEntesMunicipais: 500,
      recebidoFornecedores: 107,
      quantidadeFornecedores: 2,
    });
    expect(dataArquivo).toBe("2031-04-01");
  });
});

const PORTAL_FILTROS = "portal_favorecidos_filtros_teste";

describe("getEmendasFederaisFavorecidos por ano e por função", () => {
  beforeAll(async () => {
    await db
      .deleteFrom("fct_emendas_federais_favorecido")
      .where("portal_slug", "=", PORTAL_FILTROS)
      .execute();
    await db
      .deleteFrom("fct_emendas_federais")
      .where("portal_slug", "=", PORTAL_FILTROS)
      .execute();
    await db
      .insertInto("fct_emendas_federais")
      .values([
        {
          portal_slug: PORTAL_FILTROS,
          codigo_emenda: "203100000021",
          origem: "federal",
          tipo_emenda: "comissao",
          ano_emenda: 2031,
          codigo_funcao: "10",
          nome_funcao: "Saúde",
          valor_informado_por_municipio: true,
          quantidade_planos: 0,
        },
        {
          portal_slug: PORTAL_FILTROS,
          codigo_emenda: "203100000022",
          origem: "federal",
          tipo_emenda: "comissao",
          ano_emenda: 2031,
          codigo_funcao: "12",
          nome_funcao: "Educação",
          valor_informado_por_municipio: true,
          quantidade_planos: 0,
        },
      ])
      .execute();
    await db
      .insertInto("fct_emendas_federais_favorecido")
      .values([
        pagamento({
          portalSlug: PORTAL_FILTROS,
          codigo: "203100000021",
          documento: "11111111000111",
          mes: "2031-03-01",
          recebido: 10,
        }),
        pagamento({
          portalSlug: PORTAL_FILTROS,
          codigo: "203100000021",
          documento: "11111111000111",
          mes: "2030-03-01",
          recebido: 20,
        }),
        pagamento({
          portalSlug: PORTAL_FILTROS,
          codigo: "203100000022",
          documento: "22222222000122",
          mes: "2031-03-01",
          recebido: 30,
        }),
      ])
      .execute();
  });

  afterAll(async () => {
    await db
      .deleteFrom("fct_emendas_federais_favorecido")
      .where("portal_slug", "=", PORTAL_FILTROS)
      .execute();
    await db
      .deleteFrom("fct_emendas_federais")
      .where("portal_slug", "=", PORTAL_FILTROS)
      .execute();
  });

  it("filtra pelo ano do pagamento", async () => {
    const resultado = await getEmendasFederaisFavorecidos({
      portalSlug: PORTAL_FILTROS,
      ano: 2031,
    });
    expect(resultado.totais.recebidoFornecedores).toBe(40);
  });

  it("filtra pela função da emenda, sempre dentro do mesmo portal", async () => {
    const resultado = await getEmendasFederaisFavorecidos({
      portalSlug: PORTAL_FILTROS,
      codigoFuncao: "10",
    });
    expect(resultado.fornecedores.map((f) => f.documentoFavorecido)).toEqual([
      "11111111000111",
    ]);
    expect(resultado.totais.recebidoFornecedores).toBe(30);
  });
});
