import { sql } from "kysely";
import { db } from "../client";
import {
  normalizePortalSlug,
  PortalNotFoundError,
  parseSlugsLegados,
} from "./portal-slug";

export interface PrevidenciaConfig {
  habilitado: boolean;
  sigla: string;
  nome: string;
  cnpj?: string;
}

export interface PlanoSaudeConfig {
  habilitado: boolean;
  sigla: string;
  nome: string;
  cnpj?: string;
}

export interface HighlightItem {
  slug: string;
  titulo: string;
  descricao?: string;
  icone: string;
}

export interface PortalConfig {
  portalSlug: string;
  displayName: string;
  uf: string;
  portalUrl: string;
  baseHost: string;
  cidadeClean: string;
  anoInicial: number;
  empresaPadrao: string;
  brasaoAsset: string;
  brasaoFonteUrl: string;
  slugsLegados: string[];
  /** Código IBGE de 7 dígitos; ausente quando o cadastro não o traz. */
  codIbge?: number;
  /** Mesorregião do IBGE, do cadastro; ausente quando a cidade não tem região. */
  regiao?: string;
  /** População residente estimada do ano mais recente da fonte; ausente quando a cidade não tem. */
  populacaoResidente?: number;
  anoPopulacaoReferencia?: number;
  dataExtracao: string;
  dataExtracaoDate: Date | null;
  previdencia: PrevidenciaConfig;
  planoSaude?: PlanoSaudeConfig;
  highlights: HighlightItem[];
}

export interface EntidadeItem {
  id: string;
  nome: string;
}

export function parseRowToPortalConfig(
  row: Record<string, unknown>,
): PortalConfig {
  let dataExtracaoStr = "";

  const dataExtracaoDate: Date | null = (() => {
    if (!row.data_extracao) return null;
    if (row.data_extracao instanceof Date) {
      if (Number.isNaN(row.data_extracao.getTime())) return null;
      const y = row.data_extracao.getUTCFullYear();
      const m = row.data_extracao.getUTCMonth();
      const d = row.data_extracao.getUTCDate();
      return new Date(Date.UTC(y, m, d, 12, 0, 0));
    }
    if (
      typeof row.data_extracao === "object" &&
      "toISOString" in (row.data_extracao as Record<string, unknown>)
    ) {
      const d = row.data_extracao as unknown as Date;
      if (Number.isNaN(d.getTime())) return null;
      const y = d.getUTCFullYear();
      const m = d.getUTCMonth();
      const day = d.getUTCDate();
      return new Date(Date.UTC(y, m, day, 12, 0, 0));
    }
    const str = String(row.data_extracao).trim();
    if (!str) return null;
    const normalized = str.includes(" ") ? str.replace(" ", "T") : str;
    const parsed = normalized.includes("T")
      ? new Date(normalized)
      : new Date(`${normalized}T12:00:00Z`);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  })();

  if (dataExtracaoDate) {
    dataExtracaoStr = dataExtracaoDate.toISOString().split("T")[0];
  } else if (row.data_extracao) {
    dataExtracaoStr = String(row.data_extracao).split("T")[0];
  }

  // Sem provedor municipal o cadastro não informa o RPPS (a flag fica falsa por falta de portal,
  // não por inexistência do fundo); quem diz se há RPPS é o SICONFI.
  const semProvedorMunicipal = String(row.base_host || "").trim() === "";
  const previdenciaHabilitado = Boolean(
    semProvedorMunicipal ||
      row.previdencia_habilitado === true ||
      row.previdencia_habilitado === "true" ||
      row.previdencia_habilitado === 1,
  );

  const previdencia: PrevidenciaConfig = {
    habilitado: previdenciaHabilitado,
    sigla: String(row.previdencia_sigla || ""),
    nome: String(row.previdencia_nome || ""),
    cnpj: row.previdencia_cnpj ? String(row.previdencia_cnpj) : undefined,
  };

  const planoSaudeHabilitado = Boolean(
    row.plano_saude_habilitado === true ||
      row.plano_saude_habilitado === "true" ||
      row.plano_saude_habilitado === 1,
  );

  const planoSaude: PlanoSaudeConfig = {
    habilitado: planoSaudeHabilitado,
    sigla: String(row.plano_saude_sigla || ""),
    nome: String(row.plano_saude_nome || ""),
    cnpj: row.plano_saude_cnpj ? String(row.plano_saude_cnpj) : undefined,
  };

  const highlights: HighlightItem[] = (() => {
    if (!row.highlights_json) return [];
    try {
      const raw =
        typeof row.highlights_json === "string"
          ? JSON.parse(row.highlights_json)
          : row.highlights_json;
      if (Array.isArray(raw)) {
        return raw.map((item) => ({
          slug: String(item.slug || ""),
          titulo: String(item.titulo || ""),
          descricao: item.descricao ? String(item.descricao) : undefined,
          icone: String(item.icone || ""),
        }));
      }
    } catch {
      return [];
    }
    return [];
  })();

  return {
    portalSlug: String(row.portal_slug || ""),
    displayName: String(row.display_name || ""),
    uf: String(row.uf || ""),
    portalUrl: String(row.portal_url || ""),
    baseHost: String(row.base_host || ""),
    cidadeClean: String(row.cidade_clean || ""),
    anoInicial: Number(row.ano_inicial) || new Date().getFullYear(),
    empresaPadrao: String(row.empresa_padrao || ""),
    brasaoAsset: String(row.brasao_asset || ""),
    brasaoFonteUrl: String(row.brasao_fonte_url || ""),
    slugsLegados: parseSlugsLegados(row.slugs_legados),
    codIbge: Number(row.cod_ibge) || undefined,
    regiao: String(row.regiao ?? "").trim() || undefined,
    populacaoResidente: Number(row.populacao_residente) || undefined,
    anoPopulacaoReferencia: Number(row.ano_populacao_referencia) || undefined,
    dataExtracao: dataExtracaoStr,
    dataExtracaoDate,
    previdencia,
    planoSaude,
    highlights,
  };
}

