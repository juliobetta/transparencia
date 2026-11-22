import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getPortalConfigMock, portalSemProvedorMunicipalMock } = vi.hoisted(
  () => ({
    getPortalConfigMock: vi.fn(),
    portalSemProvedorMunicipalMock: vi.fn(),
  }),
);

vi.mock("@transparencia/db", () => ({
  getPortalConfig: getPortalConfigMock,
  portalSemProvedorMunicipal: portalSemProvedorMunicipalMock,
}));

const { AvisoDadosCidade, SecaoIndisponivel, secaoIndisponivelSemProvedor } =
  await import("./secao-indisponivel");

describe("SecaoIndisponivel", () => {
  it("mostra o título, o texto neutro e o link para a home da cidade", () => {
    render(<SecaoIndisponivel portalSlug="cidade-rj" titulo="Receitas" />);

    expect(
      screen.getByRole("heading", { level: 1, name: "Receitas" }),
    ).toBeTruthy();
    expect(
      screen.getByText(
        "Esta seção ainda não está disponível para esta cidade.",
      ),
    ).toBeTruthy();
    expect(
      screen.getByText(
        "O portal da Prefeitura ainda não está incluído neste site.",
      ),
    ).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: "Voltar à página da cidade" })
        .getAttribute("href"),
    ).toBe("/cidade-rj");
  });
});

describe("AvisoDadosCidade", () => {
  it("diz que estamos trabalhando, oferece o aviso e liga às páginas com dado", () => {
    render(
      <AvisoDadosCidade
        portalSlug="cidade-rj"
        titulo="Receitas"
        oQueMostra="o dinheiro que entra nos cofres da Prefeitura"
      />,
    );

    expect(
      screen.getByText(/Estamos trabalhando para trazer o dinheiro que entra/),
    ).toBeTruthy();
    expect(
      screen.getByRole("heading", { name: "Quer ser avisado quando chegar?" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Avise-me quando chegar" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Saúde" }).getAttribute("href"),
    ).toBe("/cidade-rj/saude");
  });
});

describe("secaoIndisponivelSemProvedor", () => {
  beforeEach(() => {
    getPortalConfigMock.mockReset();
    portalSemProvedorMunicipalMock.mockReset();
  });

  it("cadastro sem provedor municipal: devolve a página", async () => {
    getPortalConfigMock.mockResolvedValue({ baseHost: "" });
    portalSemProvedorMunicipalMock.mockReturnValue(true);

    expect(
      await secaoIndisponivelSemProvedor("cidade-rj", "Pessoal", "o gasto"),
    ).not.toBe(null);
  });

  it("cadastro com provedor: segue para o loader", async () => {
    getPortalConfigMock.mockResolvedValue({ baseHost: "portal.gov.br" });
    portalSemProvedorMunicipalMock.mockReturnValue(false);

    expect(
      await secaoIndisponivelSemProvedor("cidade-rj", "Pessoal", "o gasto"),
    ).toBe(null);
  });

  it("slug inexistente: segue para o loader, que dá 404", async () => {
    getPortalConfigMock.mockResolvedValue(null);

    expect(
      await secaoIndisponivelSemProvedor("wp-admin", "Pessoal", "o gasto"),
    ).toBe(null);
    expect(portalSemProvedorMunicipalMock).not.toHaveBeenCalled();
  });
});
