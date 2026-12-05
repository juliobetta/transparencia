import { describe, expect, it } from "vitest";

describe("next.config.js municipal alias redirects", () => {
  it("deve conter regras de redirecionamento HTTP 308 para todos os aliases municipais", async () => {
    const nextConfig = await import("../../next.config.js");
    const config = nextConfig.default || nextConfig;
    if (typeof config.redirects !== "function") {
      throw new Error("config.redirects is not a function");
    }
    const redirects = await config.redirects();
    expect(Array.isArray(redirects)).toBe(true);

    const checkRedirect = (source: string, destination: string) => {
      const match = redirects.find(
        (r: { source: string; destination: string; permanent?: boolean }) =>
          r.source === source &&
          r.destination === destination &&
          r.permanent === true,
      );
      expect(
        match,
        `Redirecionamento não encontrado: ${source} -> ${destination}`,
      ).toBeDefined();
    };

    // Natividade
    checkRedirect("/natividade", "/natividade-rj");
    checkRedirect("/natividade/:path*", "/natividade-rj/:path*");

    // Porciúncula
    checkRedirect("/porciuncula", "/porciuncula-rj");
    checkRedirect("/porciuncula/:path*", "/porciuncula-rj/:path*");

    // Slugs antigos `nome_prefeitura`: direto ao slug novo, também na API e na imagem OG
    checkRedirect("/porciuncula_prefeitura", "/porciuncula-rj");
    checkRedirect("/porciuncula_prefeitura/:path*", "/porciuncula-rj/:path*");
    checkRedirect(
      "/api/porciuncula_prefeitura/:path*",
      "/api/porciuncula-rj/:path*",
    );
    checkRedirect("/natividade_prefeitura/:path*", "/natividade-rj/:path*");
    checkRedirect(
      "/api/natividade_prefeitura/:path*",
      "/api/natividade-rj/:path*",
    );

    // Sem cadeia: nenhum destino é, ele mesmo, a origem de outro redirect
    const sources = new Set(redirects.map((r: { source: string }) => r.source));
    const chained = redirects.filter(
      (r: { source: string; destination: string }) =>
        !r.source.startsWith("/:portalSlug") && sources.has(r.destination),
    );
    expect(chained).toEqual([]);

    // Previdência canônica
    checkRedirect("/:portalSlug/caprem", "/:portalSlug/previdencia");
    checkRedirect(
      "/:portalSlug/caprem/:path*",
      "/:portalSlug/previdencia/:path*",
    );
  });
});
