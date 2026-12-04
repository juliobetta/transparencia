// Redirecionamentos dos slugs antigos de URL. A fonte única é a coluna `slugs_legados` do cadastro
// (elt/transform/seeds/seed_portais.csv); `legacy-slug-redirects.json` é o espelho gerado dentro de apps/web
// (`pnpm --filter web redirects:generate`), porque o build da Vercel pode não enxergar arquivos fora do Root Directory.
// O teste legacy-slug-redirects.spec.ts falha se o JSON divergir do seed.
const fs = require("node:fs");
const path = require("node:path");

const SEED_PORTAIS_PATH = path.resolve(
  __dirname,
  "../../../elt/transform/seeds/seed_portais.csv",
);

// CSV RFC 4180 mínimo (campos entre aspas, aspas duplicadas e vírgulas dentro do campo).
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((cells) => cells.some((cell) => cell !== ""));
}

function legacySlugPairs(csvText) {
  const [header, ...rows] = parseCsv(csvText);
  const slugIndex = header.indexOf("portal_slug");
  const legacyIndex = header.indexOf("slugs_legados");
  if (slugIndex < 0 || legacyIndex < 0) {
    throw new Error(
      "seed_portais.csv sem as colunas portal_slug e slugs_legados",
    );
  }
  return rows.flatMap((cells) =>
    (cells[legacyIndex] || "")
      .split(";")
      .map((legacy) => legacy.trim().toLowerCase())
      .filter(Boolean)
      .map((from) => ({ from: `/${from}`, to: `/${cells[slugIndex]}` })),
  );
}

function legacySlugRedirects(csvText) {
  return expandPairs(legacySlugPairs(csvText));
}

const REDIRECTS_JSON_PATH = path.resolve(
  __dirname,
  "legacy-slug-redirects.json",
);

function expandPairs(pairs) {
  return pairs.flatMap(({ from, to }) => [
    { source: from, destination: to, permanent: true },
    { source: `${from}/:path*`, destination: `${to}/:path*`, permanent: true },
    {
      source: `/api${from}/:path*`,
      destination: `/api${to}/:path*`,
      permanent: true,
    },
  ]);
}

/** Lê o espelho versionado dentro de apps/web (sem depender de arquivos fora do root no build). */
function loadLegacySlugRedirects(jsonPath = REDIRECTS_JSON_PATH) {
  return expandPairs(JSON.parse(fs.readFileSync(jsonPath, "utf-8")));
}

/** Gera o espelho a partir do seed do cadastro. */
function generateLegacySlugPairs(seedPath = SEED_PORTAIS_PATH) {
  return legacySlugPairs(fs.readFileSync(seedPath, "utf-8"));
}

module.exports = {
  expandPairs,
  generateLegacySlugPairs,
  legacySlugPairs,
  legacySlugRedirects,
  loadLegacySlugRedirects,
  parseCsv,
  SEED_PORTAIS_PATH,
  REDIRECTS_JSON_PATH,
};
