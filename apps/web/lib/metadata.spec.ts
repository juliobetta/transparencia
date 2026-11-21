import { getPortalConfig } from "@transparencia/db";
import { describe, expect, it, vi } from "vitest";
import {
  createPortalMetadata,
  createSecaoMunicipalMetadata,
  formatBaseUrl,
} from "./metadata";

vi.mock("@transparencia/db", () => ({
  getPortalConfig: vi.fn().mockResolvedValue({
    displayName: "Prefeitura de Porciúncula",
    uf: "RJ",
    baseHost: "portal.exemplo.gov.br",
  }),
  portalSemProvedorMunicipal: (config: { baseHost: string }) =>
    config.baseHost.trim() === "",
}));

describe("createPortalMetadata", () => {
  it("formata a baseUrl corretamente com e sem protocolo", () => {
    expect(formatBaseUrl("maistransparencia.com")).toBe(
      "https://maistransparencia.com",
    );
    expect(formatBaseUrl("https://transparencia.gov.br/")).toBe(
      "https://transparencia.gov.br",
    );
    expect(formatBaseUrl(undefined)).toBe("https://maistransparencia.com");
  });

  it("gera metadados com imagens OpenGraph dinâmicas de 1200x630 e Twitter Card para rota raiz", async () => {
    const metadata = await createPortalMetadata(
      "Visão Geral",
      "porciuncula_prefeitura",
      {
        path: "",
        description: "Visão geral das contas",
      },
    );

    expect(metadata.title).toBe("Visão Geral | Prefeitura de Porciúncula");
    expect(metadata.openGraph?.images).toEqual([
      {
        url: "https://maistransparencia.com/porciuncula_prefeitura/opengraph-image",
        width: 1200,
        height: 630,
        alt: "Visão Geral | Prefeitura de Porciúncula",
      },
    ]);
    expect(metadata.twitter?.images).toEqual([
      "https://maistransparencia.com/porciuncula_prefeitura/opengraph-image",
    ]);
  });

  it("gera metadados com imagens OpenGraph para sub-rotas como /despesas", async () => {
    const metadata = await createPortalMetadata(
      "Despesas",
      "porciuncula_prefeitura",
      {
        path: "/despesas",
      },
    );

    expect(metadata.openGraph?.images).toEqual([
      {
        url: "https://maistransparencia.com/porciuncula_prefeitura/despesas/opengraph-image",
        width: 1200,
        height: 630,
        alt: "Despesas | Prefeitura de Porciúncula",
      },
    ]);
    expect(metadata.twitter?.images).toEqual([
      "https://maistransparencia.com/porciuncula_prefeitura/despesas/opengraph-image",
    ]);
  });

  it("respeita NEXT_PUBLIC_APP_URL e NEXT_PUBLIC_SITE_NAME customizados", async () => {
    vi.stubEnv(
      "NEXT_PUBLIC_APP_URL",
      "https://transparencia.meumunicipio.gov.br",
    );
    vi.stubEnv("NEXT_PUBLIC_SITE_NAME", "Transparência Aberta");

    const metadata = await createPortalMetadata(
      "Saúde",
      "porciuncula_prefeitura",
      {
        path: "/saude",
      },
    );

    expect(metadata.openGraph?.siteName).toBe("Transparência Aberta");
    expect(metadata.openGraph?.images).toEqual([
      {
        url: "https://transparencia.meumunicipio.gov.br/porciuncula_prefeitura/saude/opengraph-image",
        width: 1200,
        height: 630,
        alt: "Saúde | Prefeitura de Porciúncula",
      },
    ]);

    vi.unstubAllEnvs();
  });
});

describe("createSecaoMunicipalMetadata", () => {
  it("cidade sem provedor municipal: página indisponível fora dos buscadores", async () => {
    vi.mocked(getPortalConfig).mockResolvedValue({
      displayName: "Prefeitura Sem Provedor",
      baseHost: "",
    } as never);

    const metadata = await createSecaoMunicipalMetadata("Receitas", "cidade", {
      path: "/receitas",
    });

    expect(metadata.robots).toEqual({ index: false, follow: true });
    expect(metadata.title).toBe("Receitas | Prefeitura Sem Provedor");
  });

  it("cidade com provedor: metadados normais, sem robots", async () => {
    vi.mocked(getPortalConfig).mockResolvedValue({
      displayName: "Prefeitura Com Provedor",
      baseHost: "portal.exemplo.gov.br",
    } as never);

    const metadata = await createSecaoMunicipalMetadata("Receitas", "cidade", {
      path: "/receitas",
    });

    expect(metadata.robots).toBeUndefined();
  });

  it("slug inexistente: metadados normais, sem robots", async () => {
    vi.mocked(getPortalConfig).mockResolvedValue(null);

    const metadata = await createSecaoMunicipalMetadata("Receitas", "nada");

    expect(metadata.robots).toBeUndefined();
  });
});
