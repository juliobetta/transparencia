// Redirecionamentos dos slugs antigos de URL, gerados da coluna `slugs_legados` do cadastro
// (elt/transform/seeds/seed_portais.csv): a única fonte dos apelidos. Sem lista própria aqui.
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
  return legacySlugPairs(csvText).flatMap(({ from, to }) => [
    { source: from, destination: to, permanent: true },
    { source: `${from}/:path*`, destination: `${to}/:path*`, permanent: true },
  ]);
}

function loadLegacySlugRedirects(seedPath = SEED_PORTAIS_PATH) {
  return legacySlugRedirects(fs.readFileSync(seedPath, "utf-8"));
}

module.exports = { legacySlugRedirects, loadLegacySlugRedirects, parseCsv };
