import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "../../client";
import { getContratosLicitacoesTce } from "../contratos-licitacoes-tce";

const PORTAL_TESTE = "portal_tce_contratos_teste";
const OUTRO_PORTAL = "portal_tce_contratos_outro_teste";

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

function licitacao(portalSlug: string, id: string, unidade: string) {
  return {
    portal_slug: portalSlug,
    ano: 2031,
    id_registro: id,
    unidade_gestora: unidade,
    modalidade: "pregao_eletronico",
    tipo_licitacao: "menor_preco_p_item",
    valor_estimado: 1000,
    orcamento_sigiloso: false,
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
      .where("portal_slug", "in", [PORTAL_TESTE, OUTRO_PORTAL])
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
      ])
      .execute();
    await db
      .insertInto("fct_tcerj_licitacoes")
      .values([
        licitacao(PORTAL_TESTE, "l1", "FUNDO A"),
        licitacao(PORTAL_TESTE, "l2", "FUNDO B"),
        licitacao(OUTRO_PORTAL, "l9", "FUNDO Z"),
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
});
