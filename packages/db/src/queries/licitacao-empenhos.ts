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
  /** Modalidade da licitação aberta; vazia ou nula casa só pelo número. */
  modalidade?: string | null;
  limite?: number;
  deslocamento?: number;
}

// Mesma regra da macro dbt `chave_numero_licitacao`
// (elt/transform/macros/chave_numero_licitacao.sql): só o número, sem zeros à esquerda e sem o ano.
// Qualquer mudança aqui precisa ser espelhada na macro; o teste de paridade cobre os dois lados.
const PADRAO_CHAVE_NUMERO_LICITACAO = "^0*([0-9]+)(?:/[0-9]{2,4})?$";

// Mesma regra da macro dbt `chave_modalidade_licitacao`
// (elt/transform/macros/chave_modalidade_licitacao.sql): sem acento, minúscula e sem pontuação, hífen ou espaço.
// Qualquer mudança aqui precisa ser espelhada na macro; o teste de paridade cobre os dois lados.
const PADRAO_SEPARADORES_MODALIDADE = "[^a-z0-9]+";

export const chaveModalidadeLicitacaoSql = (
  expressao: ReturnType<typeof sql>,
) =>
  sql<
    string | null
  >`nullif(regexp_replace(lower(unaccent(trim(${expressao}))), ${PADRAO_SEPARADORES_MODALIDADE}, '', 'g'), '')`;

// Único formato de empenho que o int_licitacoes agrupa em licitação derivada ('NNNNNN/YY'); fora dele o empenho não
// entra no card e, para o rodapé fechar com o card, também não entra na tabela.
const PADRAO_PROCESSO_DERIVADO = "^[0-9]{6}/[0-9]{2}$";

export const chaveNumeroLicitacaoSql = (expressao: ReturnType<typeof sql>) =>
  sql<
    string | null
  >`(regexp_match(trim(${expressao}), ${PADRAO_CHAVE_NUMERO_LICITACAO}))[1]`;

// Ano do processo, lido do sufixo do número ('000121/26' e '121/2026' viram 2026). Nulo sem sufixo.
// O modelo int_licitacoes agrupa os empenhos por este ano, não por `fct_despesas.ano` (ano do empenho):
// um processo de 2023 recebe empenhos em 2024 e continua sendo a mesma licitação derivada.
const PADRAO_ANO_NUMERO_LICITACAO = "^[^/]*/([0-9]{2}|[0-9]{4})$";

export const anoProcessoLicitacaoSql = (expressao: ReturnType<typeof sql>) =>
  sql<number | null>`(
    case
      when trim(${expressao}) ~ ${PADRAO_ANO_NUMERO_LICITACAO}
      then (case when length((regexp_match(trim(${expressao}), ${PADRAO_ANO_NUMERO_LICITACAO}))[1]) = 2 then 2000 else 0 end)
        + (regexp_match(trim(${expressao}), ${PADRAO_ANO_NUMERO_LICITACAO}))[1]::integer
    end
  )`;

/**
 * Empenhos que formam a licitação derivada dos empenhos do portal. Filtra por `portal_slug`, `empresa_id`,
 * pela chave normalizada do número e pelo ano do processo (`ano`, o da licitação, não o do empenho). Os totais cobrem o processo inteiro, nunca só a página.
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
      .where(anoProcessoLicitacaoSql(sql`licitacao_numero`), "=", filtro.ano)
      .where("empresa_id", "=", filtro.empresaId)
      .where(sql<boolean>`licitacao_numero ~ ${PADRAO_PROCESSO_DERIVADO}`)
      // mesmo número em modalidades diferentes é outro processo; modalidade vazia de um dos lados casa só pelo número
      .where(
        sql<boolean>`(
          ${chaveModalidadeLicitacaoSql(sql`licitacao_modalidade`)} is null
          or ${chaveModalidadeLicitacaoSql(sql`${filtro.modalidade ?? ""}::text`)} is null
          or ${chaveModalidadeLicitacaoSql(sql`licitacao_modalidade`)} = ${chaveModalidadeLicitacaoSql(sql`${filtro.modalidade ?? ""}::text`)}
        )`,
      )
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
