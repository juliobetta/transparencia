import { beforeEach, describe, expect, it, vi } from "vitest";

const { getPortalConfigMock, sendConfirmationMock, subscribeNewsletterMock } =
  vi.hoisted(() => ({
    getPortalConfigMock: vi.fn(),
    sendConfirmationMock: vi.fn(),
    subscribeNewsletterMock: vi.fn(),
  }));

vi.mock("@transparencia/db", () => ({
  getPortalConfig: getPortalConfigMock,
  subscribeNewsletter: subscribeNewsletterMock,
}));
vi.mock("@/env", () => ({
  env: { NEXT_PUBLIC_APP_URL: "https://site.exemplo" },
}));
vi.mock("../../../../lib/rate-limit", () => ({
  checkEmailRateLimit: () => ({ success: true }),
  checkIpRateLimit: () => ({ success: true }),
}));
vi.mock("../../../../lib/resend", () => ({
  sendNewsletterConfirmationEmail: sendConfirmationMock,
}));

const { POST } = await import("./route");

const MENSAGEM_NEUTRA =
  "Se este e-mail ainda não estava inscrito, enviamos um pedido de confirmação.";

const requisicao = () =>
  new Request("http://localhost/api/newsletter/subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "pessoa@exemplo.com",
      portalSlug: "cidade_teste",
      b_empresa_url: "",
    }),
  });

const inscrito = (status: "pendente" | "confirmado") => ({
  email: "pessoa@exemplo.com",
  portalSlug: "cidade_teste",
  status,
  tokenConfirmacao: "token-confirmacao",
  tokenCancelamento: "token-cancelamento",
});

describe("POST /api/newsletter/subscribe", () => {
  beforeEach(() => {
    getPortalConfigMock.mockReset().mockResolvedValue(null);
    sendConfirmationMock.mockReset().mockResolvedValue({ success: true });
    subscribeNewsletterMock.mockReset();
  });

  it("e-mail novo ou pendente: envia a confirmação e responde com a mensagem neutra", async () => {
    subscribeNewsletterMock.mockResolvedValue(inscrito("pendente"));

    const resposta = await POST(requisicao());
    const corpo = await resposta.json();

    expect(resposta.status).toBe(200);
    expect(sendConfirmationMock).toHaveBeenCalledTimes(1);
    expect(corpo.message).toBe(MENSAGEM_NEUTRA);
  });

  it("e-mail já confirmado: não reenvia e responde igual, sem revelar a inscrição", async () => {
    subscribeNewsletterMock.mockResolvedValue(inscrito("confirmado"));

    const resposta = await POST(requisicao());
    const corpo = await resposta.json();

    expect(resposta.status).toBe(200);
    expect(sendConfirmationMock).not.toHaveBeenCalled();
    expect(corpo).toEqual({ success: true, message: MENSAGEM_NEUTRA });
  });

  it("falha interna devolve mensagem fixa, nunca o texto do erro", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    subscribeNewsletterMock.mockRejectedValue(
      new Error("connection refused 10.0.0.5"),
    );

    const resposta = await POST(requisicao());
    const corpo = await resposta.json();

    expect(resposta.status).toBe(500);
    expect(JSON.stringify(corpo)).not.toContain("10.0.0.5");
  });
});
