import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const { redirectMock } = vi.hoisted(() => ({
  redirectMock: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
}));
vi.mock("next/navigation", () => ({ redirect: redirectMock }));
vi.mock("next/link", () => ({
  default: ({
    href,
    children,
  }: {
    href: string;
    children: React.ReactNode;
  }) => <a href={href}>{children}</a>,
}));
vi.mock("@transparencia/db", () => ({
  getCoberturaPorSecao: vi.fn(),
  getPortalConfig: vi.fn(),
  portalSemProvedorMunicipal: vi.fn(),
}));
vi.mock("./aviso-dados-cidade-form", () => ({
  AvisoDadosCidadeForm: () => null,
}));

const { respostaDoAnoSemProvedor } = await import(
  "./ano-da-secao-sem-provedor"
);

const anoCorrente = new Date().getFullYear();
const base = {
  portalSlug: "cidade",
  caminho: "saude",
  titulo: "Saúde",
  mensagem: (ano: number) => `sem dado em ${ano}`,
};

describe("respostaDoAnoSemProvedor", () => {
  it("dado só até o ano anterior: sem ?ano= redireciona para o ano mais recente com dado", () => {
    expect(() =>
      respostaDoAnoSemProvedor({ ...base, anos: [anoCorrente - 1] }),
    ).toThrow(`NEXT_REDIRECT:/cidade/saude?ano=${anoCorrente - 1}`);
  });

  it("dado no ano corrente ou ano explícito com dado: a página segue", () => {
    expect(
      respostaDoAnoSemProvedor({ ...base, anos: [anoCorrente] }),
    ).toBeNull();
    expect(
      respostaDoAnoSemProvedor({
        ...base,
        anos: [anoCorrente, anoCorrente - 1],
        anoPedido: String(anoCorrente - 1),
      }),
    ).toBeNull();
  });

  it("sem dado em nenhum ano: a página segue (ela já trata a ausência)", () => {
    expect(respostaDoAnoSemProvedor({ ...base, anos: [] })).toBeNull();
  });

  it("?ano= sem dado em cidade com dado de outros anos: mensagem do ano e link para o último", () => {
    render(
      respostaDoAnoSemProvedor({
        ...base,
        anos: [anoCorrente - 1],
        anoPedido: String(anoCorrente),
      }),
    );
    expect(screen.getByText(`sem dado em ${anoCorrente}`)).toBeInTheDocument();
    expect(
      screen
        .getByRole("link", {
          name: `Ver o último ano com dado (${anoCorrente - 1})`,
        })
        .getAttribute("href"),
    ).toBe(`/cidade/saude?ano=${anoCorrente - 1}`);
  });
});
