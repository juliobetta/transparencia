import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@transparencia/db", () => ({
  getAnosComRgfPessoal: vi.fn().mockResolvedValue([2030]),
  getRgfPessoalPorAno: vi.fn().mockResolvedValue(
    new Map([
      [
        2030,
        {
          ano: 2030,
          rgf: {
            periodicidade: "quadrimestral",
            periodo: 2,
            despesaPessoal12Meses: 34_000_000,
            receitaCorrenteLiquidaAjustada: 33_000_000,
            percentualDespesaPessoal: 102.44,
            statusLrf: null,
            dadoAConferir: true,
          },
          rgfAnoAnteriorMesmoPeriodo: null,
          limitesLrf: { maximo: 54, prudencial: 51.3, alerta: 48.6 },
        },
      ],
    ]),
  ),
  getAnosComCaixaSiconfi: vi.fn(),
  getCoberturaPorSecao: vi.fn(),
  getPortalConfig: vi.fn(),
  portalSemProvedorMunicipal: vi.fn(),
}));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("next/link", () => ({
  default: ({
    href,
    children,
  }: {
    href: string;
    children: React.ReactNode;
  }) => <a href={href}>{children}</a>,
}));
vi.mock("@/components/aviso-dados-cidade-form", () => ({
  AvisoDadosCidadeForm: () => null,
}));

const { PessoalSemProvedor } = await import("./pessoal-sem-provedor");

describe("/pessoal de cidade sem provedor com período a conferir", () => {
  it("a manchete é 'Dado a conferir', sem percentual, sem barra e com a nota", async () => {
    const { container } = render(
      await PessoalSemProvedor({
        portalSlug: "cidade",
        searchParams: { ano: "2030" },
      }),
    );

    expect(screen.getByText("Dado a conferir")).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/102,44/);
    expect(container.textContent).not.toMatch(/Limite legal/);
    expect(screen.queryByRole("meter")).toBeNull();
    expect(
      screen.getByText(
        "Os valores que a Prefeitura informou ao Tesouro Nacional para este período, ou para os vizinhos, parecem inconsistentes. Por isso não mostramos o percentual do limite. O que aparece é o que foi informado; só a Prefeitura pode corrigir, reenviando o relatório. O gasto em reais pode estar correto.",
      ),
    ).toBeInTheDocument();
    expect(container.textContent).toMatch(/Gasto com pessoal em 12 meses/);
  });
});
