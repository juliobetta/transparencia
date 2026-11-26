import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const { getQualidadePorCidadeMock } = vi.hoisted(() => ({
  getQualidadePorCidadeMock: vi.fn(),
}));

vi.mock("@transparencia/db", () => ({
  getQualidadePorCidade: getQualidadePorCidadeMock,
}));

const { default: QualidadePorCidadePage, metadata } = await import("./page");

describe("QualidadePorCidadePage (painel interno)", () => {
  it("não é indexada pelos buscadores", () => {
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });

  it("lista, por cidade, os períodos marcados e as fontes sem coleta", async () => {
    getQualidadePorCidadeMock.mockResolvedValue([
      {
        portalSlug: "cidade-a",
        nomeCidade: "Cidade A",
        periodosPessoalTotal: 14,
        periodosPessoalAConferir: 7,
        seriesPessoalCurtas: 1,
        periodosDividaTotal: 14,
        periodosDividaAConferir: 13,
        fontesTotal: 17,
        fontesAusentes: ["pncp"],
      },
    ]);

    render(await QualidadePorCidadePage());

    expect(
      screen.getByRole("heading", { name: "Qualidade dos dados por cidade" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Cidade A")).toBeInTheDocument();
    expect(screen.getByText("7 de 14")).toBeInTheDocument();
    expect(screen.getByText("13 de 14")).toBeInTheDocument();
    expect(screen.getByText("1 de 17: pncp")).toBeInTheDocument();
  });

  it("sem cidades mostra estado neutro", async () => {
    getQualidadePorCidadeMock.mockResolvedValue([]);

    render(await QualidadePorCidadePage());

    expect(screen.getByText("Nenhuma cidade cadastrada.")).toBeInTheDocument();
  });
});
