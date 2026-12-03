import { readFileSync } from "node:fs";
import path from "node:path";
import { sql } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "../../client";
import {
  anoProcessoLicitacaoSql,
  chaveNumeroLicitacaoSql,
  getEmpenhosDoProcesso,
} from "../licitacao-empenhos";

const PORTAL_TESTE = "portal_empenhos_processo_teste";
const OUTRO_PORTAL = "portal_empenhos_processo_outro_teste";
const ENTIDADE = "entidade_a";
const OUTRA_ENTIDADE = "entidade_b";
// Ano do processo (sufixo "/26"); o ano do empenho pode ser outro.
const ANO = 2026;

let sequencia = 0;

function empenho(dados: {
  portalSlug?: string;
  empresaId?: string;
  ano?: number;
  licitacaoNumero: string | null;
  dataEmpenho: string | null;
  empenhado?: number;
  liquidado?: number;
  pago?: number;
}) {
  sequencia += 1;
  return {
    despesa_id: `desp_empenhos_processo_${sequencia}`,
    empenho_id: `emp_empenhos_processo_${String(sequencia).padStart(4, "0")}`,
    portal_slug: dados.portalSlug ?? PORTAL_TESTE,
    empresa_id: dados.empresaId ?? ENTIDADE,
    ano: dados.ano ?? ANO,
    fonte: "teste",
    licitacao_numero: dados.licitacaoNumero,
    data_empenho: dados.dataEmpenho,
    fornecedor_nome: `Fornecedor ${sequencia}`,
    descricao: `Descrição ${sequencia}`,
    empenhado: dados.empenhado ?? 10,
    empenhado_liquido: dados.empenhado ?? 10,
    liquidado: dados.liquidado ?? 5,
    pago: dados.pago ?? 2,
  };
}

async function limpar() {
  await db
    .deleteFrom("fct_despesas")
    .where("portal_slug", "in", [PORTAL_TESTE, OUTRO_PORTAL])
    .execute();
}

