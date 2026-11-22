import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "../../client";
import { getEmendasFederais } from "../emendas-federais";
import { TEXTO_OBJETO_NAO_EXIBIDO } from "../objeto-dado-pessoal";

const PORTAL_TESTE = "portal_emendas_federais_teste";
const PORTAL_OBJETO_TESTE = "portal_emendas_federais_objeto_teste";

function emenda(dados: {
  codigo: string;
  ano?: number;
  portalSlug?: string;
  empenhado?: number | null;
  liquidado?: number | null;
  pago?: number | null;
  recebido?: number | null;
  outros?: number | null;
  objeto?: string | null;
  autor?: string | null;
  acao?: string | null;
}) {
  return {
    portal_slug: dados.portalSlug ?? PORTAL_TESTE,
    codigo_emenda: dados.codigo,
    origem: "federal",
    tipo_emenda: "transferencia_especial",
    nome_autor_emenda: dados.autor ?? null,
    nome_acao: dados.acao ?? null,
    nome_programa: null,
    nome_subfuncao: null,
    codigo_funcao: null,
    nome_funcao: null,
    ano_emenda: dados.ano ?? 2031,
    valor_informado_por_municipio: dados.empenhado !== null,
    empenhado_emenda: dados.empenhado ?? null,
    liquidado_emenda: dados.liquidado ?? null,
    pago_emenda: dados.pago ?? null,
    recebido_favorecido: dados.recebido ?? null,
    recebido_outros_favorecidos: dados.outros ?? null,
    primeiro_mes_recebimento: dados.recebido ? "2031-03-01" : null,
    ultimo_mes_recebimento: dados.recebido ? "2031-03-01" : null,
    quantidade_planos: 0,
    objeto_plano: dados.objeto ?? null,
    data_arquivo: "2031-04-01",
  };
}

async function limpar() {
  await db
    .deleteFrom("fct_emendas_federais")
    .where("portal_slug", "in", [PORTAL_TESTE, PORTAL_OBJETO_TESTE])
    .execute();
}

describe("getEmendasFederais", () => {
  beforeAll(async () => {
    await limpar();
    await db
      .insertInto("fct_emendas_federais")
      .values([
        emenda({
          codigo: "203100000001",
          empenhado: 100,
          liquidado: 80,
          pago: 0,
        }),
        emenda({
          codigo: "203100000002",
          empenhado: 500,
          liquidado: 500,
          pago: 300,
          recebido: 200,
          outros: 100,
        }),
        emenda({ codigo: "203100000003", empenhado: null, recebido: 396000 }),
        emenda({
          codigo: "203000000004",
          ano: 2030,
          empenhado: 10,
          liquidado: 10,
          pago: 700,
        }),
      ])
      .execute();
  });

  afterAll(limpar);

  it("devolve vazio e sem erro para slug inválido", async () => {
    const resultado = await getEmendasFederais({ portalSlug: "" });
    expect(resultado.emendas).toEqual([]);
    expect(resultado.periodo).toBeNull();
  });

  it("só o recebido por ente municipal diz que chegou: pago do principal, empenhado e liquidado sozinhos não contam", async () => {
    const { emendas } = await getEmendasFederais({ portalSlug: PORTAL_TESTE });
    const porCodigo = Object.fromEntries(
      emendas.map((e) => [e.codigoEmenda, e.chegouComBaseNoRecebido]),
    );

    expect(porCodigo).toEqual({
      "203100000001": false,
      "203100000002": true,
      "203100000003": true,
      "203000000004": false,
    });
  });

  it("emenda de vários municípios traz empenhado e liquidado nulos, nunca zero", async () => {
    const { emendas } = await getEmendasFederais({ portalSlug: PORTAL_TESTE });
    const multipla = emendas.find((e) => e.codigoEmenda === "203100000003");

    expect(multipla).toMatchObject({
      origem: "federal",
      valorInformadoPorMunicipio: false,
      empenhadoEmenda: null,
      liquidadoEmenda: null,
      recebidoFavorecido: 396000,
    });
  });

  it("não soma estágios entre si e calcula o período pelos anos reais", async () => {
    const { totais, periodo, dataArquivo } = await getEmendasFederais({
      portalSlug: PORTAL_TESTE,
    });

    expect(totais).toMatchObject({
      quantidadeEmendas: 4,
      quantidadeChegou: 2,
      pagoEmenda: 1000,
      recebidoFavorecido: 396200,
      recebidoOutrosFavorecidos: 100,
    });
    expect(periodo).toEqual({ anoMin: 2030, anoMax: 2031 });
    expect(dataArquivo).toBe("2031-04-01");
  });

  it("deriva a conferência municipal do cadastro, sem literal de município", async () => {
    const portais = await db
      .selectFrom("dim_portais")
      .select(["portal_slug", "base_host"])
      .execute();
    const semPortal = portais.find((p) => !p.base_host);
    const comPortal = portais.find((p) => p.base_host);
    if (!semPortal || !comPortal) {
      throw new Error(
        "o cadastro de teste precisa de portal com e sem portal municipal",
      );
    }

    const [sem, com] = await Promise.all([
      getEmendasFederais({ portalSlug: semPortal.portal_slug }),
      getEmendasFederais({ portalSlug: comPortal.portal_slug }),
    ]);
    expect(sem.conferenciaMunicipal).toBe("nao_disponivel");
    expect(com.conferenciaMunicipal).toBe("disponivel");
  });
});

