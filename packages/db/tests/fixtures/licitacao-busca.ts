import { readFileSync } from "node:fs";
import path from "node:path";
import { sql } from "kysely";
import { db } from "../../src/client";

const MODEL_PATH = path.resolve(
  __dirname,
  "../../../../elt/transform/models/marts/fct_licitacoes_busca.sql",
);

/** Compila o modelo dbt sem Jinja: refs viram tabelas do schema analytics. */
const compileModel = (): string =>
  readFileSync(MODEL_PATH, "utf8")
    .replace(/\{\{\s*config\(.*?\)\s*\}\}/s, "")
    .replace(/\{\{\s*ref\('([^']+)'\)\s*\}\}/g, "analytics.$1")
    .replace(/\{\{\s*target\.schema\s*\}\}/g, "analytics")
    .replace(
      /\{\{\s*chave_modalidade_licitacao\('([^']+)'\)\s*\}\}/g,
      (_, expressao: string) =>
        `nullif(regexp_replace(lower(analytics.unaccent(trim(${expressao}))), '[^a-z0-9]+', '', 'g'), '')`,
    )
    // mesma expansão da macro chave_numero_licitacao (elt/transform/macros)
    .replace(
      /\{\{\s*chave_numero_licitacao\('([^']+)'\)\s*\}\}/g,
      (_, expressao: string) =>
        `(regexp_match(trim(${expressao}), '^0*([0-9]+)(?:/[0-9]{2,4})?$'))[1]`,
    );

/**
 * Reconstrói `fct_licitacoes_busca` do portal de teste a partir do próprio SQL do modelo dbt, para que a busca
 * enxergue o que os seeds gravaram em licitações, itens e despesas (o mart de busca não é semeado à mão).
 */
export async function refreshLicitacaoBusca(portalSlug: string): Promise<void> {
  await db
    .deleteFrom("fct_licitacoes_busca")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await sql`
    insert into analytics.fct_licitacoes_busca
    select * from (${sql.raw(compileModel())}) as modelo
    where modelo.portal_slug = ${portalSlug}
  `.execute(db);
}