describe("getEmpenhosDoProcesso", () => {
  beforeAll(async () => {
    await limpar();
    const empenhosDoProcesso = Array.from({ length: 120 }, (_, indice) =>
      empenho({
        licitacaoNumero: "000121/26",
        dataEmpenho: new Date(Date.UTC(ANO, 0, 1 + indice))
          .toISOString()
          .slice(0, 10),
      }),
    );
    await db
      .insertInto("fct_despesas")
      .values([
        ...empenhosDoProcesso,
        // fora do formato 'NNNNNN/YY' do int_licitacoes: não entra na licitação derivada, nem no card nem na tabela
        empenho({
          licitacaoNumero: "121/2026",
          dataEmpenho: "2026-12-20",
          empenhado: 100,
        }),
        empenho({ licitacaoNumero: "000121", dataEmpenho: "2026-12-21" }),
        // outra entidade, mesmo número
        empenho({
          empresaId: OUTRA_ENTIDADE,
          licitacaoNumero: "000121/26",
          dataEmpenho: "2026-06-01",
        }),
        // mesmo número, mas de outro ano de processo
        empenho({ licitacaoNumero: "000121/25", dataEmpenho: "2025-06-01" }),
        // empenho feito no ano seguinte ao do processo continua nele
        empenho({
          ano: ANO + 1,
          licitacaoNumero: "000121/26",
          dataEmpenho: "2027-01-10",
        }),
        // outra cidade, mesmo número e mesmos códigos internos
        empenho({
          portalSlug: OUTRO_PORTAL,
          licitacaoNumero: "000121/26",
          dataEmpenho: "2026-06-01",
        }),
        // número de outro processo e texto que não é só número
        empenho({ licitacaoNumero: "000122/26", dataEmpenho: "2026-06-01" }),
        empenho({ licitacaoNumero: "PE 121/2026", dataEmpenho: "2026-06-01" }),
        // processo pequeno
        empenho({ licitacaoNumero: "000007/26", dataEmpenho: "2026-03-02" }),
        empenho({ licitacaoNumero: "7/2026", dataEmpenho: "2026-03-01" }),
      ])
      .execute();
  });

  afterAll(limpar);

  const processo = {
    ano: ANO,
    licitacaoNumero: "000121/26",
    empresaId: ENTIDADE,
  };

  it("lista só a primeira página, da mais recente à mais antiga", async () => {
    const resultado = await getEmpenhosDoProcesso(PORTAL_TESTE, processo);

    expect(resultado.empenhos).toHaveLength(50);
    expect(resultado.empenhos[0].dataEmpenho).toBe("2027-01-10");
    const datas = resultado.empenhos.map((linha) => linha.dataEmpenho ?? "");
    expect(datas).toEqual([...datas].sort().reverse());
  });

  it("totais cobrem o processo inteiro, não só a página", async () => {
    const resultado = await getEmpenhosDoProcesso(PORTAL_TESTE, processo);

    // 120 empenhos "000121/26" + 1 feito no ano seguinte; "121/2026" e "000121" ficam fora (formato do card)
    expect(resultado.totalEmpenhos).toBe(121);
    expect(resultado.totalEmpenhado).toBe(121 * 10);
    expect(resultado.totalLiquidado).toBe(121 * 5);
    expect(resultado.totalPago).toBe(121 * 2);
  });

  it("a página seguinte traz os próximos e o total não muda", async () => {
    const primeira = await getEmpenhosDoProcesso(PORTAL_TESTE, processo);
    const segunda = await getEmpenhosDoProcesso(PORTAL_TESTE, {
      ...processo,
      deslocamento: 50,
    });
    const ultima = await getEmpenhosDoProcesso(PORTAL_TESTE, {
      ...processo,
      deslocamento: 100,
    });

    expect(segunda.empenhos).toHaveLength(50);
    expect(ultima.empenhos).toHaveLength(21);
    expect(segunda.empenhos[0]).not.toEqual(primeira.empenhos[0]);
    expect(segunda.totalEmpenhado).toBe(primeira.totalEmpenhado);
    expect(ultima.totalEmpenhos).toBe(primeira.totalEmpenhos);
  });

  it("casa o número informado em outra numeração pela chave normalizada", async () => {
    const resultado = await getEmpenhosDoProcesso(PORTAL_TESTE, {
      ...processo,
      licitacaoNumero: "121/2026",
      limite: 200,
    });

    expect(resultado.totalEmpenhos).toBe(121);
    expect(resultado.empenhos).toHaveLength(121);
  });

  it("processo pequeno: todas as linhas e o total do processo", async () => {
    const resultado = await getEmpenhosDoProcesso(PORTAL_TESTE, {
      ...processo,
      licitacaoNumero: "000007/26",
    });

    expect(resultado.empenhos).toHaveLength(1);
    expect(resultado.totalEmpenhado).toBe(10);
  });

  it("filtra pela entidade da linha aberta", async () => {
    const resultado = await getEmpenhosDoProcesso(PORTAL_TESTE, {
      ...processo,
      empresaId: OUTRA_ENTIDADE,
    });

    expect(resultado.totalEmpenhos).toBe(1);
  });

  it("só enxerga o portal pedido", async () => {
    const resultado = await getEmpenhosDoProcesso(OUTRO_PORTAL, processo);

    expect(resultado.totalEmpenhos).toBe(1);
    expect(resultado.totalEmpenhado).toBe(10);
  });

  it("processo sem empenhos devolve zeros", async () => {
    const resultado = await getEmpenhosDoProcesso(PORTAL_TESTE, {
      ...processo,
      licitacaoNumero: "999/2026",
    });

    expect(resultado).toEqual({
      empenhos: [],
      totalEmpenhos: 0,
      totalEmpenhado: 0,
      totalLiquidado: 0,
      totalPago: 0,
    });
  });
});

describe("chaveNumeroLicitacaoSql", () => {
  const casos: Array<[string, string | null]> = [
    ["10", "10"],
    ["000010", "10"],
    ["000010/26", "10"],
    ["10/2026", "10"],
    ["PE 099/2025", null],
  ];

  it("mantém o mesmo padrão da macro dbt chave_numero_licitacao", () => {
    const macro = readFileSync(
      path.resolve(
        __dirname,
        "../../../../../elt/transform/macros/chave_numero_licitacao.sql",
      ),
      "utf8",
    );
    const padraoDaMacro = macro.match(
      /regexp_match\(trim\(\{\{ expressao \}\}\), '([^']+)'\)/,
    )?.[1];

    expect(padraoDaMacro).toBe("^0*([0-9]+)(?:/[0-9]{2,4})?$");
  });

  it.each(casos)("normaliza %s para %s", async (entrada, esperado) => {
    const { rows } = await sql<{
      chave: string | null;
    }>`select ${chaveNumeroLicitacaoSql(sql`${entrada}::text`)} as chave`.execute(
      db,
    );

    expect(rows[0].chave).toBe(esperado);
  });
});

describe("anoProcessoLicitacaoSql", () => {
  it.each<[string, number | null]>([
    ["000121/26", 2026],
    ["121/2026", 2026],
    ["000121", null],
    ["PE 099/2025", 2025],
  ])("lê o ano de %s como %s", async (entrada, esperado) => {
    const { rows } = await sql<{
      ano: number | null;
    }>`select ${anoProcessoLicitacaoSql(sql`${entrada}::text`)} as ano`.execute(
      db,
    );

    expect(rows[0].ano).toBe(esperado);
  });
});
