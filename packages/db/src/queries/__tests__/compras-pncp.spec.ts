import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "../../client";
import { getComprasPncp } from "../compras-pncp";

const PORTAL_TESTE = "portal_pncp_compras_teste";
const OUTRO_PORTAL = "portal_pncp_compras_outro_teste";
const PORTAL_RICO = "portal_pncp_compras_rico_teste";

function compra(dados: {
  portalSlug: string;
  controle: string;
  ano?: number;
  publicacao?: string | null;
  estimado?: number | null;
  homologado?: number | null;
  situacao?: string;
  abertura?: string | null;
  registroDePrecos?: boolean | null;
  numeroCompra?: string | null;
  unidade?: string | null;
  razaoSocial?: string | null;
  linkSistemaOrigem?: string | null;
  origemDado?: "api_pncp" | "repositorio_comprasgov";
}) {
  return {
    portal_slug: dados.portalSlug,
    numero_controle_pncp: dados.controle,
    origem_dado: dados.origemDado ?? "api_pncp",
    ano: dados.ano ?? 2031,
    modalidade: "pregao_eletronico",
    situacao_compra: dados.situacao ?? "divulgada_no_pncp",
    data_abertura_proposta: dados.abertura ?? null,
    numero_compra: dados.numeroCompra ?? null,
    nome_unidade_orgao: dados.unidade ?? null,
    razao_social_orgao: dados.razaoSocial ?? null,
    link_sistema_origem: dados.linkSistemaOrigem ?? null,
    data_publicacao_pncp: dados.publicacao ?? null,
    valor_total_estimado: "estimado" in dados ? dados.estimado : 100,
    valor_total_homologado: dados.homologado ?? null,
    registro_de_precos:
      dados.registroDePrecos === undefined ? false : dados.registroDePrecos,
  };
}

