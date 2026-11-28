import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "../../client";
import {
  getContratosLicitacoesTce,
  getLicitacoesTcePorArea,
  PADRAO_OBJETO_COM_DADO_PESSOAL,
  TEXTO_OBJETO_NAO_EXIBIDO,
} from "../contratos-licitacoes-tce";

const PORTAL_TESTE = "portal_tce_contratos_teste";
const OUTRO_PORTAL = "portal_tce_contratos_outro_teste";
const PORTAL_OBJETO = "portal_tce_contratos_objeto_teste";

function contrato(dados: {
  portalSlug: string;
  id: string;
  ano?: number;
  unidade?: string;
  valor?: number;
  pago?: number;
  conferir?: string | null;
  assinatura?: string | null;
  documento?: string | null;
  contratado?: string;
  objeto?: string | null;
}) {
  return {
    portal_slug: dados.portalSlug,
    ano: dados.ano ?? 2031,
    id_registro: dados.id,
    unidade_gestora: dados.unidade ?? "24",
    numero_contrato: dados.id,
    contratado: dados.contratado ?? "Fornecedor Teste LTDA",
    documento_contratado:
      dados.documento === undefined ? "12.345.678/0001-90" : dados.documento,
    modalidade: "pregao_eletronico",
    tipo_contrato: "servicos",
    objeto: dados.objeto === undefined ? "Serviço de limpeza" : dados.objeto,
    valor_contrato: dados.valor ?? 100,
    empenhado_contrato: dados.valor ?? 100,
    liquidado_contrato: dados.pago ?? 50,
    pago_contrato: dados.pago ?? 50,
    valor_a_conferir: dados.conferir !== undefined && dados.conferir !== null,
    motivo_valor_a_conferir: dados.conferir ?? null,
    data_assinatura_contrato: dados.assinatura ?? null,
    quantidade_linhas_repetidas: 1,
  };
}

function licitacao(
  portalSlug: string,
  id: string,
  extra: {
    unidade?: string;
    objeto?: string | null;
    sigiloso?: boolean;
    valor?: number | null;
  } = {},
) {
  return {
    objeto: extra.objeto ?? "Aquisição de material",
    portal_slug: portalSlug,
    ano: 2031,
    id_registro: id,
    unidade_gestora: extra.unidade ?? "FUNDO A",
    modalidade: "pregao_eletronico",
    tipo_licitacao: "menor_preco_p_item",
    valor_estimado: extra.valor === undefined ? 1000 : extra.valor,
    orcamento_sigiloso: extra.sigiloso ?? false,
    adiada_sem_data: false,
    quantidade_linhas_repetidas: 1,
  };
}

async function limpar() {
  for (const tabela of [
    "fct_tcerj_contratos",
    "fct_tcerj_licitacoes",
    "fct_tcerj_completude",
  ] as const) {
    await db
      .deleteFrom(tabela)
      .where("portal_slug", "in", [PORTAL_TESTE, OUTRO_PORTAL, PORTAL_OBJETO])
      .execute();
  }
}

