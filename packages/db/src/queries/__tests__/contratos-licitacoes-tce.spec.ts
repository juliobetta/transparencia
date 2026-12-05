import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "../../client";
import {
  getContratosLicitacoesTce,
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

async function limpar() {
  for (const tabela of ["fct_tcerj_contratos"] as const) {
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
  });

  afterAll(limpar);

  it("devolve vazio e sem erro para slug inválido", async () => {
    const resultado = await getContratosLicitacoesTce({ portalSlug: "" });
    expect(resultado.contratos).toEqual([]);
    expect(resultado.totais.quantidadeContratos).toBe(0);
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
    expect(resultado.totais).toMatchObject({
      quantidadeContratos: 2,
      valorContrato: 200,
      pagoContrato: 5050,
      pagoContratoSemConferir: 50,
      quantidadeValorAConferir: 1,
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

  it("sinaliza o corte da lista e mantém os totais completos", async () => {
    const resultado = await getContratosLicitacoesTce({
      portalSlug: PORTAL_TESTE,
      limit: 1,
    });
    expect(resultado.contratos).toHaveLength(1);
    expect(resultado.contratosTruncados).toBe(true);
    expect(resultado.totais.quantidadeContratos).toBe(2);
    expect(resultado.totais.pagoContrato).toBe(5050);
  });

  it("não sinaliza corte quando a lista cabe no limite", async () => {
    const resultado = await getContratosLicitacoesTce({
      portalSlug: PORTAL_TESTE,
    });
    expect(resultado.contratosTruncados).toBe(false);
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
  });

  describe("objeto com dado pessoal (regra provisória de LGPD)", () => {
    it("contrato: pessoa física mantém o objeto; só o padrão de beneficiário troca pelo texto neutro", async () => {
      const { contratos } = await getContratosLicitacoesTce({
        portalSlug: PORTAL_OBJETO,
      });
      const objetos = Object.fromEntries(
        contratos.map((item) => [item.contratoNumero, item.objeto]),
      );
      expect(objetos.o1).toBe("Aquisição de materiais");
      expect(objetos.o2).toBe(TEXTO_OBJETO_NAO_EXIBIDO);
      expect(objetos.o3).toBe(TEXTO_OBJETO_NAO_EXIBIDO);
      expect(objetos.o4).toBe("Serviço de limpeza urbana");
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
});

const PORTAL_PERCENTUAL = "portal_tce_area_teste";

describe("percentual pago do contrato", () => {
  beforeAll(async () => {
    await db
      .deleteFrom("fct_tcerj_contratos")
      .where("portal_slug", "=", PORTAL_PERCENTUAL)
      .execute();
    await db
      .insertInto("fct_tcerj_contratos")
      .values([
        contrato({
          portalSlug: PORTAL_PERCENTUAL,
          id: "p1",
          valor: 200,
          pago: 50,
        }),
        contrato({
          portalSlug: PORTAL_PERCENTUAL,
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
      .deleteFrom("fct_tcerj_contratos")
      .where("portal_slug", "=", PORTAL_PERCENTUAL)
      .execute();
  });

  it("percentual pago do contrato: nulo com o selo de conferência", async () => {
    const dados = await getContratosLicitacoesTce({
      portalSlug: PORTAL_PERCENTUAL,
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
      portalSlug: PORTAL_PERCENTUAL,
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
