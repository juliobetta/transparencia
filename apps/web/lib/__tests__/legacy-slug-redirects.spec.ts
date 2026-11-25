import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const {
  expandPairs,
  generateLegacySlugPairs,
  legacySlugRedirects,
  loadLegacySlugRedirects,
  parseCsv,
} = require("../legacy-slug-redirects");

const csv = [
  "portal_slug,highlights_json,slugs_legados",
  'cidade-a-zz,"[{""slug"":""x"",""a"":1}]",antigo-a;outro-a',
  "cidade-b-zz,[],",
].join("\n");

describe("legacySlugRedirects", () => {
  it("lê campos entre aspas com vírgula e aspas duplicadas", () => {
    expect(parseCsv(csv)[1][1]).toBe('[{"slug":"x","a":1}]');
  });

  it("gera redirecionamento permanente da raiz, das subrotas (página, modal, imagem OG) e da API só para quem tem apelido", () => {
    expect(legacySlugRedirects(csv)).toEqual([
      { source: "/antigo-a", destination: "/cidade-a-zz", permanent: true },
      {
        source: "/antigo-a/:path*",
        destination: "/cidade-a-zz/:path*",
        permanent: true,
      },
      {
        source: "/api/antigo-a/:path*",
        destination: "/api/cidade-a-zz/:path*",
        permanent: true,
      },
      { source: "/outro-a", destination: "/cidade-a-zz", permanent: true },
      {
        source: "/outro-a/:path*",
        destination: "/cidade-a-zz/:path*",
        permanent: true,
      },
      {
        source: "/api/outro-a/:path*",
        destination: "/api/cidade-a-zz/:path*",
        permanent: true,
      },
    ]);
  });

  it("falha alto quando o cadastro não tem a coluna", () => {
    expect(() => legacySlugRedirects("portal_slug\nx")).toThrow(
      /slugs_legados/,
    );
  });

  it("o espelho JSON dentro de apps/web está em dia com o seed: rode `pnpm --filter web redirects:generate`", () => {
    expect(loadLegacySlugRedirects()).toEqual(
      expandPairs(generateLegacySlugPairs()),
    );
  });
});
