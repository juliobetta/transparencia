import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupFixtures,
  createFixturePortalSlug,
  seedDespesa,
  seedDimOrgao,
  seedLicitacao,
  seedLicitacaoItem,
} from "../../../tests/fixtures/seed";
import { PORTAL_SLUG, TEST_YEAR } from "../../test-helpers";
import {
  getAdesaoDeAtaMetrics,
  getAdesaoExternaMetrics,
  getAnomaliasContratuaisMetrics,
  getDistribucaoModalidadesMetrics,
  getLicitacaoByNumero,
  getLicitacaoGapsMetrics,
  getLicitacaoItens,
  getLicitacaoItensBatch,
  getLicitacoesEmAndamentoMetrics,
  toIsoDateString,
} from "../licitacoes-metrics";

const FIXTURE_PORTAL = createFixturePortalSlug();

afterEach(async () => {
  await cleanupFixtures(FIXTURE_PORTAL);
});

describe("licitacoes-metrics", () => {
  it("deve buscar métricas de Licitações via leitores atômicos *-metrics", async () => {
    const gaps = await getLicitacaoGapsMetrics(PORTAL_SLUG, TEST_YEAR);
    expect(Array.isArray(gaps)).toBe(true);

    const modalidades = await getDistribucaoModalidadesMetrics(
      PORTAL_SLUG,
      TEST_YEAR,
    );
    expect(Array.isArray(modalidades)).toBe(true);

    const adesao = await getAdesaoDeAtaMetrics(PORTAL_SLUG, TEST_YEAR);
    expect(adesao).toBeDefined();
    expect(typeof adesao.quantidade).toBe("number");

    const adesaoExt = await getAdesaoExternaMetrics(PORTAL_SLUG, TEST_YEAR);
    expect(adesaoExt).toBeDefined();

    const anomalias = await getAnomaliasContratuaisMetrics(
      PORTAL_SLUG,
      TEST_YEAR,
    );
    expect(anomalias).toBeDefined();
    expect(Array.isArray(anomalias.fracionamento)).toBe(true);
  });

  it("deve conter o limite_dispensa pré-calculado pelo dbt mart nos gaps sem licitação", async () => {
    const gaps = await getLicitacaoGapsMetrics(PORTAL_SLUG, TEST_YEAR);
    if (gaps.length > 0) {
      expect(typeof gaps[0].limiteDispensa).toBe("number");
      expect(gaps[0].limiteDispensa).toBeGreaterThan(0);
    }
  });

  describe("getLicitacoesEmAndamentoMetrics", () => {
    it("deve retornar array vazio para portalSlug inválido ou vazio", async () => {
      expect(await getLicitacoesEmAndamentoMetrics("")).toEqual([]);
      expect(await getLicitacoesEmAndamentoMetrics("   ")).toEqual([]);
      // @ts-expect-error teste com valor inválido em tempo de execução
      expect(await getLicitacoesEmAndamentoMetrics(null)).toEqual([]);
    });

    it("deve retornar array vazio para ano NaN ou empresaIds vazio", async () => {
      expect(
        await getLicitacoesEmAndamentoMetrics(FIXTURE_PORTAL, {
          ano: Number.NaN,
        }),
      ).toEqual([]);
      expect(
        await getLicitacoesEmAndamentoMetrics(FIXTURE_PORTAL, {
          empresaIds: [],
        }),
      ).toEqual([]);
    });

    it("somenteDerivadasDosEmpenhos lista só as derivadas, fora da lista de andamento", async () => {
      await seedLicitacao({
        portalSlug: FIXTURE_PORTAL,
        ano: 2026,
        empresaId: "1",
        licitacaoNumero: "000480",
        modalidade: "pregao_eletronico",
        objeto: "Aquisição de equipamentos",
        situacao: "",
        situacaoCodigo: "nao_informada",
        fonteObjeto: "empenhos_do_portal",
        valorEmpenhadoLiquido: 100,
      });
      await seedLicitacao({
        portalSlug: FIXTURE_PORTAL,
        ano: 2026,
        empresaId: "1",
        licitacaoNumero: "000481",
        modalidade: "pregao_eletronico",
        objeto: "Locação de veículos",
        situacao: "Em Andamento",
        situacaoCodigo: "em_andamento",
        fonteObjeto: "municipal",
      });

      const derivadas = await getLicitacoesEmAndamentoMetrics(FIXTURE_PORTAL, {
        ano: 2026,
        somenteDerivadasDosEmpenhos: true,
      });
      const emAndamento = await getLicitacoesEmAndamentoMetrics(
        FIXTURE_PORTAL,
        { ano: 2026 },
      );

      expect(derivadas.map((l) => l.licitacaoNumero)).toEqual(["000480"]);
      expect(emAndamento.map((l) => l.licitacaoNumero)).toEqual(["000481"]);
    });

    it("deve filtrar apenas licitações em andamento/abertas e ignorar concluídas", async () => {
      await seedLicitacao({
        portalSlug: FIXTURE_PORTAL,
        ano: 2024,
        empresaId: "1",
        licitacaoNumero: "001/2024",
        modalidade: "Pregao Eletronico",
        objeto: "Aquisição de medicamentos para UBS",
        discriminacao: "Medicamentos de atenção básica",
        valor: 150000.5,
        situacao: "Em Andamento",
        dataAbertura: "2024-05-10",
        carona: "Nao",
      });

      await seedLicitacao({
        portalSlug: FIXTURE_PORTAL,
        ano: 2024,
        empresaId: "1",
        licitacaoNumero: "002/2024",
        modalidade: "Concorrencia",
        objeto: "Reforma de escola municipal",
        valor: 500000,
        situacao: "em_andamento",
        dataAbertura: "2024-06-15",
      });

      await seedLicitacao({
        portalSlug: FIXTURE_PORTAL,
        ano: 2024,
        empresaId: "1",
        licitacaoNumero: "003/2024",
        modalidade: "Pregao",
        objeto: "Serviço de limpeza já concluído",
        valor: 80000,
        situacao: "homologada",
        dataAbertura: "2024-01-10",
      });

      const resultado = await getLicitacoesEmAndamentoMetrics(FIXTURE_PORTAL);

      expect(resultado).toHaveLength(2);

      // Ordenadas por data_abertura desc: 2024-06-15 antes de 2024-05-10
      expect(resultado[0].licitacaoNumero).toBe("002/2024");
      expect(resultado[0].situacao).toBe("em_andamento");
      expect(resultado[0].valor).toBe(500000);

      expect(resultado[1].licitacaoNumero).toBe("001/2024");
      expect(resultado[1].situacao).toBe("em_andamento");
      expect(resultado[1].valor).toBe(150000.5);
      expect(resultado[1].discriminacao).toBe("Medicamentos de atenção básica");
      expect(resultado[1].dataAbertura).toBe("2024-05-10");

      // Validar DTOs em camelCase e modalidade em snake_case
      const item = resultado[0];
      expect(item).toHaveProperty("licitacaoId");
      expect(item.portalSlug).toBe(FIXTURE_PORTAL);
      expect(item.ano).toBe(2024);
      expect(item.empresaId).toBe("1");
      expect(resultado[1].modalidade).toBe("pregao_eletronico");
    });

    it("deve preservar valor nulo, casar situacao com espacos e aplicar desempate deterministico", async () => {
      await seedLicitacao({
        licitacaoId: "lic_b",
        portalSlug: FIXTURE_PORTAL,
        ano: 2024,
        empresaId: "1",
        licitacaoNumero: "100/2024",
        modalidade: " Tomada De Preco ",
        objeto: "Objeto sem orcamento divulgado",
        valor: null as unknown as number,
        situacao: "  Em Andamento  ",
        dataAbertura: "2024-08-01",
      });

      await seedLicitacao({
        licitacaoId: "lic_a",
        portalSlug: FIXTURE_PORTAL,
        ano: 2024,
        empresaId: "1",
        licitacaoNumero: "101/2024",
        modalidade: "Concorrencia Publica",
        objeto: "Objeto com orcamento divulgado",
        valor: null as unknown as number,
        situacao: " aberta ",
        dataAbertura: "2024-08-01",
      });

      const res = await getLicitacoesEmAndamentoMetrics(
        `  ${FIXTURE_PORTAL}  `,
      );
      expect(res).toHaveLength(2);
      // Desempate determinístico por licitacao_id asc
      expect(res[0].licitacaoId).toBe("lic_a");
      expect(res[1].licitacaoId).toBe("lic_b");
      expect(res[0].valor).toBeNull();
      expect(res[1].valor).toBeNull();
      expect(res[0].situacao).toBe("aberta");
      expect(res[1].situacao).toBe("em_andamento");
      expect(res[1].modalidade).toBe("tomada_de_preco");
    });

    it("deve filtrar por ano, empresaIds, suporte a empresaId/entidade singular e respeitar limite", async () => {
      await seedLicitacao({
        portalSlug: FIXTURE_PORTAL,
        ano: 2023,
        empresaId: "1",
        licitacaoNumero: "010/2023",
        objeto: "Objeto 2023",
        situacao: "em_andamento",
        valor: 10000,
      });

      await seedLicitacao({
        portalSlug: FIXTURE_PORTAL,
        ano: 2024,
        empresaId: "1",
        licitacaoNumero: "020/2024",
        objeto: "Objeto 2024 Emp 1",
        situacao: "em_andamento",
        valor: 20000,
      });

      await seedLicitacao({
        portalSlug: FIXTURE_PORTAL,
        ano: 2024,
        empresaId: "2",
        licitacaoNumero: "030/2024",
        objeto: "Objeto 2024 Emp 2",
        situacao: "em_andamento",
        valor: 30000,
      });

      // Filtro por ano 2024
      const ano2024 = await getLicitacoesEmAndamentoMetrics(FIXTURE_PORTAL, {
        ano: 2024,
      });
      expect(ano2024).toHaveLength(2);

      // Filtro por empresaIds array
      const emp2 = await getLicitacoesEmAndamentoMetrics(FIXTURE_PORTAL, {
        ano: 2024,
        empresaIds: ["2"],
      });
      expect(emp2).toHaveLength(1);
      expect(emp2[0].licitacaoNumero).toBe("030/2024");

      // Filtro por empresaId singular
      const empSingular = await getLicitacoesEmAndamentoMetrics(
        FIXTURE_PORTAL,
        {
          ano: 2024,
          empresaId: "2",
        },
      );
      expect(empSingular).toHaveLength(1);
      expect(empSingular[0].licitacaoNumero).toBe("030/2024");

      // Filtro por entidade singular
      const entidadeSingular = await getLicitacoesEmAndamentoMetrics(
        FIXTURE_PORTAL,
        {
          ano: 2024,
          entidade: "1",
        },
      );
      expect(entidadeSingular).toHaveLength(1);
      expect(entidadeSingular[0].licitacaoNumero).toBe("020/2024");

      // Limite
      const comLimite = await getLicitacoesEmAndamentoMetrics(FIXTURE_PORTAL, {
        limite: 1,
      });
      expect(comLimite).toHaveLength(1);

      // Compatibilidade de assinatura com ano como number
      const viaNum = await getLicitacoesEmAndamentoMetrics(
        FIXTURE_PORTAL,
        2023,
      );
      expect(viaNum).toHaveLength(1);
      expect(viaNum[0].licitacaoNumero).toBe("010/2023");
    });

    it("deve projetar entidadeNome via dim_orgao e valorEstimado em paridade com valor", async () => {
      await seedDimOrgao({
        portalSlug: FIXTURE_PORTAL,
        empresaId: "1",
        orgaoNome: "Fundo Municipal de Saúde",
      });

      await seedLicitacao({
        portalSlug: FIXTURE_PORTAL,
        ano: 2024,
        empresaId: "1",
        licitacaoNumero: "010/2024",
        modalidade: "Pregao Eletronico",
        objeto: "Aquisição de insumos hospitalares",
        valor: 250000,
        situacao: "em_andamento",
        dataAbertura: "2024-09-01",
      });

      await seedLicitacao({
        portalSlug: FIXTURE_PORTAL,
        ano: 2024,
        empresaId: "2",
        licitacaoNumero: "011/2024",
        modalidade: "Pregao Presencial",
        objeto: "Contratação de transporte escolar",
        valor: 120000,
        situacao: "em_andamento",
        dataAbertura: "2024-08-15",
      });

      const resultado = await getLicitacoesEmAndamentoMetrics(FIXTURE_PORTAL, {
        ano: 2024,
      });

      expect(resultado).toHaveLength(2);

      const saudeItem = resultado.find((r) => r.licitacaoNumero === "010/2024");
      expect(saudeItem).toBeDefined();
      expect(saudeItem?.entidadeNome).toBe("Fundo Municipal de Saúde");
      expect(saudeItem?.valorEstimado).toBe(250000);
      expect(saudeItem?.valor).toBe(250000);

      const semOrgaoItem = resultado.find(
        (r) => r.licitacaoNumero === "011/2024",
      );
      expect(semOrgaoItem).toBeDefined();
      expect(semOrgaoItem?.entidadeNome).toBeNull();
      expect(semOrgaoItem?.valorEstimado).toBe(120000);
      expect(semOrgaoItem?.valor).toBe(120000);
    });

    it("deve mapear valorEstimado e valorHomologado quando presentes na licitacao", async () => {
      await seedLicitacao({
        portalSlug: FIXTURE_PORTAL,
        ano: 2024,
        empresaId: "1",
        licitacaoNumero: "015/2024",
        modalidade: "Pregao Eletronico",
        objeto: "Aquisição de computadores",
        valor: 100000,
        valorEstimado: 100000,
        valorHomologado: 85000,
        situacao: "em_andamento",
        fonteObjeto: "pncp",
      });

      const resultado = await getLicitacoesEmAndamentoMetrics(FIXTURE_PORTAL, {
        ano: 2024,
      });

      const item = resultado.find((r) => r.licitacaoNumero === "015/2024");
      expect(item).toBeDefined();
      expect(item?.valorEstimado).toBe(100000);
      expect(item?.valorHomologado).toBe(85000);
      expect(item?.situacaoCodigo).toBe("homologada");
    });

    it("deve carregar fonteObjeto e linkSistemaOrigem da licitacao", async () => {
      await seedLicitacao({
        portalSlug: FIXTURE_PORTAL,
        ano: 2024,
        empresaId: "1",
        licitacaoNumero: "050/2024",
        modalidade: "Pregao Eletronico",
        objeto: "Contratação via PNCP com link",
        valor: 300000,
        situacao: "Em Andamento",
        fonteObjeto: "pncp",
        linkSistemaOrigem:
          "https://pncp.gov.br/app/editais/28920999000106/2024/50",
      });

      const resultado = await getLicitacoesEmAndamentoMetrics(FIXTURE_PORTAL, {
        ano: 2024,
      });

      const lic = resultado.find((r) => r.licitacaoNumero === "050/2024");
      expect(lic).toBeDefined();
      expect(lic?.fonteObjeto).toBe("pncp");
      expect(lic?.linkSistemaOrigem).toBe(
        "https://pncp.gov.br/app/editais/28920999000106/2024/50",
      );
    });

    it("deve excluir linha municipal com valor homologado e situacao em andamento da lista de abertas", async () => {
      await seedLicitacao({
        portalSlug: FIXTURE_PORTAL,
        ano: 2024,
        empresaId: "1",
        licitacaoNumero: "077/2024",
        modalidade: "Pregao",
        objeto: "Municipal já homologada",
        valor: 1000,
        valorHomologado: 900,
        situacao: "em andamento",
        fonteObjeto: "municipal",
      });

      const resultado = await getLicitacoesEmAndamentoMetrics(FIXTURE_PORTAL, {
        ano: 2024,
      });

      expect(
        resultado.find((r) => r.licitacaoNumero === "077/2024"),
      ).toBeUndefined();
    });

    it("deve incluir compras do PNCP com situacao homologado ou divulgada e excluir canceladas/fracassadas", async () => {
      await seedLicitacao({
        portalSlug: FIXTURE_PORTAL,
        ano: 2026,
        empresaId: "1",
        licitacaoNumero: "003/2026",
        modalidade: "Menor Preço",
        objeto: "Execução de obra PAC casas populares",
        valor: 6482938.82,
        situacao: "Homologado",
        fonteObjeto: "pncp",
        linkSistemaOrigem:
          "https://pncp.gov.br/app/editais/28920999000106/2026/3",
      });

      await seedLicitacao({
        portalSlug: FIXTURE_PORTAL,
        ano: 2026,
        empresaId: "1",
        licitacaoNumero: "099/2026",
        modalidade: "Pregao",
        objeto: "Compra cancelada do PNCP",
        valor: 50000,
        situacao: "Fracassada",
        fonteObjeto: "pncp",
      });

      const resultado = await getLicitacoesEmAndamentoMetrics(FIXTURE_PORTAL, {
        ano: 2026,
      });

      const pacItem = resultado.find((r) => r.licitacaoNumero === "003/2026");
      expect(pacItem).toBeDefined();
      expect(pacItem?.valor).toBe(6482938.82);
      expect(pacItem?.situacao).toBe("homologado");
      expect(pacItem?.fonteObjeto).toBe("pncp");

      const fracassadoItem = resultado.find(
        (r) => r.licitacaoNumero === "099/2026",
      );
      expect(fracassadoItem).toBeUndefined();
    });
  });

  describe("getLicitacaoItens", () => {
    it("deve retornar array vazio para parâmetros inválidos ou sem itens", async () => {
      expect(
        await getLicitacaoItens("", { licitacaoNumero: "001/2024" }),
      ).toEqual([]);
      expect(
        await getLicitacaoItens(FIXTURE_PORTAL, { licitacaoNumero: "" }),
      ).toEqual([]);
      expect(
        await getLicitacaoItens(FIXTURE_PORTAL, {
          licitacaoNumero: "001/2024",
          ano: Number.NaN,
        }),
      ).toEqual([]);
      expect(
        await getLicitacaoItens(FIXTURE_PORTAL, {
          licitacaoNumero: "999/9999",
        }),
      ).toEqual([]);
    });

    it("deve retornar itens ordenados por numeroItem com campos tipados em camelCase", async () => {
      await seedLicitacaoItem({
        portalSlug: FIXTURE_PORTAL,
        ano: 2024,
        licitacaoNumero: "001/2024",
        numeroItem: 2,
        descricao: "Amoxicilina 500mg",
        quantidade: 500,
        unidadeMedida: "cx",
        valorUnitarioEstimado: 25.0,
        valorTotalEstimado: 12500.0,
        valorUnitarioHomologado: 22.0,
        valorTotalHomologado: 11000.0,
        percentualDesconto: 12.0,
        fornecedorNome: "Farma Distribuidora B",
        fornecedorCpfCnpj: "22.333.444/0001-55",
        situacaoItem: "homologado",
      });

      await seedLicitacaoItem({
        portalSlug: FIXTURE_PORTAL,
        ano: 2024,
        licitacaoNumero: "001/2024",
        numeroItem: 1,
        descricao: "Dipirona 500mg",
        quantidade: 1000,
        unidadeMedida: "cx",
        valorUnitarioEstimado: 10.0,
        valorTotalEstimado: 10000.0,
        valorUnitarioHomologado: 8.5,
        valorTotalHomologado: 8500.0,
        percentualDesconto: 15.0,
        fornecedorNome: "Farma Distribuidora A",
        fornecedorCpfCnpj: "11.222.333/0001-44",
        situacaoItem: "homologado",
      });

      const itens = await getLicitacaoItens(FIXTURE_PORTAL, {
        ano: 2024,
        licitacaoNumero: "001/2024",
      });

      expect(itens).toHaveLength(2);
      expect(itens[0].numeroItem).toBe(1);
      expect(itens[0].descricao).toBe("Dipirona 500mg");
      expect(itens[0].quantidade).toBe(1000);
      expect(itens[0].unidadeMedida).toBe("cx");
      expect(itens[0].valorUnitarioEstimado).toBe(10.0);
      expect(itens[0].valorTotalEstimado).toBe(10000.0);
      expect(itens[0].valorUnitarioHomologado).toBe(8.5);
      expect(itens[0].valorTotalHomologado).toBe(8500.0);
      expect(itens[0].percentualDesconto).toBe(15.0);
      expect(itens[0].fornecedorNome).toBe("Farma Distribuidora A");
      expect(itens[0].fornecedorCpfCnpj).toBe("11.222.333/0001-44");

      expect(itens[1].numeroItem).toBe(2);
      expect(itens[1].descricao).toBe("Amoxicilina 500mg");
    });
  });

  describe("getLicitacaoItensBatch", () => {
    it("deve retornar objeto vazio para parâmetros inválidos ou sem licitações", async () => {
      expect(
        await getLicitacaoItensBatch("", { licitacoesNumeros: ["001/2024"] }),
      ).toEqual({});
      expect(
        await getLicitacaoItensBatch(FIXTURE_PORTAL, { licitacoesNumeros: [] }),
      ).toEqual({});
      expect(
        await getLicitacaoItensBatch(FIXTURE_PORTAL, {
          licitacoesNumeros: ["inexistente"],
        }),
      ).toEqual({});
    });

    it("deve retornar itens agrupados por licitacaoNumero em uma única consulta", async () => {
      await seedLicitacaoItem({
        portalSlug: FIXTURE_PORTAL,
        ano: 2024,
        licitacaoNumero: "LIC-A",
        numeroItem: 1,
        descricao: "Item A1",
      });
      await seedLicitacaoItem({
        portalSlug: FIXTURE_PORTAL,
        ano: 2024,
        licitacaoNumero: "LIC-B",
        numeroItem: 1,
        descricao: "Item B1",
      });

      const batch = await getLicitacaoItensBatch(FIXTURE_PORTAL, {
        ano: 2024,
        licitacoesNumeros: ["LIC-A", "LIC-B", "LIC-VAZIA"],
      });

      expect(Object.keys(batch)).toContain("LIC-A");
      expect(Object.keys(batch)).toContain("LIC-B");
      expect(batch["LIC-A"]).toHaveLength(1);
      expect(batch["LIC-A"][0].descricao).toBe("Item A1");
      expect(batch["LIC-B"]).toHaveLength(1);
      expect(batch["LIC-B"][0].descricao).toBe("Item B1");
      expect(batch["LIC-VAZIA"]).toBeUndefined();
    });

    it("deve isolar itens estritamente por portalSlug evitando cross-tenant leakage (Regra 23)", async () => {
      const OTHER_PORTAL = createFixturePortalSlug();
      try {
        await seedLicitacaoItem({
          portalSlug: FIXTURE_PORTAL,
          ano: 2024,
          licitacaoNumero: "LIC-SHARED",
          numeroItem: 1,
          descricao: "Item do Portal A",
        });
        await seedLicitacaoItem({
          portalSlug: OTHER_PORTAL,
          ano: 2024,
          licitacaoNumero: "LIC-SHARED",
          numeroItem: 1,
          descricao: "Item do Portal B",
        });

        const batch = await getLicitacaoItensBatch(FIXTURE_PORTAL, {
          ano: 2024,
          licitacoesNumeros: ["LIC-SHARED"],
        });

        expect(batch["LIC-SHARED"]).toHaveLength(1);
        expect(batch["LIC-SHARED"][0].descricao).toBe("Item do Portal A");
        expect(batch["LIC-SHARED"][0].portalSlug).toBe(FIXTURE_PORTAL);
      } finally {
        await cleanupFixtures(OTHER_PORTAL);
      }
    });

    it("deve aplicar fallback temporal para licitações plurianuais cadastradas em anos anteriores", async () => {
      await seedLicitacaoItem({
        portalSlug: FIXTURE_PORTAL,
        ano: 2023,
        licitacaoNumero: "LIC-PLURIANUAL",
        numeroItem: 1,
        descricao: "Item de 2023",
      });

      const batch = await getLicitacaoItensBatch(FIXTURE_PORTAL, {
        ano: 2024,
        licitacoesNumeros: ["LIC-PLURIANUAL"],
      });

      expect(batch["LIC-PLURIANUAL"]).toHaveLength(1);
      expect(batch["LIC-PLURIANUAL"][0].descricao).toBe("Item de 2023");
      expect(batch["LIC-PLURIANUAL"][0].ano).toBe(2023);
    });
  });

  describe("toIsoDateString", () => {
    it("deve retornar null para Date inválido onde getTime() é NaN", () => {
      const invalidDate = new Date("invalid date string");
      expect(toIsoDateString(invalidDate)).toBeNull();
    });

    it("deve formatar Date válido para YYYY-MM-DD", () => {
      const validDate = new Date("2024-05-15T12:00:00Z");
      expect(toIsoDateString(validDate)).toBe("2024-05-15");
    });

    it("deve retornar string no formato YYYY-MM-DD ou null para outros tipos", () => {
      expect(toIsoDateString("2024-10-20T00:00:00")).toBe("2024-10-20");
      expect(toIsoDateString(null)).toBeNull();
      expect(toIsoDateString(undefined)).toBeNull();
      expect(toIsoDateString("not-a-date")).toBeNull();
    });
  });

  describe("getLicitacaoByNumero", () => {
    it("deve retornar null para parâmetros vazios ou inválidos", async () => {
      expect(await getLicitacaoByNumero("", "0001")).toBeNull();
      expect(await getLicitacaoByNumero("   ", "0001")).toBeNull();
      expect(await getLicitacaoByNumero(FIXTURE_PORTAL, "")).toBeNull();
      expect(await getLicitacaoByNumero(FIXTURE_PORTAL, "   ")).toBeNull();
    });

    it("deve retornar a licitação correspondente mesmo se estiver homologada", async () => {
      await seedDimOrgao({
        portalSlug: FIXTURE_PORTAL,
        empresaId: "1",
        orgaoNome: "Secretaria de Testes",
      });
      await seedLicitacao({
        portalSlug: FIXTURE_PORTAL,
        licitacaoId: "lic-homologada-1",
        ano: 2026,
        empresaId: "1",
        licitacaoNumero: "000397",
        modalidade: "DISPENSA",
        objeto: "Locação de tendas para feira",
        situacao: "Homologada",
        valor: 3200,
        valorHomologado: 3200,
      });

      const lic = await getLicitacaoByNumero(FIXTURE_PORTAL, "000397", 2026);
      expect(lic).not.toBeNull();
      expect(lic?.licitacaoNumero).toBe("000397");
      expect(lic?.situacao).toBe("homologada");
      expect(lic?.situacaoCodigo).toBe("homologada");
      expect(lic?.objeto).toBe("Locação de tendas para feira");
      expect(lic?.valorHomologado).toBe(3200);
      expect(lic?.entidadeNome).toBe("Secretaria de Testes");
    });

    it("deve realizar fallback para o exercício de ocorrência quando solicitado com ano diferente", async () => {
      await seedDimOrgao({
        portalSlug: FIXTURE_PORTAL,
        empresaId: "2",
        orgaoNome: "Fundo de Saúde",
      });
      await seedLicitacao({
        portalSlug: FIXTURE_PORTAL,
        licitacaoId: "lic-2025-1",
        ano: 2025,
        empresaId: "2",
        licitacaoNumero: "001103",
        modalidade: "ADESÃO A ATA DE REGISTRO DE PREÇOS",
        objeto: "Aquisição de medicamentos",
        situacao: "Em Andamento",
        valor: 3000000,
        valorEstimado: 3000000,
      });

      // Solicita com ano 2026, mas o processo só existe em 2025
      const lic = await getLicitacaoByNumero(FIXTURE_PORTAL, "001103", 2026);
      expect(lic).not.toBeNull();
      expect(lic?.licitacaoNumero).toBe("001103");
      expect(lic?.ano).toBe(2025);
      expect(lic?.objeto).toBe("Aquisição de medicamentos");
    });
  });

  describe("licitação derivada dos empenhos", () => {
    it("devolve os valores somados dos empenhos, fora de 'em andamento', e isola por portal (Regra 23)", async () => {
      const OTHER_PORTAL = createFixturePortalSlug();
      try {
        const derivada = {
          ano: 2026,
          licitacaoNumero: "000121",
          modalidade: "pregao_eletronico",
          situacao: "",
          situacaoCodigo: "nao_informada",
          fonteObjeto: "empenhos_do_portal",
        };
        await seedLicitacao({
          ...derivada,
          portalSlug: FIXTURE_PORTAL,
          objeto: "Aquisição de merenda; Entrega de gás",
          valor: 143721.96,
          valorEstimado: null,
          valorEmpenhadoLiquido: 143721.96,
          valorLiquidado: 96200,
          valorPago: 0,
        });
        await seedLicitacao({
          ...derivada,
          portalSlug: OTHER_PORTAL,
          objeto: "Outro município",
          valor: 10,
          valorEstimado: null,
          valorEmpenhadoLiquido: 10,
          valorLiquidado: 10,
          valorPago: 10,
        });

        const detalhe = await getLicitacaoByNumero(
          FIXTURE_PORTAL,
          "000121",
          2026,
        );
        expect(detalhe?.fonteObjeto).toBe("empenhos_do_portal");
        expect(detalhe?.valorEmpenhadoLiquido).toBe(143721.96);
        expect(detalhe?.valorLiquidado).toBe(96200);
        expect(detalhe?.valorPago).toBe(0);
        expect(detalhe?.valorHomologado).toBeNull();

        const emAndamento = await getLicitacoesEmAndamentoMetrics(
          FIXTURE_PORTAL,
          { ano: 2026 },
        );
        expect(emAndamento).toEqual([]);
      } finally {
        await cleanupFixtures(OTHER_PORTAL);
      }
    });
  });

  describe("fontesRecursos derivado das despesas", () => {
    it("deve agregar as fontes de recurso casando número base e ano do sufixo (2 e 4 dígitos)", async () => {
      await seedLicitacao({
        portalSlug: FIXTURE_PORTAL,
        licitacaoId: "lic-fontes-1",
        ano: 2024,
        licitacaoNumero: "15/2024",
        objeto: "Objeto com fontes",
      });
      await seedLicitacao({
        portalSlug: FIXTURE_PORTAL,
        licitacaoId: "lic-fontes-2",
        ano: 2023,
        licitacaoNumero: "20/2023",
        objeto: "Objeto sem fontes do mesmo ano",
      });
      const despesaBase = {
        portalSlug: FIXTURE_PORTAL,
        empresaId: "1",
        ano: 2024,
        fonte: "exercicio",
      };
      await seedDespesa({
        ...despesaBase,
        licitacaoNumero: "15/24",
        fonteRecursoDesc: "MDE 25%",
      });
      await seedDespesa({
        ...despesaBase,
        licitacaoNumero: "15/2024",
        fonteRecursoDesc: "FUNDEB 70%",
      });
      // ano do sufixo diferente do da licitação: não pode vazar para ela
      await seedDespesa({
        ...despesaBase,
        licitacaoNumero: "20/2024",
        fonteRecursoDesc: "Recurso de outro ano",
      });
      // sem número de licitação: fora da agregação
      await seedDespesa({
        ...despesaBase,
        licitacaoNumero: "",
        fonteRecursoDesc: "Sem licitação",
      });

      const emAndamento = await getLicitacoesEmAndamentoMetrics(
        FIXTURE_PORTAL,
        { ano: 2024 },
      );
      expect(emAndamento).toHaveLength(1);
      expect(emAndamento[0]?.fontesRecursos).toBe("FUNDEB 70%; MDE 25%");

      const semFontes = await getLicitacoesEmAndamentoMetrics(FIXTURE_PORTAL, {
        ano: 2023,
      });
      expect(semFontes).toHaveLength(1);
      expect(semFontes[0]?.fontesRecursos).toBeNull();

      const porNumero = await getLicitacaoByNumero(
        FIXTURE_PORTAL,
        "15/2024",
        2024,
      );
      expect(porNumero?.fontesRecursos).toBe("FUNDEB 70%; MDE 25%");
    });

    it("não deve misturar fontes de outro portal com o mesmo número e entidade", async () => {
      const OTHER_PORTAL = createFixturePortalSlug();
      try {
        await seedLicitacao({
          portalSlug: FIXTURE_PORTAL,
          licitacaoId: "lic-fontes-3",
          ano: 2024,
          licitacaoNumero: "30/2024",
          objeto: "Objeto isolado",
        });
        await seedDespesa({
          portalSlug: OTHER_PORTAL,
          empresaId: "1",
          ano: 2024,
          fonte: "exercicio",
          licitacaoNumero: "30/2024",
          fonteRecursoDesc: "Fonte de outro portal",
        });

        const resultado = await getLicitacoesEmAndamentoMetrics(
          FIXTURE_PORTAL,
          { ano: 2024 },
        );
        expect(resultado).toHaveLength(1);
        expect(resultado[0]?.fontesRecursos).toBeNull();
      } finally {
        await cleanupFixtures(OTHER_PORTAL);
      }
    });
  });
});
