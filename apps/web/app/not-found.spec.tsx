import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const getAllPortais = vi.fn();

vi.mock("@transparencia/db", () => ({ getAllPortais: () => getAllPortais() }));
vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));
vi.mock("@/components/pagina-nao-encontrada-cidades", () => ({
  PaginaNaoEncontradaCidades: ({ portais }: { portais: unknown[] }) => (
    <div data-testid="seletor">{portais.length} cidades</div>
  ),
}));

import NotFound, { metadata } from "./not-found";

describe("not-found raiz", () => {
  beforeEach(() => {
    getAllPortais.mockReset();
  });

  it("explica em linguagem comum e oferece o seletor de cidades", async () => {
    getAllPortais.mockResolvedValue([
      { portalSlug: "a-xx", displayName: "A" },
      { portalSlug: "b-xx", displayName: "B" },
    ]);
    render(await NotFound());

    expect(
      screen.getByRole("heading", { name: "Não encontramos esta página" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Qual é a sua cidade?" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("seletor")).toHaveTextContent("2 cidades");
    expect(
      screen.getByRole("link", { name: "Ir para o início" }),
    ).toHaveAttribute("href", "/?mudar=true");
  });

  it("sem cidades cadastradas, mostra só a explicação e o link de início", async () => {
    getAllPortais.mockResolvedValue([]);
    render(await NotFound());

    expect(screen.queryByTestId("seletor")).toBeNull();
    expect(
      screen.getByRole("link", { name: "Ir para o início" }),
    ).toBeInTheDocument();
  });

  it("não é indexada", () => {
    expect(metadata.robots).toMatchObject({ index: false });
  });
});
