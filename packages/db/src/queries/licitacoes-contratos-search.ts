import { sql } from "kysely";
import { db } from "../client";
import type { LicitacaoSituacaoCodigo } from "./licitacoes-metrics";

export interface SearchResultItem {
  id: string;
  tipo: "licitacao" | "contrato";
  numero: string;
  objeto: string;
  fornecedorNome: string | null;
  valor: number;
  status: string | null;
  statusCodigo?: LicitacaoSituacaoCodigo | null;
  modalidade: string | null;
  ano: number;
  portalSlug: string;
  href: string;
  linkSistemaOrigem?: string | null;
  anoCelebracao?: number;
  dataInicio?: string | null;
  vencimentoAtual?: string | null;
  orgaoNome?: string | null;
  fontePrincipal?: string | null;
  fontesRecursos?: string | null;
  programaNome?: string | null;
  projetoAtividadeNome?: string | null;
}

export interface SearchLicitacoesParams {
  portalSlug: string;
  termo: string;
  ano?: number;
  limite?: number;
  tipo?: "licitacao" | "contrato" | "todos";
}

export interface SearchLicitacoesResult {
  licitacoes: SearchResultItem[];
  contratos: SearchResultItem[];
  total: number;
}

const formatDateValue = (val: unknown): string | null => {
  if (!val) return null;
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? null : val.toISOString().slice(0, 10);
  }
  return String(val).slice(0, 10);
};

/**
 * Busca unificada de licitações e contratos via PostgreSQL FTS (to_tsvector, websearch_to_tsquery),
 * unaccent e similaridade trigram (word_similarity, similarity).
 */
