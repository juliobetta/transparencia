import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("posthog-js", () => ({ default: { capture: vi.fn() } }));

const { AvisoDadosCidadeForm } = await import("./aviso-dados-cidade-form");

const preencherEEnviar = () => {
  fireEvent.change(screen.getByLabelText("Seu e-mail"), {
    target: { value: "pessoa@exemplo.com" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Avise-me quando chegar" }),
  );
};

describe("AvisoDadosCidadeForm", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sucesso mostra a mensagem neutra, sem repetir o e-mail", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue({ ok: true, status: 200, json: async () => ({}) }),
    );
    render(<AvisoDadosCidadeForm portalSlug="cidade_teste" />);
    preencherEEnviar();

    const status = await screen.findByRole("status");
    expect(status.textContent).toContain(
      "Se este e-mail ainda não estava inscrito, enviamos um pedido de confirmação.",
    );
    expect(status.textContent).not.toContain("pessoa@exemplo.com");
  });

  it("erro 500 mostra mensagem fixa, nunca o texto cru da rota", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        json: async () => ({ error: "relation newsletter_subscribers failed" }),
      }),
    );
    render(<AvisoDadosCidadeForm portalSlug="cidade_teste" />);
    preencherEEnviar();

    const alerta = await screen.findByRole("alert");
    expect(alerta.textContent).toBe(
      "Não deu certo agora. Tente de novo em instantes.",
    );
  });

  it("e-mail inválido não chama a rota", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    render(<AvisoDadosCidadeForm portalSlug="cidade_teste" />);
    fireEvent.change(screen.getByLabelText("Seu e-mail"), {
      target: { value: "invalido" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Avise-me quando chegar" }),
    );

    await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