describe("getContratosLicitacoesTce", () => {
  beforeAll(async () => {
    await limpar();
    await db
      .insertInto("fct_tcerj_contratos")
      .values([
        contrato({ portalSlug: PORTAL_TESTE, id: "c1" }),
        contrato({
          portalSlug: PORTAL_TESTE,
          id: "c2",
          valor: 100,
          pago: 5000,
          conferir: "pago_acima_da_escala",
          assinatura: "2031-05-01",
          documento: null,
        }),
        contrato({
          portalSlug: OUTRO_PORTAL,
          id: "c3",
          contratado: "JOAO DA SILVA 123.456.789-01",
          documento: "12345678000190",
          assinatura: "2031-01-01",
        }),
        contrato({ portalSlug: OUTRO_PORTAL, id: "c9", valor: 999999 }),
        contrato({
          portalSlug: PORTAL_OBJETO,
          id: "o1",
          documento: null,
          objeto: "Aquisição de materiais",
        }),
        contrato({
          portalSlug: PORTAL_OBJETO,
          id: "o2",
          objeto:
            "Pagamento de ALUGUEL SOCIAL à genitora do infante, conforme Processo Judicial",
        }),
        contrato({
          portalSlug: PORTAL_OBJETO,
          id: "o3",
          objeto:
            "Concessão de benefício eventual ao beneficiário CPF 000.000.000-00",
        }),
        contrato({
          portalSlug: PORTAL_OBJETO,
          id: "o4",
          objeto: "Serviço de limpeza urbana",
        }),
      ])
      .execute();
    await db
      .insertInto("fct_tcerj_licitacoes")
      .values([
        licitacao(PORTAL_TESTE, "l1"),
        licitacao(PORTAL_TESTE, "l2", { unidade: "FUNDO B" }),
        licitacao(OUTRO_PORTAL, "l9", { unidade: "FUNDO Z" }),
        licitacao(PORTAL_OBJETO, "ol1", {
          objeto: "Locação de imóvel para aluguel social",
          valor: 500,
        }),
        licitacao(PORTAL_OBJETO, "ol2", {
          sigiloso: true,
          valor: 7777,
        }),
        licitacao(PORTAL_OBJETO, "ol3", { valor: 0 }),
        licitacao(PORTAL_OBJETO, "ol4", { valor: null }),
      ])
      .execute();
    await db
      .insertInto("fct_tcerj_completude")
      .values([
        {
          portal_slug: PORTAL_TESTE,
          ano: 2031,
          unidades_contratos: 1,
          unidades_licitacoes: 2,
          completude_parcial: true,
        },
      ])
      .execute();
  });

  afterAll(limpar);

  it("devolve vazio e sem erro para slug inválido", async () => {
    const resultado = await getContratosLicitacoesTce({ portalSlug: "" });
    expect(resultado.contratos).toEqual([]);
    expect(resultado.totais.quantidadeContratos).toBe(0);
    expect(resultado.completude.parcial).toBe(false);
  });

  it("identifica a fonte e que o dado é declarado pelo município", async () => {
    const resultado = await getContratosLicitacoesTce({
      portalSlug: PORTAL_TESTE,
    });
    expect(resultado.fonte).toBe("tce_estadual");
    expect(resultado.declaradoPeloMunicipio).toBe(true);
  });

  it("isola o portal e mantém o valor fora da escala dentro do total, com o selo", async () => {
    const resultado = await getContratosLicitacoesTce({
      portalSlug: PORTAL_TESTE,
    });
    expect(resultado.contratos).toHaveLength(2);
    expect(resultado.licitacoes).toHaveLength(2);
    expect(resultado.totais).toMatchObject({
      quantidadeContratos: 2,
      valorContrato: 200,
      pagoContrato: 5050,
      pagoContratoSemConferir: 50,
      quantidadeValorAConferir: 1,
      quantidadeLicitacoes: 2,
      valorEstimadoLicitacoes: 2000,
    });
    const marcado = resultado.contratos.find((item) => item.valorAConferir);
    expect(marcado).toMatchObject({
      contratoNumero: "c2",
      pagoContrato: 5000,
      motivoValorAConferir: "pago_acima_da_escala",
    });
  });

  it("sem contrato marcado, o pago sem conferir é igual ao pago", async () => {
    const resultado = await getContratosLicitacoesTce({
      portalSlug: PORTAL_TESTE,
      ano: 2031,
    });
    const semMarcados = resultado.contratos.filter(
      (item) => !item.valorAConferir,
    );
    expect(semMarcados).toHaveLength(1);
    const outro = await getContratosLicitacoesTce({
      portalSlug: OUTRO_PORTAL,
    });
    expect(outro.totais.quantidadeValorAConferir).toBe(0);
    expect(outro.totais.pagoContratoSemConferir).toBe(
      outro.totais.pagoContrato,
    );
  });

  it("fornecedor: só CNPJ traz nome e documento (só dígitos); sem CNPJ é pessoa física sem nome nem documento", async () => {
    const { contratos } = await getContratosLicitacoesTce({
      portalSlug: PORTAL_TESTE,
    });
    expect(
      contratos.find((item) => item.contratoNumero === "c1"),
    ).toMatchObject({
      tipoFornecedor: "pessoa_juridica",
      fornecedorNome: "Fornecedor Teste LTDA",
      fornecedorDocumento: "12345678000190",
    });
    expect(
      contratos.find((item) => item.contratoNumero === "c2"),
    ).toMatchObject({
      tipoFornecedor: "pessoa_fisica",
      fornecedorNome: null,
      fornecedorDocumento: null,
    });
  });

  it("CNPJ com CPF no nome (empresário individual) vira pessoa física, sem nome nem documento", async () => {
    const { contratos } = await getContratosLicitacoesTce({
      portalSlug: OUTRO_PORTAL,
    });
    expect(
      contratos.find((item) => item.contratoNumero === "c3"),
    ).toMatchObject({
      tipoFornecedor: "pessoa_fisica",
      fornecedorNome: null,
      fornecedorDocumento: null,
    });
  });

  it("entrega a completude como estimativa derivada, com a explicação do cálculo", async () => {
    const { completude } = await getContratosLicitacoesTce({
      portalSlug: PORTAL_TESTE,
    });
    expect(completude.estimativa).toBe(true);
    expect(completude.parcial).toBe(true);
    expect(completude.anos).toEqual([
      { ano: 2031, unidadesContratos: 1, unidadesLicitacoes: 2, parcial: true },
    ]);
    expect(completude.explicacao).toMatch(/^Estimativa:/);
  });

  it("sinaliza o corte da lista e mantém os totais completos", async () => {
    const resultado = await getContratosLicitacoesTce({
      portalSlug: PORTAL_TESTE,
      limit: 1,
    });
    expect(resultado.contratos).toHaveLength(1);
    expect(resultado.contratosTruncados).toBe(true);
    expect(resultado.licitacoesTruncadas).toBe(true);
    expect(resultado.totais.quantidadeContratos).toBe(2);
    expect(resultado.totais.pagoContrato).toBe(5050);
  });

  it("não sinaliza corte quando a lista cabe no limite", async () => {
    const resultado = await getContratosLicitacoesTce({
      portalSlug: PORTAL_TESTE,
    });
    expect(resultado.contratosTruncados).toBe(false);
    expect(resultado.licitacoesTruncadas).toBe(false);
  });

  it("põe contrato sem data de assinatura depois dos datados", async () => {
    const resultado = await getContratosLicitacoesTce({
      portalSlug: PORTAL_TESTE,
    });
    expect(resultado.contratos.map((item) => item.contratoNumero)).toEqual([
      "c2",
      "c1",
    ]);
  });

  it("filtra por ano", async () => {
    const resultado = await getContratosLicitacoesTce({
      portalSlug: PORTAL_TESTE,
      ano: 2030,
    });
    expect(resultado.contratos).toEqual([]);
    expect(resultado.completude.anos).toEqual([]);
  });

  describe("objeto com dado pessoal (regra provisória de LGPD)", () => {
    it("contrato: pessoa física e padrão de beneficiário trocam o objeto pelo texto neutro", async () => {
      const { contratos } = await getContratosLicitacoesTce({
        portalSlug: PORTAL_OBJETO,
      });
      const objetos = Object.fromEntries(
        contratos.map((item) => [item.contratoNumero, item.objeto]),
      );
      expect(objetos.o1).toBe(TEXTO_OBJETO_NAO_EXIBIDO);
      expect(objetos.o2).toBe(TEXTO_OBJETO_NAO_EXIBIDO);
      expect(objetos.o3).toBe(TEXTO_OBJETO_NAO_EXIBIDO);
      expect(objetos.o4).toBe("Serviço de limpeza urbana");
    });

    it("licitação: mesmo padrão no objeto", async () => {
      const { licitacoes } = await getContratosLicitacoesTce({
        portalSlug: PORTAL_OBJETO,
      });
      expect(licitacoes.find((item) => item.idRegistro === "ol1")?.objeto).toBe(
        TEXTO_OBJETO_NAO_EXIBIDO,
      );
      expect(licitacoes.find((item) => item.idRegistro === "ol3")?.objeto).toBe(
        "Aquisição de material",
      );
    });

    const semAcento = (texto: string) =>
      texto
        .normalize("NFD")
        .replace(/\p{Diacritic}/gu, "")
        .toLowerCase();

    it.each([
      "genitora do infante",
      "Processo Judicial nº 1",
      "ALUGUEL SOCIAL",
      "beneficiário de ALUGUE SOCIAL",
      "Benefício Eventual",
      "representante legal",
      "CPF 123",
      "home care aos pacientes Fulano de Tal Souza e Beltrano Lima, em atendimento aos mandados judiciais dos processos 0001",
      "serviço de HOME CARE pacientes E.G.LE e S.M.A",
      "pacientes X.Y.Z",
      "atender mandado judicial",
    ])("casa o padrão: %s", (texto) => {
      expect(PADRAO_OBJETO_COM_DADO_PESSOAL.test(semAcento(texto))).toBe(true);
    });

    it.each([
      "Aquisição de medicamentos para a farmácia judicial",
      "refeições destinadas a pacientes internados",
      "medicamentos para os pacientes do CAPS",
      "fornecimento de gases medicinais para pacientes atendidos",
      "pacientes atendidos pela UPA",
      "leitos para atendimento dos pacientes portadores de doença",
      "transporte de pacientes para tratamento",
      "posto de urgência (PU) e centro de dados (P.U)",
      "serviço de limpeza urbana",
    ])("não casa (segue visível): %s", (texto) => {
      expect(PADRAO_OBJETO_COM_DADO_PESSOAL.test(semAcento(texto))).toBe(false);
    });
  });

  describe("orçamento sigiloso", () => {
    it("o valor nunca sai do db; fora do total; 0,00 e ausente viram sem valor informado", async () => {
      const resultado = await getContratosLicitacoesTce({
        portalSlug: PORTAL_OBJETO,
      });
      const porId = Object.fromEntries(
        resultado.licitacoes.map((item) => [item.idRegistro, item]),
      );
      expect(porId.ol2).toMatchObject({
        orcamentoSigiloso: true,
        valorEstimado: null,
      });
      expect(JSON.stringify(resultado)).not.toContain("7777");
      expect(porId.ol3?.valorEstimado).toBeNull();
      expect(porId.ol4?.valorEstimado).toBeNull();
      expect(porId.ol1?.valorEstimado).toBe(500);
      expect(resultado.totais.valorEstimadoLicitacoes).toBe(500);
      expect(resultado.totais.quantidadeLicitacoes).toBe(4);
      expect(resultado.totais.quantidadeLicitacoesSigilosas).toBe(1);
    });
  });
});