export async function searchLicitacoesEContratos(
  params: SearchLicitacoesParams,
): Promise<SearchLicitacoesResult> {
  const cleanTermo = (params.termo ?? "").trim();
  const cleanSlug = (params.portalSlug ?? "").trim();

  if (!cleanSlug || cleanTermo.length < 2) {
    return {
      licitacoes: [],
      contratos: [],
      total: 0,
    };
  }

  const cleanTermoNorm = cleanTermo
    .replace(/[.\-/]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const normTermo = cleanTermoNorm || cleanTermo;
  const digitsTermo = cleanTermo.replace(/\D/g, "");
  const hasDigitsDoc = digitsTermo.length >= 8;
  const enableTrigram = cleanTermo.length >= 5;

  const maxResults = (() => {
    if (typeof params.limite === "number" && params.limite > 0) {
      return Math.min(Math.floor(params.limite), 50);
    }
    return 10;
  })();

  const filterAno = (() => {
    if (
      typeof params.ano === "number" &&
      Number.isInteger(params.ano) &&
      params.ano > 0
    ) {
      return params.ano;
    }
    return null;
  })();

  const searchLicitacoes = params.tipo !== "contrato";
  const searchContratos = params.tipo !== "licitacao";

  const fetchLicitacoes = async (): Promise<SearchResultItem[]> => {
    const query = sql<Record<string, unknown>>`
      SELECT 
        l.licitacao_id AS id,
        'licitacao' AS tipo,
        coalesce(l.licitacao_numero, '') AS numero,
        coalesce(l.objeto, l.discriminacao, '') AS objeto,
        b.fornecedor_nome AS fornecedor_nome,
        coalesce(l.valor_homologado, l.valor_estimado, l.valor, 0) AS valor,
        l.situacao AS status,
        l.situacao_codigo AS status_codigo,
        l.modalidade,
        l.ano,
        l.portal_slug,
        l.link_sistema_origem,
        b.orgao_nome,
        b.fonte_principal,
        b.fontes_recursos,
        b.principal_programa AS programa_nome,
        b.principal_acao AS projeto_atividade_nome,
        (
          greatest(
            ts_rank(
              b.busca_fts,
              websearch_to_tsquery('portuguese', unaccent(${cleanTermo}))
            ),
            ts_rank(
              b.busca_fts,
              websearch_to_tsquery('portuguese', unaccent(${normTermo}))
            )
          ) + greatest(
            similarity(unaccent(coalesce(l.objeto, l.discriminacao, '') || ' ' || coalesce(l.licitacao_numero, '') || ' ' || coalesce(b.fornecedor_nome, '') || ' ' || coalesce(b.principal_programa, '') || ' ' || coalesce(b.principal_acao, '')), unaccent(${cleanTermo})),
            word_similarity(unaccent(${cleanTermo}), unaccent(coalesce(l.objeto, l.discriminacao, '') || ' ' || coalesce(b.fornecedor_nome, '') || ' ' || coalesce(b.principal_programa, '') || ' ' || coalesce(b.principal_acao, '')))
          )
        ) AS rank
      FROM analytics.fct_licitacoes l
      LEFT JOIN analytics.fct_licitacoes_busca b ON b.portal_slug = l.portal_slug AND b.licitacao_id = l.licitacao_id
      WHERE l.portal_slug = ${cleanSlug}
        ${filterAno !== null ? sql`AND l.ano = ${filterAno}` : sql``}
        AND (
          b.busca_fts @@ websearch_to_tsquery('portuguese', unaccent(${cleanTermo}))
          OR b.busca_fts @@ websearch_to_tsquery('portuguese', unaccent(${normTermo}))
          OR unaccent(coalesce(l.licitacao_numero, '')) ILIKE ('%' || unaccent(${cleanTermo}) || '%')
          OR unaccent(coalesce(l.objeto, l.discriminacao, '')) ILIKE ('%' || unaccent(${cleanTermo}) || '%')
          OR unaccent(coalesce(l.objeto, l.discriminacao, '')) ILIKE ('%' || unaccent(${normTermo}) || '%')
          OR unaccent(coalesce(b.fornecedor_nome, '')) ILIKE ('%' || unaccent(${cleanTermo}) || '%')
          OR unaccent(coalesce(b.fornecedor_nome, '')) ILIKE ('%' || unaccent(${normTermo}) || '%')
          OR unaccent(coalesce(b.fornecedor_cpf_cnpj, '')) ILIKE ('%' || unaccent(${cleanTermo}) || '%')
          OR unaccent(coalesce(b.orgao_nome, '')) ILIKE ('%' || unaccent(${cleanTermo}) || '%')
          OR unaccent(coalesce(b.fonte_principal, '')) ILIKE ('%' || unaccent(${cleanTermo}) || '%')
          OR unaccent(coalesce(b.fontes_recursos, '')) ILIKE ('%' || unaccent(${cleanTermo}) || '%')
          OR unaccent(coalesce(b.principal_programa, '')) ILIKE ('%' || unaccent(${cleanTermo}) || '%')
          OR unaccent(coalesce(b.principal_acao, '')) ILIKE ('%' || unaccent(${cleanTermo}) || '%')
          OR regexp_replace(regexp_replace(unaccent(coalesce(b.fornecedor_nome, '')), '[-./]', ' ', 'g'), '[[:space:]]+', ' ', 'g') ILIKE ('%' || unaccent(${normTermo}) || '%')
          ${hasDigitsDoc ? sql`OR regexp_replace(coalesce(b.fornecedor_cpf_cnpj, ''), '[^0-9]', '', 'g') ILIKE ('%' || ${digitsTermo} || '%')` : sql``}
          ${
            enableTrigram
              ? sql`
                OR word_similarity(unaccent(${cleanTermo}), unaccent(coalesce(l.objeto, l.discriminacao, '') || ' ' || coalesce(b.fornecedor_nome, '') || ' ' || coalesce(b.principal_programa, '') || ' ' || coalesce(b.principal_acao, ''))) > 0.50
                OR similarity(unaccent(coalesce(l.objeto, l.discriminacao, '') || ' ' || coalesce(b.fornecedor_nome, '') || ' ' || coalesce(b.principal_programa, '') || ' ' || coalesce(b.principal_acao, '')), unaccent(${cleanTermo})) > 0.50
              `
              : sql``
          }
        )
      ORDER BY 
        CASE 
          WHEN unaccent(coalesce(l.licitacao_numero, '')) = unaccent(${cleanTermo}) THEN 1
          WHEN unaccent(coalesce(l.licitacao_numero, '')) ILIKE (unaccent(${cleanTermo}) || '%') THEN 2
          ELSE 3 
        END,
        rank DESC,
        l.ano DESC
      LIMIT ${maxResults}
    `;

    const result = await query.execute(db);
    return (result.rows ?? []).map((r) => {
      const num = r.numero ? String(r.numero) : "";
      const ano = Number(r.ano) || 0;
      const slug = String(r.portal_slug);
      return {
        id: String(r.id),
        tipo: "licitacao",
        numero: num,
        objeto: String(r.objeto || ""),
        fornecedorNome: r.fornecedor_nome ? String(r.fornecedor_nome) : null,
        valor: Number(r.valor) || 0,
        status: r.status ? String(r.status) : null,
        statusCodigo: r.status_codigo
          ? (r.status_codigo as LicitacaoSituacaoCodigo)
          : null,
        modalidade: r.modalidade ? String(r.modalidade) : null,
        ano,
        portalSlug: slug,
        href: `/${slug}/licitacoes?ano=${ano}&numero=${encodeURIComponent(num)}#licitacoes-em-andamento`,
        linkSistemaOrigem: r.link_sistema_origem
          ? String(r.link_sistema_origem)
          : null,
        orgaoNome: r.orgao_nome ? String(r.orgao_nome) : null,
        fontePrincipal: r.fonte_principal ? String(r.fonte_principal) : null,
        fontesRecursos: r.fontes_recursos ? String(r.fontes_recursos) : null,
        programaNome: r.programa_nome ? String(r.programa_nome) : null,
        projetoAtividadeNome: r.projeto_atividade_nome
          ? String(r.projeto_atividade_nome)
          : null,
      };
    });
  };

  const fetchContratos = async (): Promise<SearchResultItem[]> => {
    const query = sql<Record<string, unknown>>`
      SELECT 
        c.contrato_id AS id,
        'contrato' AS tipo,
        coalesce(c.contrato_numero, '') AS numero,
        coalesce(c.objeto, c.objeto_completo, '') AS objeto,
        c.fornecedor_nome,
        coalesce(c.valor_contrato, 0) AS valor,
        CASE 
          WHEN c.vencimento_atual IS NOT NULL AND c.vencimento_atual >= CURRENT_DATE THEN 'vigente'
          WHEN c.vencimento_atual IS NOT NULL THEN 'encerrado'
          ELSE NULL 
        END AS status,
        c.modalidade,
        c.ano,
        c.data_inicio,
        c.vencimento_atual,
        c.portal_slug,
        cr.orgao_nome,
        cr.fonte_principal,
        cr.fontes_recursos,
        cr.principal_programa AS programa_nome,
        cr.principal_acao AS projeto_atividade_nome,
        (
          greatest(
            ts_rank(
              to_tsvector('portuguese', unaccent(
                coalesce(c.objeto, '') || ' ' || 
                coalesce(c.objeto_completo, '') || ' ' || 
                coalesce(c.fornecedor_nome, '') || ' ' || 
                coalesce(c.fornecedor_cpf_cnpj, '') || ' ' || 
                coalesce(c.contrato_numero, '') || ' ' || 
                coalesce(c.licitacao_numero, '') || ' ' ||
                coalesce(cr.orgao_nome, '') || ' ' ||
                coalesce(cr.fonte_principal, '') || ' ' ||
                coalesce(cr.fontes_recursos, '') || ' ' ||
                coalesce(cr.principal_programa, '') || ' ' ||
                coalesce(cr.principal_acao, '') || ' ' ||
                regexp_replace(regexp_replace(coalesce(c.fornecedor_nome, ''), '[-./]', ' ', 'g'), '[[:space:]]+', ' ', 'g')
              )),
              websearch_to_tsquery('portuguese', unaccent(${cleanTermo}))
            ),
            ts_rank(
              to_tsvector('portuguese', unaccent(
                coalesce(c.objeto, '') || ' ' || 
                coalesce(c.objeto_completo, '') || ' ' || 
                coalesce(c.fornecedor_nome, '') || ' ' || 
                coalesce(c.fornecedor_cpf_cnpj, '') || ' ' || 
                coalesce(c.contrato_numero, '') || ' ' || 
                coalesce(c.licitacao_numero, '') || ' ' ||
                coalesce(cr.orgao_nome, '') || ' ' ||
                coalesce(cr.fonte_principal, '') || ' ' ||
                coalesce(cr.fontes_recursos, '') || ' ' ||
                coalesce(cr.principal_programa, '') || ' ' ||
                coalesce(cr.principal_acao, '') || ' ' ||
                regexp_replace(regexp_replace(coalesce(c.fornecedor_nome, ''), '[-./]', ' ', 'g'), '[[:space:]]+', ' ', 'g')
              )),
              websearch_to_tsquery('portuguese', unaccent(${normTermo}))
            )
          ) + greatest(
            similarity(unaccent(coalesce(c.fornecedor_nome, '') || ' ' || coalesce(c.objeto, c.objeto_completo, '') || ' ' || coalesce(c.contrato_numero, '') || ' ' || coalesce(cr.principal_programa, '') || ' ' || coalesce(cr.principal_acao, '')), unaccent(${cleanTermo})),
            word_similarity(unaccent(${cleanTermo}), unaccent(coalesce(c.fornecedor_nome, '') || ' ' || coalesce(c.objeto, c.objeto_completo, '') || ' ' || coalesce(cr.principal_programa, '') || ' ' || coalesce(cr.principal_acao, '')))
          ) + (CASE WHEN c.vencimento_atual >= CURRENT_DATE THEN 0.5 ELSE 0.0 END)
        ) AS rank
      FROM analytics.fct_contratos c
      LEFT JOIN analytics.fct_contratos_recursos cr
        ON cr.portal_slug = c.portal_slug AND cr.contrato_id = c.contrato_id
      WHERE c.portal_slug = ${cleanSlug}
        ${
          filterAno !== null
            ? sql`AND (
                (c.vencimento_atual IS NOT NULL AND EXTRACT(YEAR FROM c.vencimento_atual) >= ${filterAno} AND coalesce(EXTRACT(YEAR FROM c.data_inicio), c.ano) <= ${filterAno})
                OR (c.vencimento_atual IS NULL AND c.ano = ${filterAno})
              )`
            : sql``
        }
        AND (
          to_tsvector('portuguese', unaccent(
            coalesce(c.objeto, '') || ' ' || 
            coalesce(c.objeto_completo, '') || ' ' || 
            coalesce(c.fornecedor_nome, '') || ' ' || 
            coalesce(c.fornecedor_cpf_cnpj, '') || ' ' || 
            coalesce(c.contrato_numero, '') || ' ' || 
            coalesce(c.licitacao_numero, '') || ' ' ||
            coalesce(cr.orgao_nome, '') || ' ' ||
            coalesce(cr.fonte_principal, '') || ' ' ||
            coalesce(cr.fontes_recursos, '') || ' ' ||
            coalesce(cr.principal_programa, '') || ' ' ||
            coalesce(cr.principal_acao, '') || ' ' ||
            regexp_replace(regexp_replace(coalesce(c.fornecedor_nome, ''), '[-./]', ' ', 'g'), '[[:space:]]+', ' ', 'g')
          )) @@ websearch_to_tsquery('portuguese', unaccent(${cleanTermo}))
          OR to_tsvector('portuguese', unaccent(
            coalesce(c.objeto, '') || ' ' || 
            coalesce(c.objeto_completo, '') || ' ' || 
            coalesce(c.fornecedor_nome, '') || ' ' || 
            coalesce(c.fornecedor_cpf_cnpj, '') || ' ' || 
            coalesce(c.contrato_numero, '') || ' ' || 
            coalesce(c.licitacao_numero, '') || ' ' ||
            coalesce(cr.orgao_nome, '') || ' ' ||
            coalesce(cr.fonte_principal, '') || ' ' ||
            coalesce(cr.fontes_recursos, '') || ' ' ||
            coalesce(cr.principal_programa, '') || ' ' ||
            coalesce(cr.principal_acao, '') || ' ' ||
            regexp_replace(regexp_replace(coalesce(c.fornecedor_nome, ''), '[-./]', ' ', 'g'), '[[:space:]]+', ' ', 'g')
          )) @@ websearch_to_tsquery('portuguese', unaccent(${normTermo}))
          OR unaccent(coalesce(c.contrato_numero, '')) ILIKE ('%' || unaccent(${cleanTermo}) || '%')
          OR unaccent(coalesce(c.fornecedor_nome, '')) ILIKE ('%' || unaccent(${cleanTermo}) || '%')
          OR unaccent(coalesce(c.fornecedor_nome, '')) ILIKE ('%' || unaccent(${normTermo}) || '%')
          OR unaccent(coalesce(c.fornecedor_cpf_cnpj, '')) ILIKE ('%' || unaccent(${cleanTermo}) || '%')
          OR unaccent(coalesce(c.licitacao_numero, '')) ILIKE ('%' || unaccent(${cleanTermo}) || '%')
          OR unaccent(coalesce(c.objeto, c.objeto_completo, '')) ILIKE ('%' || unaccent(${cleanTermo}) || '%')
          OR unaccent(coalesce(c.objeto, c.objeto_completo, '')) ILIKE ('%' || unaccent(${normTermo}) || '%')
          OR unaccent(coalesce(cr.orgao_nome, '')) ILIKE ('%' || unaccent(${cleanTermo}) || '%')
          OR unaccent(coalesce(cr.fonte_principal, '')) ILIKE ('%' || unaccent(${cleanTermo}) || '%')
          OR unaccent(coalesce(cr.fontes_recursos, '')) ILIKE ('%' || unaccent(${cleanTermo}) || '%')
          OR unaccent(coalesce(cr.principal_programa, '')) ILIKE ('%' || unaccent(${cleanTermo}) || '%')
          OR unaccent(coalesce(cr.principal_acao, '')) ILIKE ('%' || unaccent(${cleanTermo}) || '%')
          OR regexp_replace(regexp_replace(unaccent(coalesce(c.fornecedor_nome, '')), '[-./]', ' ', 'g'), '[[:space:]]+', ' ', 'g') ILIKE ('%' || unaccent(${normTermo}) || '%')
          ${hasDigitsDoc ? sql`OR regexp_replace(coalesce(c.fornecedor_cpf_cnpj, ''), '[^0-9]', '', 'g') ILIKE ('%' || ${digitsTermo} || '%')` : sql``}
          ${
            enableTrigram
              ? sql`
                OR word_similarity(unaccent(${cleanTermo}), unaccent(coalesce(c.fornecedor_nome, '') || ' ' || coalesce(c.objeto, c.objeto_completo, '') || ' ' || coalesce(cr.principal_programa, '') || ' ' || coalesce(cr.principal_acao, ''))) > 0.50
                OR similarity(unaccent(coalesce(c.fornecedor_nome, '') || ' ' || coalesce(c.objeto, c.objeto_completo, '') || ' ' || coalesce(cr.principal_programa, '') || ' ' || coalesce(cr.principal_acao, '')), unaccent(${cleanTermo})) > 0.50
              `
              : sql``
          }
        )
      ORDER BY 
        CASE 
          WHEN unaccent(coalesce(c.contrato_numero, '')) = unaccent(${cleanTermo}) THEN 1
          WHEN unaccent(coalesce(c.contrato_numero, '')) ILIKE (unaccent(${cleanTermo}) || '%') THEN 2
          ELSE 3 
        END,
        rank DESC,
        c.ano DESC
      LIMIT ${maxResults}
    `;

    const result = await query.execute(db);
    return (result.rows ?? []).map((r) => {
      const num = r.numero ? String(r.numero) : "";
      const ano = Number(r.ano) || 0;
      const slug = String(r.portal_slug);
      const dataInicio = formatDateValue(r.data_inicio);
      const vencimentoAtual = formatDateValue(r.vencimento_atual);

      return {
        id: String(r.id),
        tipo: "contrato",
        numero: num,
        objeto: String(r.objeto || ""),
        fornecedorNome: r.fornecedor_nome ? String(r.fornecedor_nome) : null,
        valor: Number(r.valor) || 0,
        status: r.status ? String(r.status) : null,
        statusCodigo: null,
        modalidade: r.modalidade ? String(r.modalidade) : null,
        ano,
        anoCelebracao: ano > 0 ? ano : undefined,
        dataInicio,
        vencimentoAtual,
        portalSlug: slug,
        href: `/${slug}/licitacoes?ano=${filterAno ?? ano}&contratoNumero=${encodeURIComponent(num)}#contratos-servicos-vigentes`,
        orgaoNome: r.orgao_nome ? String(r.orgao_nome) : null,
        fontePrincipal: r.fonte_principal ? String(r.fonte_principal) : null,
        fontesRecursos: r.fontes_recursos ? String(r.fontes_recursos) : null,
        programaNome: r.programa_nome ? String(r.programa_nome) : null,
        projetoAtividadeNome: r.projeto_atividade_nome
          ? String(r.projeto_atividade_nome)
          : null,
      };
    });
  };

  try {
    const [licitacoes, contratos] = await Promise.all([
      searchLicitacoes ? fetchLicitacoes() : Promise.resolve([]),
      searchContratos ? fetchContratos() : Promise.resolve([]),
    ]);

    return {
      licitacoes,
      contratos,
      total: licitacoes.length + contratos.length,
    };
  } catch (error) {
    // biome-ignore lint/suspicious/noConsole: registrar o erro é fundamental para diagnosticar falhas de query/extensões no Postgres
    console.error(
      "[searchLicitacoesEContratos] Falha ao executar busca:",
      error,
    );
    return {
      licitacoes: [],
      contratos: [],
      total: 0,
    };
  }
}
