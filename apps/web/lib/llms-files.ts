import { createRequire } from "node:module";
import { portalSemProvedorMunicipal } from "@transparencia/db";

const { parseCsv } = createRequire(import.meta.url)(
  "./legacy-slug-redirects.js",
) as { parseCsv: (text: string) => string[][] };

/** O que o llms.txt precisa saber de cada município cadastrado. */
export interface LlmsPortalEntry {
  portalSlug: string;
  displayName: string;
  uf: string;
  codIbge?: number;
  slugsLegados: string[];
  previdenciaSigla?: string;
  previdenciaNome?: string;
  semProvedorMunicipal: boolean;
}

export const MUNICIPIOS_LISTA_PLACEHOLDER = "{{MUNICIPIOS_LISTA}}";
export const MUNICIPIOS_TABELA_PLACEHOLDER = "{{MUNICIPIOS_TABELA}}";

const orderedBySlug = (portais: readonly LlmsPortalEntry[]) =>
  [...portais].sort((a, b) => a.portalSlug.localeCompare(b.portalSlug));

const aliasesText = (entry: LlmsPortalEntry) =>
  entry.slugsLegados.length > 0
    ? entry.slugsLegados.map((slug) => `\`/${slug}\``).join(", ")
    : "nenhum";

const previdenciaText = (entry: LlmsPortalEntry) => {
  if (!entry.previdenciaSigla) return "não cadastrado";
  return entry.previdenciaNome
    ? `${entry.previdenciaSigla} (${entry.previdenciaNome})`
    : entry.previdenciaSigla;
};

const coverageText = (entry: LlmsPortalEntry) =>
  entry.semProvedorMunicipal
    ? "sem portal municipal integrado (dados federais e estaduais)"
    : "com portal municipal integrado";

export function renderMunicipiosLista(
  portais: readonly LlmsPortalEntry[],
): string {
  return orderedBySlug(portais)
    .map((entry, index) =>
      [
        `${index + 1}. **${entry.displayName} (${entry.uf})**`,
        `   - **Slug Canônico:** \`${entry.portalSlug}\``,
        `   - **Aliases com Redirecionamento 308:** ${aliasesText(entry)}`,
        `   - **Código IBGE:** ${entry.codIbge ? `\`${entry.codIbge}\`` : "não informado"}`,
        `   - **Cobertura:** ${coverageText(entry)}`,
        `   - **RPPS:** ${previdenciaText(entry)}`,
      ].join("\n"),
    )
    .join("\n\n");
}

export function renderMunicipiosTabela(
  portais: readonly LlmsPortalEntry[],
): string {
  return orderedBySlug(portais)
    .map(
      (entry) =>
        `| **${entry.displayName}** | ${entry.uf} | ${entry.codIbge ? `\`${entry.codIbge}\`` : "não informado"} | \`${entry.portalSlug}\` | ${aliasesText(entry)} | ${previdenciaText(entry)} |`,
    )
    .join("\n");
}

export function renderLlmsFiles({
  llmsTemplate,
  llmsFullTemplate,
  portais,
}: {
  llmsTemplate: string;
  llmsFullTemplate: string;
  portais: readonly LlmsPortalEntry[];
}): { llms: string; llmsFull: string } {
  return {
    llms: llmsTemplate.replace(MUNICIPIOS_LISTA_PLACEHOLDER, () =>
      renderMunicipiosLista(portais),
    ),
    llmsFull: llmsFullTemplate.replace(MUNICIPIOS_TABELA_PLACEHOLDER, () =>
      renderMunicipiosTabela(portais),
    ),
  };
}

/** Cadastro em disco (`seed_portais.csv`): mesma fonte do `dim_portais` que `getAllPortais()` lê. */
export function portaisFromSeedCsv(csvText: string): LlmsPortalEntry[] {
  const [header, ...rows] = parseCsv(csvText);
  const column = (cells: string[], name: string) =>
    (cells[header.indexOf(name)] ?? "").trim();
  return rows.map((cells) => ({
    portalSlug: column(cells, "portal_slug"),
    displayName: column(cells, "display_name"),
    uf: column(cells, "uf"),
    codIbge: Number(column(cells, "cod_ibge")) || undefined,
    slugsLegados: column(cells, "slugs_legados")
      .split(";")
      .map((slug) => slug.trim().toLowerCase())
      .filter(Boolean),
    previdenciaSigla:
      column(cells, "previdencia_habilitado") === "true"
        ? column(cells, "previdencia_sigla") || undefined
        : undefined,
    previdenciaNome:
      column(cells, "previdencia_habilitado") === "true"
        ? column(cells, "previdencia_nome") || undefined
        : undefined,
    semProvedorMunicipal: portalSemProvedorMunicipal({
      baseHost: column(cells, "base_host"),
    }),
  }));
}
