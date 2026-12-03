import { sql } from "kysely";
import { db } from "../client";

export const TAMANHO_PAGINA_EMPENHOS_PROCESSO = 50;

export interface EmpenhoDoProcessoDTO {
  empenhoId: string;
  dataEmpenho: string | null;
  fornecedorNome: string | null;
  descricao: string | null;
  empenhadoLiquido: number;
  liquidado: number;
  pago: number;
}

export interface EmpenhosDoProcessoDTO {
  empenhos: EmpenhoDoProcessoDTO[];
  totalEmpenhos: number;
  totalEmpenhado: number;
  totalLiquidado: number;
  totalPago: number;
}

export interface FiltroEmpenhosDoProcesso {
  ano: number;
  licitacaoNumero: string;
  empresaId: string;
  limite?: number;
  deslocamento?: number;
}

// Mesma regra da macro dbt `chave_numero_licitacao`
// (elt/transform/macros/chave_numero_licitacao.sql): só o número, sem zeros à esquerda e sem o ano.
// Qualquer mudança aqui precisa ser espelhada na macro; o teste de paridade cobre os dois lados.
const PADRAO_CHAVE_NUMERO_LICITACAO = "^0*([0-9]+)(?:/[0-9]{2,4})?$";

export const chaveNumeroLicitacaoSql = (expressao: ReturnType<typeof sql>) =>
  sql<
    string | null
  >`(regexp_match(trim(${expressao}), ${PADRAO_CHAVE_NUMERO_LICITACAO}))[1]`;

/**
 * Empenhos que formam a licitação derivada dos empenhos do portal. Filtra por `portal_slug`, `ano`,
 * `empresa_id` e pela chave normalizada do número. Os totais cobrem o processo inteiro, nunca só a página.
 */
export async function getEmpenhosDoProcesso(
  portalSlug: string,
  filtro: FiltroEmpenhosDoProcesso,
): Promise<EmpenhosDoProcessoDTO> {
  const limite = filtro.limite ?? TAMANHO_PAGINA_EMPENHOS_PROCESSO;
  const deslocamento = filtro.deslocamento ?? 0;

  const baseFiltrada = () =>
    db
      .selectFrom("fct_despesas")
      .where("portal_slug", "=", portalSlug)
      .where("ano", "=", filtro.ano)
      .where("empresa_id", "=", filtro.empresaId)
      .where(
        chaveNumeroLicitacaoSql(sql`licitacao_numero`),
        "=",
        chaveNumeroLicitacaoSql(sql`${filtro.licitacaoNumero}::text`),
      );

  const [linhas, totais] = await Promise.all([
    baseFiltrada()
      .select([
        "empenho_id",
        sql<string | null>`data_empenho::text`.as("data_empenho"),
        "fornecedor_nome",
        "descricao",
        sql<string>`coalesce(empenhado_liquido, 0)`.as("empenhado_liquido"),
        sql<string>`coalesce(liquidado, 0)`.as("liquidado"),
        sql<string>`coalesce(pago, 0)`.as("pago"),
      ])
      .orderBy(sql`data_empenho desc nulls last`)
      .orderBy("empenho_id", "desc")
      .limit(limite)
      .offset(deslocamento)
      .execute(),
    baseFiltrada()
      .select([
        sql<string>`count(*)`.as("total_empenhos"),
        sql<string>`coalesce(sum(empenhado_liquido), 0)`.as("total_empenhado"),
        sql<string>`coalesce(sum(liquidado), 0)`.as("total_liquidado"),
        sql<string>`coalesce(sum(pago), 0)`.as("total_pago"),
      ])
      .executeTakeFirst(),
  ]);

  return {
    empenhos: linhas.map((linha) => ({
      empenhoId: linha.empenho_id,
      dataEmpenho: linha.data_empenho,
      fornecedorNome: linha.fornecedor_nome,
      descricao: linha.descricao,
      empenhadoLiquido: Number(linha.empenhado_liquido),
      liquidado: Number(linha.liquidado),
      pago: Number(linha.pago),
    })),
    totalEmpenhos: Number(totais?.total_empenhos ?? 0),
    totalEmpenhado: Number(totais?.total_empenhado ?? 0),
    totalLiquidado: Number(totais?.total_liquidado ?? 0),
    totalPago: Number(totais?.total_pago ?? 0),
  };
}
