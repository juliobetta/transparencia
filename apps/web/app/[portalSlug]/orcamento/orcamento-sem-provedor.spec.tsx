import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { avisoRgfAusenteMock, anosMock } = vi.hoisted(() => ({
  avisoRgfAusenteMock: vi.fn(),
  anosMock: vi.fn(),
}));

vi.mock("@transparencia/db", () => ({
  getAnosComCaixaSiconfi: anosMock,
  getAvisoRgfAusente: avisoRgfAusenteMock,
  getRgfDividaPorAno: vi.fn().mockResolvedValue(new Map()),
  getSiconfiEvolucaoMensal: vi.fn().mockResolvedValue(null),
  getSiconfiPosicaoFinanceira: vi.fn().mockResolvedValue({ entidades: [{}] }),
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
vi.mock("@/components/saldo-caixa-entidades-section", () => ({
  SaldoCaixaEntidadesSection: () => null,
}));
vi.mock("@/components/secao-divida", () => ({ SecaoDivida: () => null }));
vi.mock("@/lib/divida-lrf", () => ({ lrfDividaEntrada: () => ({}) }));

const { OrcamentoSemProvedor } = await import("./orcamento-sem-provedor");

const anoCorrente = new Date().getFullYear();

describe("OrcamentoSemProvedor: aviso de RGF ausente", () => {
  beforeEach(() => {
    anosMock.mockResolvedValue([anoCorrente]);
    avisoRgfAusenteMock.mockReset();
  });

  it("mostra o motivo na seção de dívida e pede o aviso do ano selecionado", async () => {
    avisoRgfAusenteMock.mockResolvedValue(
      "O Siconfi não traz o RGF depois do período encerrado em 30/04/2025.",
    );

    render(
      await OrcamentoSemProvedor({
        portalSlug: "alfa-zz",
        searchParams: { ano: String(anoCorrente) },
      }),
    );

    expect(
      screen.getByText("RGF mais recente ainda não publicado"),
    ).toBeTruthy();
    expect(screen.getByText(/encerrado em 30\/04\/2025/)).toBeTruthy();
    expect(avisoRgfAusenteMock).toHaveBeenCalledWith(
      "alfa-zz",
      expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      anoCorrente,
    );
  });

  it("não mostra aviso quando o RGF está em dia ou o ano é anterior à vigência", async () => {
    avisoRgfAusenteMock.mockResolvedValue(null);

    render(
      await OrcamentoSemProvedor({
        portalSlug: "alfa-zz",
        searchParams: { ano: String(anoCorrente) },
      }),
    );

    expect(
      screen.queryByText("RGF mais recente ainda não publicado"),
    ).toBeNull();
  });
});