/** Slug canônico a partir do slug atual ou de um apelido legado do cadastro; `null` se nenhum portal responde por ele. */
export async function resolvePortalSlug(
  slug: string | null | undefined,
): Promise<string | null> {
  const normalized = normalizePortalSlug(slug);
  if (!normalized) return null;
  const result = await sql<{ portal_slug: string }>`
    select portal_slug from dim_portais
    where portal_slug = ${normalized}
      or ${normalized} = any(string_to_array(coalesce(slugs_legados, ''), ';'))
    limit 1
  `.execute(db);
  return result.rows[0]?.portal_slug ?? null;
}

/** `null` quando o slug não existe no cadastro; falha do banco propaga (nunca devolve outra cidade). */
export async function getPortalConfig(
  portalSlug: string,
): Promise<PortalConfig | null> {
  const normalized = normalizePortalSlug(portalSlug);
  if (!normalized) return null;
  const result = await sql<Record<string, unknown>>`
    select * from dim_portais
    where portal_slug = ${normalized}
      or ${normalized} = any(string_to_array(coalesce(slugs_legados, ''), ';'))
    limit 1
  `.execute(db);

  return result.rows[0] ? parseRowToPortalConfig(result.rows[0]) : null;
}

/** Como `getPortalConfig`, mas slug fora do cadastro vira `PortalNotFoundError` (a borda decide: 404 ou estado neutro). */
export async function requirePortalConfig(
  portalSlug: string,
): Promise<PortalConfig> {
  const config = await getPortalConfig(portalSlug);
  if (!config) throw new PortalNotFoundError(portalSlug);
  return config;
}

export async function getAllPortais(): Promise<PortalConfig[]> {
  const result = await sql<Record<string, unknown>>`
    select * from dim_portais order by unaccent(lower(display_name)) asc, display_name asc
  `.execute(db);

  return result.rows.map(parseRowToPortalConfig);
}

export async function getEntidades(
  portalSlug: string,
): Promise<EntidadeItem[]> {
  // O slug vale direto em dim_orgao ou como apelido legado de um portal do cadastro; falha do banco propaga:
  // devolver [] viraria 404 de cidade válida.
  const normalized = normalizePortalSlug(portalSlug);
  if (!normalized) return [];
  const result = await sql<{ id: string; nome: string }>`
    select empresa_id as id, orgao_nome as nome from dim_orgao
    where portal_slug = ${normalized}
       or portal_slug in (
         select portal_slug from dim_portais
         where ${normalized} = any(string_to_array(coalesce(slugs_legados, ''), ';'))
       )
    order by case when empresa_id ~ '^[0-9]+$' then empresa_id::integer else 999 end asc, empresa_id asc
  `.execute(db);

  return result.rows.map((row) => ({
    id: String(row.id),
    nome: String(row.nome || ""),
  }));
}

/**
 * Slugs dos portais cadastrados. Cadastro vazio devolve `[]`; falha da consulta propaga: devolver `[]` aqui faria
 * `generateStaticParams` e as páginas tratarem todo portal como inexistente.
 */
export async function getPortalSlugs(): Promise<string[]> {
  const result = await sql<{ portal_slug: string }>`
    select distinct portal_slug from dim_portais where portal_slug is not null order by portal_slug asc
  `.execute(db);

  return result.rows.map((row) => String(row.portal_slug)).filter(Boolean);
}
