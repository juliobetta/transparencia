import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearRateLimits } from "@/lib/rate-limit";
import { GET } from "./route";

const getEmpenhosDoProcesso = vi.fn();
const getPortalConfig = vi.fn();

vi.mock("@transparencia/db", () => ({
  TAMANHO_PAGINA_EMPENHOS_PROCESSO: 50,
  getPortalConfig: (...argumentos: unknown[]) => getPortalConfig(...argumentos),
  getEmpenhosDoProcesso: (...argumentos: unknown[]) =>
    getEmpenhosDoProcesso(...argumentos),
}));

const RESPOSTA = {
  empenhos: [],
  totalEmpenhos: 0,
  totalEmpenhado: 0,
  totalLiquidado: 0,
  totalPago: 0,
};

function chamar(consulta: string, portalSlug = "portal-teste", ip = "1.1.1.1") {
  const requisicao = new NextRequest(
    `http://localhost/api/${portalSlug}/licitacoes/empenhos?${consulta}`,
    { headers: { "x-forwarded-for": ip } },
  );
  return GET(requisicao, { params: Promise.resolve({ portalSlug }) });
}

const VALIDA = "numero=000121/26&ano=2026&empresaId=1";

describe("GET /api/[portalSlug]/licitacoes/empenhos", () => {
  beforeEach(() => {
    clearRateLimits();
    getEmpenhosDoProcesso.mockReset().mockResolvedValue(RESPOSTA);
    getPortalConfig
      .mockReset()
      .mockResolvedValue({ portalSlug: "portal-teste" });
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it.each([
    ["sem numero", "ano=2026&empresaId=1"],
    ["sem empresaId", "numero=1&ano=2026"],
    ["ano não inteiro", "numero=1&empresaId=1&ano=20x6"],
    ["ano fora do intervalo", "numero=1&empresaId=1&ano=99999"],
    ["página zero", `${VALIDA}&pagina=0`],
    ["página decimal", `${VALIDA}&pagina=1.5`],
    ["página acima do teto", `${VALIDA}&pagina=1001`],
    ["numero enorme", `numero=${"9".repeat(65)}&ano=2026&empresaId=1`],
  ])("400: %s", async (_descricao, consulta) => {
    const resposta = await chamar(consulta);

    expect(resposta.status).toBe(400);
    expect(getEmpenhosDoProcesso).not.toHaveBeenCalled();
  });

  it("404 para portal desconhecido", async () => {
    getPortalConfig.mockResolvedValue(null);

    const resposta = await chamar(VALIDA, "portal-que-nao-existe");

    expect(resposta.status).toBe(404);
    expect(getEmpenhosDoProcesso).not.toHaveBeenCalled();
  });

  it("429 depois de 60 requisições do mesmo IP no mesmo portal", async () => {
    await Promise.all(Array.from({ length: 60 }, () => chamar(VALIDA)));

    const bloqueada = await chamar(VALIDA);
    const outroPortal = await chamar(VALIDA, "outro-portal");

    expect(bloqueada.status).toBe(429);
    expect(bloqueada.headers.get("Retry-After")).toBeTruthy();
    expect(outroPortal.status).toBe(200);
  });

  it("paginação: deslocamento = (pagina - 1) * 50", async () => {
    await chamar(`${VALIDA}&pagina=3`);

    expect(getEmpenhosDoProcesso).toHaveBeenCalledWith("portal-teste", {
      ano: 2026,
      licitacaoNumero: "000121/26",
      empresaId: "1",
      modalidade: null,
      limite: 50,
      deslocamento: 100,
    });
  });

  it("repassa a modalidade para a consulta e aceita a falta dela", async () => {
    await chamar(`${VALIDA}&modalidade=Pregão - Eletrônico`);
    await chamar(VALIDA);

    expect(getEmpenhosDoProcesso.mock.calls[0][1].modalidade).toBe(
      "Pregão - Eletrônico",
    );
    expect(getEmpenhosDoProcesso.mock.calls[1][1].modalidade).toBeNull();
  });

  it("primeira página por padrão", async () => {
    const resposta = await chamar(VALIDA);

    expect(resposta.status).toBe(200);
    expect(getEmpenhosDoProcesso.mock.calls[0][1].deslocamento).toBe(0);
  });

  it("500 controlado quando a consulta falha", async () => {
    getEmpenhosDoProcesso.mockRejectedValue(new Error("banco fora"));

    const resposta = await chamar(VALIDA);

    expect(resposta.status).toBe(500);
    expect(await resposta.json()).toEqual({
      error: "Não foi possível carregar os empenhos agora.",
    });
  });
});