const PORTAL_AREA = "portal_tce_area_teste";

describe("getLicitacoesTcePorArea e percentual pago do contrato", () => {
  beforeAll(async () => {
    await db
      .deleteFrom("fct_tcerj_licitacoes")
      .where("portal_slug", "=", PORTAL_AREA)
      .execute();
    await db
      .deleteFrom("fct_tcerj_contratos")
      .where("portal_slug", "=", PORTAL_AREA)
      .execute();
    await db
      .insertInto("fct_tcerj_licitacoes")
      .values([
        {
          ...licitacao(PORTAL_AREA, "a1", { unidade: "FUNDO MUN SAUDE X" }),
          area_unidade_gestora: "saude",
        },
        {
          ...licitacao(PORTAL_AREA, "a2", { unidade: "FUNDO MUN EDUCACAO X" }),
          area_unidade_gestora: "educacao",
        },
        {
          ...licitacao(PORTAL_AREA, "a3", { unidade: "PREFEITURA X" }),
          area_unidade_gestora: "outras",
        },
      ])
      .execute();
    await db
      .insertInto("fct_tcerj_contratos")
      .values([
        contrato({ portalSlug: PORTAL_AREA, id: "p1", valor: 200, pago: 50 }),
        contrato({
          portalSlug: PORTAL_AREA,
          id: "p2",
          valor: 100,
          pago: 5000,
          conferir: "pago_acima_da_escala",
        }),
      ])
      .execute();
  });

  afterAll(async () => {
    await db
      .deleteFrom("fct_tcerj_licitacoes")
      .where("portal_slug", "=", PORTAL_AREA)
      .execute();
    await db
      .deleteFrom("fct_tcerj_contratos")
      .where("portal_slug", "=", PORTAL_AREA)
      .execute();
  });

  it("devolve só as licitações da área pedida, no ano e no portal", async () => {
    const resultado = await getLicitacoesTcePorArea({
      portalSlug: PORTAL_AREA,
      ano: 2031,
      area: "saude",
    });
    expect(resultado.quantidadeLicitacoes).toBe(1);
    expect(resultado.licitacoes.map((item) => item.idRegistro)).toEqual(["a1"]);
    expect(resultado.licitacoes[0].areaUnidadeGestora).toBe("saude");
  });

  it("outro portal ou ano sem licitação da área devolve vazio", async () => {
    const outroAno = await getLicitacoesTcePorArea({
      portalSlug: PORTAL_AREA,
      ano: 2030,
      area: "saude",
    });
    expect(outroAno.licitacoes).toEqual([]);
  });

  it("percentual pago do contrato: nulo com o selo de conferência", async () => {
    const dados = await getContratosLicitacoesTce({
      portalSlug: PORTAL_AREA,
      ano: 2031,
    });
    const porId = new Map(
      dados.contratos.map((item) => [item.idRegistro, item]),
    );
    expect(porId.get("p1")?.percentualPagoContrato).toBe(25);
    expect(porId.get("p2")?.percentualPagoContrato).toBeNull();
  });

  it("lista os contratos em conferência mesmo quando ficam fora da lista cortada", async () => {
    const dados = await getContratosLicitacoesTce({
      portalSlug: PORTAL_AREA,
      ano: 2031,
      limit: 1,
    });
    expect(dados.contratos.map((item) => item.idRegistro)).toEqual(["p1"]);
    expect(dados.contratosEmConferencia.map((item) => item.idRegistro)).toEqual(
      ["p2"],
    );
    expect(dados.totais.quantidadeValorAConferir).toBe(1);
  });
});
