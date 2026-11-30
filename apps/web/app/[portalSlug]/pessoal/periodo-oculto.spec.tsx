import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@transparencia/db", () => ({
  getAvisoRgfAusente: vi.fn().mockResolvedValue(null),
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
            ocultoPorAnoAnterior: true,
            motivoOcultacao: "valores_inconsistentes_entre_si",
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

describe("/pessoal de cidade sem provedor com período de ano anterior oculto", () => {
  it("troca o número pelo motivo e não mostra gasto, receita nem percentual", async () => {
    const { container } = render(
      await PessoalSemProvedor({
        portalSlug: "cidade",
        searchParams: { ano: "2030" },
      }),
    );

    expect(screen.getByText("Período não mostrado")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Não mostramos este período: os valores enviados ao Tesouro Nacional são inconsistentes entre si. Os outros períodos continuam disponíveis.",
      ),
    ).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/102,44/);
    expect(container.textContent).not.toMatch(/34,0 mi|33,0 mi/);
    expect(container.textContent).not.toMatch(/Gasto com pessoal em 12 meses/);
    expect(container.textContent).not.toMatch(/número oficial do RGF/);
    expect(screen.queryByText("Dado a conferir")).toBeNull();
    expect(screen.queryByRole("meter")).toBeNull();
  });
});
