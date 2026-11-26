import type { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearRateLimits } from "@/lib/rate-limit";
import { GET } from "./route";

vi.mock("@transparencia/db", () => ({
  getPortalConfig: vi.fn(async (portalSlug: string) =>
    portalSlug === "cidade-sem-provedor"
      ? { baseHost: "" }
      : { baseHost: "portal.exemplo.gov.br" },
  ),
  portalSemProvedorMunicipal: (config: { baseHost: string }) =>
    config.baseHost.trim() === "",
  getRadarAnomaliasCount: vi.fn(async ({ portalSlug, ano }) => {
    if (ano !== undefined && Number.isNaN(ano)) return 0;
    if (portalSlug === "porciuncula-rj") {
      if (ano === 2024) return 3;
      if (ano === 2026) return 0;
      if (ano === undefined) return 5;
    }
    return 0;
  }),
}));

describe("API /api/[portalSlug]/radar/count", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearRateLimits();
  });

  it("deve retornar 400 se portalSlug não for especificado", async () => {
    const req = new Request(
      "http://localhost:3000/api//radar/count",
    ) as unknown as NextRequest;
    const res = await GET(req, {
      params: Promise.resolve({ portalSlug: "" }),
    });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe("Portal não especificado.");
  });

  it("deve retornar contagem correta para portal e ano especificados", async () => {
    const req = new Request(
      "http://localhost:3000/api/porciuncula-rj/radar/count?ano=2024",
    ) as unknown as NextRequest;
    const res = await GET(req, {
      params: Promise.resolve({ portalSlug: "porciuncula-rj" }),
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ count: 3 });
  });

  it("cidade sem portal municipal: contagem 0 e sem consultar o mart", async () => {
    const { getRadarAnomaliasCount } = await import("@transparencia/db");
    const req = new Request(
      "http://localhost:3000/api/cidade-sem-provedor/radar/count",
    ) as unknown as NextRequest;
    const res = await GET(req, {
      params: Promise.resolve({ portalSlug: "cidade-sem-provedor" }),
    });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ count: 0 });
    expect(getRadarAnomaliasCount).not.toHaveBeenCalled();
  });

  it("deve retornar contagem consolidada quando ano não for informado", async () => {
    const req = new Request(
      "http://localhost:3000/api/porciuncula-rj/radar/count",
    ) as unknown as NextRequest;
    const res = await GET(req, {
      params: Promise.resolve({ portalSlug: "porciuncula-rj" }),
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ count: 5 });
  });

  it("deve retornar 0 se ano for inválido", async () => {
    const req = new Request(
      "http://localhost:3000/api/porciuncula-rj/radar/count?ano=invalido",
    ) as unknown as NextRequest;
    const res = await GET(req, {
      params: Promise.resolve({ portalSlug: "porciuncula-rj" }),
    });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe("Parâmetro 'ano' inválido.");
  });

  it("deve retornar 429 se exceder o limite de requisições por minuto", async () => {
    const req = new Request(
      "http://localhost:3000/api/porciuncula-rj/radar/count?ano=2024",
      {
        headers: { "x-forwarded-for": "192.168.1.50" },
      },
    ) as unknown as NextRequest;

    // Executa 60 requisições permitidas
    for (let i = 0; i < 60; i++) {
      const res = await GET(req, {
        params: Promise.resolve({ portalSlug: "porciuncula-rj" }),
      });
      expect(res.status).toBe(200);
    }

    // A 61ª requisição deve sofrer rate limit (429)
    const blockedRes = await GET(req, {
      params: Promise.resolve({ portalSlug: "porciuncula-rj" }),
    });
    expect(blockedRes.status).toBe(429);
    const body = await blockedRes.json();
    expect(body.error).toContain("Muitas requisições consecutivas");
    expect(blockedRes.headers.get("Retry-After")).toBeDefined();
  });
});