describe("getEmendasFederais: textos e período", () => {
  it("o aviso de conferência traz a fonte e a data do arquivo, sem tom de acusação", async () => {
    await db
      .insertInto("fct_emendas_federais")
      .values(emenda({ codigo: "203100000009", empenhado: 1 }))
      .execute();
    try {
      const resultado = await getEmendasFederais({ portalSlug: PORTAL_TESTE });
      expect(resultado.avisoConferencia).toBe(
        "O portal não conseguiu comparar estes valores com os da Prefeitura. Fonte: Portal da Transparência (CGU), arquivo de 01/04/2031.",
      );
      expect(resultado.rotulos.pagoEmenda).toBe("Pago segundo a União");
      expect(resultado.rotulos.recebidoFavorecido).not.toMatch(/gast/i);
    } finally {
      await limpar();
    }
  });
});

describe("getEmendasFederais: objeto do plano", () => {
  beforeAll(async () => {
    await limpar();
    await db
      .insertInto("fct_emendas_federais")
      .values([
        {
          ...emenda({
            codigo: "203100000005",
            portalSlug: PORTAL_OBJETO_TESTE,
            empenhado: 1,
            objeto: "Home care aos pacientes atendidos em mandado judicial",
          }),
        },
        emenda({
          codigo: "203100000006",
          portalSlug: PORTAL_OBJETO_TESTE,
          empenhado: 1,
          objeto: "Aquisição de medicamentos para a farmácia judicial",
        }),
      ])
      .execute();
  });

  afterAll(limpar);

  it("aplica a regra provisória de dado pessoal no ponto único do db", async () => {
    const { emendas } = await getEmendasFederais({
      portalSlug: PORTAL_OBJETO_TESTE,
    });
    const objetos = Object.fromEntries(
      emendas.map((e) => [e.codigoEmenda, e.objetoPlano]),
    );
    expect(objetos).toEqual({
      "203100000005": "Descrição não exibida para proteger dados pessoais",
      "203100000006": "Aquisição de medicamentos para a farmácia judicial",
    });
  });
});

const PORTAL_FUNCAO = "portal_emendas_federais_funcao_teste";

