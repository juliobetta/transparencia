import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { anosMock, avisoRgfAusenteMock, rgfMock, redirectMock } = vi.hoisted(
  () => ({
    anosMock: vi.fn(),
    avisoRgfAusenteMock: vi.fn().mockResolvedValue(null),
    rgfMock: vi.fn(),
    redirectMock: vi.fn((url: string) => {
      throw new Error(`NEXT_REDIRECT:${url}`);
    }),
  }),
);

vi.mock("@transparencia/db", () => ({
  getAnosComRgfPessoal: anosMock,
  getRgfPessoalPorAno: rgfMock,
  getAvisoRgfAusente: avisoRgfAusenteMock,
  getAnosComCaixaSiconfi: vi.fn(),
  getCoberturaPorSecao: vi.fn(),
  getPortalConfig: vi.fn(),
  portalSemProvedorMunicipal: vi.fn(),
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
vi.mock("@/components/aviso-dados-cidade-form", () => ({
  AvisoDadosCidadeForm: () => null,
}));

const { PessoalSemProvedor } = await import("./pessoal-sem-provedor");

const anoCorrente = new Date().getFullYear();
const anterior = anoCorrente - 1;

const rgf = (ano: number) =>
  new Map([
    [
      ano,
      {
        ano,
        rgf: {
          periodicidade: "quadrimestral",
          periodo: 3,
          despesaPessoal12Meses: 50_000_000,
          receitaCorrenteLiquidaAjustada: 100_000_000,
          percentualDespesaPessoal: 50,
          statusLrf: "ok",
          dadoAConferir: false,
        },
        rgfAnoAnteriorMesmoPeriodo: null,
        limitesLrf: null,
      },
    ],
  ]);

describe("PessoalSemProvedor: ano da seção", () => {
  beforeEach(() => {
    anosMock.mockReset();
    rgfMock.mockReset();
    redirectMock.mockClear();
  });

  it("RGF só até o ano anterior: sem ?ano= vai para o ano mais recente com dado", async () => {
    anosMock.mockResolvedValue([anterior, anterior - 1]);

    await expect(
      PessoalSemProvedor({ portalSlug: "cidade", searchParams: {} }),
    ).rejects.toThrow(`NEXT_REDIRECT:/cidade/pessoal?ano=${anterior}`);
  });

  it("o redirect de ano preserva os demais parâmetros, como entidades", async () => {
    anosMock.mockResolvedValue([anterior]);

    await expect(
      PessoalSemProvedor({
        portalSlug: "cidade",
        searchParams: { entidades: "a,b" },
      }),
    ).rejects.toThrow(
      `NEXT_REDIRECT:/cidade/pessoal?entidades=a%2Cb&ano=${anterior}`,
    );
  });

  it("falha do banco na lista de anos propaga, sem virar seção indisponível", async () => {
    anosMock.mockRejectedValue(new Error("db fora do ar"));

    await expect(
      PessoalSemProvedor({ portalSlug: "cidade", searchParams: {} }),
    ).rejects.toThrow("db fora do ar");
  });

  it("RGF só no ano corrente: abre no ano corrente com o dado", async () => {
    anosMock.mockResolvedValue([anoCorrente]);
    rgfMock.mockResolvedValue(rgf(anoCorrente));

    render(
      await PessoalSemProvedor({ portalSlug: "cidade", searchParams: {} }),
    );

    expect(
      screen.getByText(new RegExp(`Exercício ${anoCorrente}`)),
    ).toBeInTheDocument();
    expect(screen.queryByText(/ainda não está disponível/)).toBeNull();
  });

  it("sem nenhum RGF: seção indisponível (portal não incluído)", async () => {
    anosMock.mockResolvedValue([]);

    render(
      await PessoalSemProvedor({ portalSlug: "cidade", searchParams: {} }),
    );

    expect(
      screen.getByText(
        "Esta seção ainda não está disponível para esta cidade.",
      ),
    ).toBeInTheDocument();
  });

  it("?ano= sem dado, mas com RGF em outros anos: mensagem própria com link para o último ano e para a cidade", async () => {
    anosMock.mockResolvedValue([anterior]);

    render(
      await PessoalSemProvedor({
        portalSlug: "cidade",
        searchParams: { ano: String(anoCorrente) },
      }),
    );

    expect(
      screen.getByText(
        `O relatório de gasto com pessoal de ${anoCorrente} ainda não está disponível no Tesouro.`,
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/portal da Prefeitura ainda não está incluído/),
    ).toBeNull();
    expect(
      screen
        .getByRole("link", { name: `Ver o último ano com dado (${anterior})` })
        .getAttribute("href"),
    ).toBe(`/cidade/pessoal?ano=${anterior}`);
    expect(
      screen
        .getByRole("link", { name: "Voltar à página da cidade" })
        .getAttribute("href"),
    ).toBe("/cidade");
    expect(rgfMock).not.toHaveBeenCalled();
  });

  it("?ano= explícito com dado é respeitado, sem redirecionar", async () => {
    anosMock.mockResolvedValue([anoCorrente, anterior]);
    rgfMock.mockResolvedValue(rgf(anterior));

    render(
      await PessoalSemProvedor({
        portalSlug: "cidade",
        searchParams: { ano: String(anterior) },
      }),
    );

    expect(
      screen.getByText(new RegExp(`Exercício ${anterior}`)),
    ).toBeInTheDocument();
    expect(redirectMock).not.toHaveBeenCalled();
  });
});

describe("PessoalSemProvedor: aviso de RGF ausente", () => {
  beforeEach(() => {
    anosMock.mockResolvedValue([anoCorrente]);
    rgfMock.mockResolvedValue(rgf(anoCorrente));
  });

  it("mostra o motivo quando o Siconfi não traz o RGF mais recente", async () => {
    avisoRgfAusenteMock.mockResolvedValue(
      "O Siconfi não traz o RGF depois do período encerrado em 30/04/2025.",
    );

    render(
      await PessoalSemProvedor({
        portalSlug: "alfa-zz",
        searchParams: {},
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

  it("não mostra aviso quando o RGF está em dia", async () => {
    avisoRgfAusenteMock.mockResolvedValue(null);

    render(
      await PessoalSemProvedor({
        portalSlug: "alfa-zz",
        searchParams: {},
      }),
    );

    expect(
      screen.queryByText("RGF mais recente ainda não publicado"),
    ).toBeNull();
  });
});