async function limpar() {
  await db
    .deleteFrom("fct_pncp_compras")
    .where("portal_slug", "in", [PORTAL_TESTE, OUTRO_PORTAL, PORTAL_RICO])
    .execute();
  await db
    .deleteFrom("fct_pncp_cobertura_compras")
    .where("portal_slug", "in", [PORTAL_TESTE, OUTRO_PORTAL, PORTAL_RICO])
    .execute();
  await db
    .deleteFrom("fct_lacunas_conhecidas")
    .where("portal_slug", "in", [PORTAL_TESTE, OUTRO_PORTAL, PORTAL_RICO])
    .execute();
  await db
    .deleteFrom("fct_licitacoes_itens")
    .where("portal_slug", "in", [PORTAL_RICO, OUTRO_PORTAL])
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

  describe("cabeçalho para a tela", () => {
    const base = { portalSlug: PORTAL_RICO, ano: 2032 };
    const buscar = async (controle: string) => {
      const { compras } = await getComprasPncp({ portalSlug: PORTAL_RICO });
      const encontrada = compras.find((c) => c.numeroControlePncp === controle);
      if (!encontrada) throw new Error(`compra ${controle} ausente`);
      return encontrada;
    };

    beforeAll(async () => {
      await db
        .insertInto("fct_pncp_compras")
        .values([
          compra({
            ...base,
            controle: "11111111000111-1-000007/2032",
            situacao: "homologado",
            estimado: 1000,
            homologado: 800,
            abertura: "2032-03-10T14:30:00",
            publicacao: "2032-03-01",
            numeroCompra: "7",
            unidade: "FUNDO MUNICIPAL DE SAÚDE DE X",
            razaoSocial: "MUNICIPIO DE X",
            linkSistemaOrigem: "https://pncp.gov.br/app/editais/1/2032/7",
          }),
          compra({
            ...base,
            controle: "mal-formado",
            situacao: "homologado",
            estimado: 10,
            homologado: 10,
          }),
          compra({
            ...base,
            controle: "e-nulo",
            situacao: "homologado",
            estimado: null,
            homologado: 5,
            publicacao: "2032-01-01",
          }),
          compra({
            ...base,
            controle: "e-zero",
            situacao: "homologado",
            estimado: 0,
            homologado: 5,
          }),
          compra({
            ...base,
            controle: "h-nulo",
            situacao: "homologado",
            estimado: 10,
            homologado: null,
          }),
          compra({
            ...base,
            controle: "h-zero",
            situacao: "homologado",
            estimado: 10,
            homologado: 0,
          }),
          compra({
            ...base,
            controle: "h-maior",
            situacao: "homologado",
            estimado: 10,
            homologado: 15,
          }),
          compra({
            ...base,
            controle: "h-igual",
            situacao: "homologado",
            estimado: 10,
            homologado: 10,
          }),
          compra({
            ...base,
            controle: "srp-igual",
            situacao: "homologado",
            estimado: 10,
            homologado: 10,
            registroDePrecos: true,
          }),
          compra({
            ...base,
            controle: "srp-desconhecido-igual",
            situacao: "homologado",
            estimado: 10,
            homologado: 10,
            registroDePrecos: null,
          }),
          compra({
            ...base,
            controle: "srp-desconhecido-menor",
            situacao: "homologado",
            estimado: 10,
            homologado: 5,
            registroDePrecos: null,
          }),
          compra({
            ...base,
            controle: "revogada",
            situacao: "anulado_revogado_cancelado",
            estimado: 10,
            homologado: 5,
          }),
          compra({
            ...base,
            controle: "srp",
            situacao: "homologado",
            estimado: 10,
            homologado: 5,
            registroDePrecos: true,
          }),
          compra({
            ...base,
            controle: "so-comprasgov-9",
            origemDado: "repositorio_comprasgov",
            situacao: "homologado",
            estimado: 5000,
            homologado: 4000,
            numeroCompra: "9",
          }),
          compra({
            ...base,
            controle: "com-itens",
            situacao: "homologado",
            estimado: 100,
            homologado: 70,
            numeroCompra: "9",
            linkSistemaOrigem: "https://www.portaldecompraspublicas.com.br/x",
          }),
        ])
        .execute();
      await db
        .insertInto("fct_licitacoes_itens")
        .values([
          {
            portal_slug: PORTAL_RICO,
            ano: 2032,
            origem_dado: "api_pncp",
            item_id: "teste-rico-9",
            numero_controle_pncp: "teste-rico-9",
            modalidade: "pregao_eletronico",
            licitacao_numero: "9",
            numero_item: 1,
            valor_total_estimado: 100,
            valor_total_homologado: 70,
          },
          {
            portal_slug: PORTAL_RICO,
            ano: 2032,
            origem_dado: "repositorio_comprasgov",
            item_id: "teste-rico-cg-9",
            numero_controle_pncp: "teste-rico-cg-9",
            modalidade: "pregao_eletronico",
            licitacao_numero: "9",
            numero_item: 1,
            valor_total_estimado: 5000,
            valor_total_homologado: 4000,
          },
          {
            portal_slug: OUTRO_PORTAL,
            ano: 2032,
            origem_dado: "api_pncp",
            item_id: "teste-outro-7",
            numero_controle_pncp: "teste-outro-7",
            modalidade: "pregao_eletronico",
            licitacao_numero: "7",
            numero_item: 1,
            valor_total_estimado: 100,
            valor_total_homologado: 1,
          },
        ])
        .execute();
    });

    it("normaliza a caixa do órgão sem restaurar acentos e preserva siglas", async () => {
      const compraCompleta = await buscar("11111111000111-1-000007/2032");
      expect(compraCompleta.orgao).toEqual({
        unidade: "Fundo Municipal de Saúde de X",
        razaoSocial: "Municipio de X",
      });
      expect((await buscar("srp")).orgao).toEqual({
        unidade: null,
        razaoSocial: null,
      });
    });

    it("escolhe abertura quando existe e publicação quando não", async () => {
      expect(
        (await buscar("11111111000111-1-000007/2032")).dataPrincipal,
      ).toEqual({
        tipo: "abertura_propostas",
        data: "2032-03-10",
      });
      expect((await buscar("e-nulo")).dataPrincipal?.tipo).toBe("publicacao");
      expect((await buscar("h-nulo")).dataPrincipal).toBeNull();
    });

    it("calcula a economia só com homologada, estimado positivo e homologado menor", async () => {
      const completa = await buscar("11111111000111-1-000007/2032");
      expect(completa.valorHomologadoSituacao).toBe("com_economia");
      expect(completa.economia?.valor).toBe(200);
      expect(completa.economia?.percentual).toBeCloseTo(20);
      const semPercentual = await Promise.all(
        ["e-nulo", "e-zero", "h-nulo", "revogada", "srp"].map(buscar),
      );
      semPercentual.forEach((c) => {
        expect(c.economia).toBeNull();
        expect(c.valorHomologadoSituacao).toBe("nao_informado");
      });
      const igual = await buscar("mal-formado");
      expect(igual.economia).toBeNull();
      expect(igual.valorHomologadoSituacao).toBe("sem_economia");
    });

    it("distingue homologado zero e acima do estimado, sem economia negativa", async () => {
      const zero = await buscar("h-zero");
      expect(zero.valorHomologadoSituacao).toBe("sem_contratacao_registrada");
      expect(zero.economia).toBeNull();
      const maior = await buscar("h-maior");
      expect(maior.valorHomologadoSituacao).toBe("acima_do_estimado");
      expect(maior.economia).toBeNull();
    });

    it("marca sem economia só com homologada, fora de registro de preços e com os dois valores iguais", async () => {
      const igual = await buscar("h-igual");
      expect(igual.valorHomologadoSituacao).toBe("sem_economia");
      expect(igual.economia).toBeNull();
      const registroDePrecos = await buscar("srp-igual");
      expect(registroDePrecos.valorHomologadoSituacao).toBe("nao_informado");
    });

    it("trata registro de preços desconhecido como desconhecido: sem economia, sem alerta e sem selo", async () => {
      const igual = await buscar("srp-desconhecido-igual");
      const menor = await buscar("srp-desconhecido-menor");
      expect(igual.registroDePrecos).toBeNull();
      expect(igual.valorHomologadoSituacao).toBe("nao_informado");
      expect(menor.valorHomologadoSituacao).toBe("nao_informado");
      expect(menor.economia).toBeNull();
      expect(menor.anomaliaDesconto).toEqual({ situacao: "nao_avaliada" });
    });

    it("monta o link do PNCP só quando o número de controle tem o formato esperado", async () => {
      expect((await buscar("11111111000111-1-000007/2032")).linkPncp).toBe(
        "https://pncp.gov.br/app/editais/11111111000111/2032/7",
      );
      expect((await buscar("mal-formado")).linkPncp).toBeNull();
    });

    it("só expõe o link do sistema de origem quando não é do PNCP", async () => {
      expect(
        (await buscar("11111111000111-1-000007/2032")).linkSistemaOrigem,
      ).toBeNull();
      expect((await buscar("com-itens")).linkSistemaOrigem).toBe(
        "https://www.portaldecompraspublicas.com.br/x",
      );
    });

    it("marca a anomalia como não avaliada sem itens e usa a soma dos itens do próprio município", async () => {
      expect((await buscar("srp")).anomaliaDesconto).toEqual({
        situacao: "nao_avaliada",
      });
      expect(
        (await buscar("11111111000111-1-000007/2032")).anomaliaDesconto,
      ).toEqual({
        situacao: "nao_avaliada",
      });
      // compra do ComprasGov nunca é avaliada, e seus itens não entram na soma da compra da API de mesmo número
      expect((await buscar("so-comprasgov-9")).anomaliaDesconto).toEqual({
        situacao: "nao_avaliada",
      });
      const comItens = await buscar("com-itens");
      expect(comItens.anomaliaDesconto).toEqual({
        situacao: "avaliada",
        somaEstimadaItens: 100,
        somaHomologadaItens: 70,
        percentualDesconto: 30,
      });
    });
  });

  it("informa o último ano com compras só quando o ano pedido vem vazio", async () => {
    const vazio = await getComprasPncp({ portalSlug: PORTAL_RICO, ano: 2020 });
    expect(vazio.compras).toEqual([]);
    expect(vazio.ultimoAnoComCompras).toBe(2032);
    const cheio = await getComprasPncp({ portalSlug: PORTAL_RICO, ano: 2032 });
    expect(cheio.ultimoAnoComCompras).toBeNull();
    const semNenhuma = await getComprasPncp({
      portalSlug: "portal_inexistente_teste",
    });
    expect(semNenhuma.ultimoAnoComCompras).toBeNull();
  });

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

  describe("origem e cobertura das compras", () => {
    const PORTAL_SO_COMPRASGOV = PORTAL_RICO;

    it("expõe a origem de cada compra e a cobertura calculada no dbt", async () => {
      await db
        .insertInto("fct_pncp_cobertura_compras")
        .values([
          {
            portal_slug: PORTAL_TESTE,
            cobertura_compras: "pncp_completo",
            total_compras_api_pncp: 2,
            total_compras_repositorio_comprasgov: 0,
          },
        ])
        .execute();
      const resultado = await getComprasPncp({ portalSlug: PORTAL_TESTE });
      expect(resultado.coberturaCompras).toBe("pncp_completo");
      expect(resultado.avisoCoberturaCompras).toBeNull();
      expect(
        resultado.compras.every((item) => item.origemDado === "api_pncp"),
      ).toBe(true);
    });

    it("cidade só com ComprasGov traz o aviso vigente da lacuna e a origem do repositório", async () => {
      await db
        .insertInto("fct_pncp_cobertura_compras")
        .values({
          portal_slug: OUTRO_PORTAL,
          cobertura_compras: "somente_comprasgov",
          total_compras_api_pncp: 0,
          total_compras_repositorio_comprasgov: 1,
        })
        .execute();
      await db
        .insertInto("fct_pncp_compras")
        .values(
          compra({
            portalSlug: OUTRO_PORTAL,
            controle: "cg1",
            origemDado: "repositorio_comprasgov",
          }),
        )
        .execute();
      await db
        .insertInto("fct_lacunas_conhecidas")
        .values({
          id_registro: `${OUTRO_PORTAL}-compras_somente_comprasgov`,
          portal_slug: OUTRO_PORTAL,
          codigo: "compras_somente_comprasgov",
          fonte: "pncp",
          tipo: "lacuna",
          texto_cidadao: "aviso do comprasgov",
          vigencia_inicio: "2026-12-01",
          vigencia_fim: null,
        })
        .execute();
      const resultado = await getComprasPncp({ portalSlug: OUTRO_PORTAL });
      expect(resultado.coberturaCompras).toBe("somente_comprasgov");
      expect(resultado.avisoCoberturaCompras).toBe("aviso do comprasgov");
      expect(resultado.compras[0].origemDado).toBe("repositorio_comprasgov");
    });

    it("cidade sem registro de cobertura cai no caso cauteloso", async () => {
      const resultado = await getComprasPncp({
        portalSlug: PORTAL_SO_COMPRASGOV,
      });
      expect(resultado.coberturaCompras).toBe("somente_comprasgov");
    });
  });
});