describe("getEmendasFederais por função e por ano do pagamento", () => {
  beforeAll(async () => {
    await db
      .deleteFrom("fct_emendas_federais")
      .where("portal_slug", "=", PORTAL_FUNCAO)
      .execute();
    await db
      .deleteFrom("fct_emendas_federais_favorecido")
      .where("portal_slug", "=", PORTAL_FUNCAO)
      .execute();
    await db
      .insertInto("fct_emendas_federais")
      .values([
        {
          ...emenda({
            codigo: "203100000011",
            portalSlug: PORTAL_FUNCAO,
            pago: 10,
            recebido: 300,
            autor: "AUTOR TESTE",
            acao: "APOIO A MANUTENCAO DE UNIDADES DE SAUDE",
          }),
          codigo_funcao: "10",
          nome_funcao: "Saúde",
        },
        {
          ...emenda({
            codigo: "203100000012",
            portalSlug: PORTAL_FUNCAO,
            pago: 20,
            recebido: 100,
          }),
          codigo_funcao: "12",
          nome_funcao: "Educação",
        },
        emenda({
          codigo: "203100000013",
          portalSlug: PORTAL_FUNCAO,
          empenhado: null,
          recebido: 50,
        }),
      ])
      .execute();
    const pagamento = ({
      codigo,
      mes,
      recebido,
      categoria,
    }: {
      codigo: string;
      mes: string;
      recebido: number;
      categoria: string;
    }) => ({
      portal_slug: PORTAL_FUNCAO,
      codigo_emenda: codigo,
      documento_favorecido: `doc-${codigo}-${categoria}`,
      mes_pagamento: mes,
      ano_pagamento: Number(mes.slice(0, 4)),
      nome_favorecido: "NOME",
      categoria_favorecido: categoria,
      natureza_juridica_codigo: "x",
      recebido_favorecido: recebido,
      data_arquivo: "2031-04-01",
    });
    await db
      .insertInto("fct_emendas_federais_favorecido")
      .values([
        pagamento({
          codigo: "203100000011",
          mes: "2030-05-01",
          recebido: 100,
          categoria: "ente_municipal",
        }),
        pagamento({
          codigo: "203100000011",
          mes: "2031-03-01",
          recebido: 200,
          categoria: "ente_municipal",
        }),
        pagamento({
          codigo: "203100000011",
          mes: "2031-03-01",
          recebido: 40,
          categoria: "fornecedor",
        }),
        pagamento({
          codigo: "203100000012",
          mes: "2030-06-01",
          recebido: 100,
          categoria: "ente_municipal",
        }),
      ])
      .execute();
  });

  afterAll(async () => {
    await db
      .deleteFrom("fct_emendas_federais")
      .where("portal_slug", "=", PORTAL_FUNCAO)
      .execute();
    await db
      .deleteFrom("fct_emendas_federais_favorecido")
      .where("portal_slug", "=", PORTAL_FUNCAO)
      .execute();
  });

  it("expõe o autor da emenda por emenda e nulo quando a fonte não informa", async () => {
    const { emendas } = await getEmendasFederais({ portalSlug: PORTAL_FUNCAO });
    const porCodigo = Object.fromEntries(
      emendas.map((e) => [e.codigoEmenda, e.nomeAutorEmenda]),
    );
    expect(porCodigo["203100000011"]).toBe("AUTOR TESTE");
    expect(porCodigo["203100000013"]).toBeNull();
  });

  it("expõe a finalidade registrada pela União por emenda, nula quando a fonte não traz", async () => {
    const { emendas } = await getEmendasFederais({ portalSlug: PORTAL_FUNCAO });
    const porCodigo = Object.fromEntries(
      emendas.map((e) => [e.codigoEmenda, e.nomeAcao]),
    );
    expect(porCodigo["203100000011"]).toBe(
      "APOIO A MANUTENCAO DE UNIDADES DE SAUDE",
    );
    expect(porCodigo["203100000013"]).toBeNull();
  });

  it("filtra pela função; emenda sem função fica de fora do filtro", async () => {
    const { emendas } = await getEmendasFederais({
      portalSlug: PORTAL_FUNCAO,
      codigoFuncao: "10",
    });
    expect(emendas.map((e) => e.codigoEmenda)).toEqual(["203100000011"]);
    expect(emendas[0]).toMatchObject({
      codigoFuncao: "10",
      nomeFuncao: "Saúde",
    });
  });

  it("sem filtro, a emenda sem função vem com função nula", async () => {
    const { emendas } = await getEmendasFederais({ portalSlug: PORTAL_FUNCAO });
    expect(
      emendas.find((e) => e.codigoEmenda === "203100000013"),
    ).toMatchObject({
      codigoFuncao: null,
      nomeFuncao: null,
    });
  });

  it("com ano: só as emendas pagas no ano, com o recebido do ano", async () => {
    const { emendas, totais, periodo } = await getEmendasFederais({
      portalSlug: PORTAL_FUNCAO,
      ano: 2031,
    });
    expect(emendas.map((e) => e.codigoEmenda)).toEqual(["203100000011"]);
    expect(emendas[0]).toMatchObject({
      recebidoFavorecido: 200,
      recebidoOutrosFavorecidos: 40,
      chegouComBaseNoRecebido: true,
    });
    expect(totais.recebidoFavorecido).toBe(200);
    expect(periodo).toEqual({ anoMin: 2031, anoMax: 2031 });
  });

  it("ano sem pagamento: nenhuma emenda", async () => {
    const { emendas } = await getEmendasFederais({
      portalSlug: PORTAL_FUNCAO,
      ano: 2029,
    });
    expect(emendas).toEqual([]);
  });
});

