import { getPortalSlugs } from "@transparencia/db";
import { beforeEach, describe, expect, it, vi } from "vitest";
import sitemap from "./sitemap";

vi.mock("@transparencia/db", () => ({
  getPortalSlugs: vi.fn(),
}));

vi.mock("@/env", () => ({
  env: { NEXT_PUBLIC_APP_URL: "https://portal.example.test" },
}));

const syntheticSlugs = Array.from(
  { length: 13 },
  (_, index) => `cidade-sintetica-${String(index + 1).padStart(2, "0")}-zz`,
);

describe("sitemap", () => {
  beforeEach(() => {
    vi.mocked(getPortalSlugs).mockResolvedValue(syntheticSlugs);
  });

  it("lista as páginas de cada cidade cadastrada, sem depender de lista fixa", async () => {
    const urls = (await sitemap()).map((entry) => entry.url);

    for (const slug of syntheticSlugs) {
      expect(urls).toContain(`https://portal.example.test/${slug}`);
      expect(urls).toContain(`https://portal.example.test/${slug}/saude`);
    }
  });

  it("repete o mesmo conjunto de rotas para toda cidade e não inclui cidade fora do cadastro", async () => {
    const urls = (await sitemap()).map((entry) => entry.url);
    const routesBySlug = syntheticSlugs.map(
      (slug) =>
        urls.filter((url) => url.includes(`/${slug}/`) || url.endsWith(slug))
          .length,
    );

    expect(new Set(routesBySlug).size).toBe(1);
    expect(urls.some((url) => url.includes("cidade-fora-do-cadastro"))).toBe(
      false,
    );
  });

  it("não inventa cidade quando o cadastro está vazio", async () => {
    vi.mocked(getPortalSlugs).mockResolvedValue([]);

    const urls = (await sitemap()).map((entry) => entry.url);

    expect(urls).toEqual(
      expect.not.arrayContaining([expect.stringContaining("/saude")]),
    );
  });
});