const PORTAL_INSTRUMENTO = "portal_emendas_federais_instrumento_teste";

describe("getEmendasFederais convênios e parcerias", () => {
  const instrumento = (dados: {
    codigo: string;
    tipo: string;
    numero: string;
    objeto: string | null;
    portalSlug?: string;
  }) => ({
    portal_slug: dados.portalSlug ?? PORTAL_INSTRUMENTO,
    codigo_emenda: dados.codigo,
    tipo_instrumento: dados.tipo,
    codigo_instrumento: dados.numero,
    beneficiario: "FUNDO TESTE",
    cnpj_beneficiario: null,
    objeto_instrumento: dados.objeto,
    data_inicio: "2031-03-01",
    data_fim: null,
    valor_instrumento: 500,
    data_arquivo: "2031-04-01",
  });
  const limparInstrumento = async () => {
    await db
      .deleteFrom("fct_emendas_federais")
      .where("portal_slug", "=", PORTAL_INSTRUMENTO)
      .execute();
    await db
      .deleteFrom("fct_emendas_federais_instrumento")
      .where("portal_slug", "in", [
        PORTAL_INSTRUMENTO,
        `${PORTAL_INSTRUMENTO}_outro`,
      ])
      .execute();
  };

  beforeAll(async () => {
    await limparInstrumento();
    await db
      .insertInto("fct_emendas_federais")
      .values([
        emenda({
          codigo: "203100000031",
          portalSlug: PORTAL_INSTRUMENTO,
          pago: 1,
        }),
        emenda({
          codigo: "203100000032",
          portalSlug: PORTAL_INSTRUMENTO,
          pago: 1,
        }),
      ])
      .execute();
    await db
      .insertInto("fct_emendas_federais_instrumento")
      .values([
        instrumento({
          codigo: "203100000031",
          tipo: "convenio",
          numero: "1",
          objeto: "Pavimentacao de ruas",
        }),
        instrumento({
          codigo: "203100000031",
          tipo: "parceria",
          numero: "2",
          objeto:
            "Beneficiario de programa social JOAO DA SILVA 123.456.789-01",
        }),
        instrumento({
          codigo: "203100000031",
          tipo: "convenio",
          numero: "9",
          objeto: "De outro portal",
          portalSlug: `${PORTAL_INSTRUMENTO}_outro`,
        }),
      ])
      .execute();
  });

  afterAll(limparInstrumento);

  it("cada emenda traz só os seus convênios e parcerias, no mesmo portal, e emenda sem nenhum vem vazia", async () => {
    const { emendas } = await getEmendasFederais({
      portalSlug: PORTAL_INSTRUMENTO,
    });
    const porCodigo = Object.fromEntries(
      emendas.map((e) => [e.codigoEmenda, e.instrumentos]),
    );
    expect(porCodigo["203100000031"].map((i) => i.codigo)).toEqual(["1", "2"]);
    expect(porCodigo["203100000031"][0]).toMatchObject({
      tipo: "convenio",
      objeto: "Pavimentacao de ruas",
      valorInstrumento: 500,
      dataInicio: "2031-03-01",
    });
    expect(porCodigo["203100000032"]).toEqual([]);
  });

  it("o objeto com dado pessoal vira o texto neutro, no db", async () => {
    const { emendas } = await getEmendasFederais({
      portalSlug: PORTAL_INSTRUMENTO,
    });
    const parceria = emendas
      .find((e) => e.codigoEmenda === "203100000031")
      ?.instrumentos.find((i) => i.tipo === "parceria");
    expect(parceria?.objeto).toBe(TEXTO_OBJETO_NAO_EXIBIDO);
  });
});
