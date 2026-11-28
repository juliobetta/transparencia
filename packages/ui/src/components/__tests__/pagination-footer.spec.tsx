import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PaginationFooter } from "../pagination-footer";

describe("PaginationFooter", () => {
  it("mostra a faixa da primeira página", () => {
    render(
      <PaginationFooter
        page={1}
        pageSize={25}
        totalItems={60}
        onPageChange={() => {}}
      />,
    );
    expect(
      screen.getByText(
        (_, el) =>
          el?.tagName === "P" && el.textContent === "Mostrando 1–25 de 60",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Página anterior" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Próxima página" }),
    ).toBeEnabled();
  });

  it("corta a última página no total", () => {
    render(
      <PaginationFooter
        page={3}
        pageSize={25}
        totalItems={60}
        onPageChange={() => {}}
      />,
    );
    expect(
      screen.getByText(
        (_, el) =>
          el?.tagName === "P" && el.textContent === "Mostrando 51–60 de 60",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Próxima página" }),
    ).toBeDisabled();
  });

  it("chama onPageChange com a página vizinha", () => {
    const onPageChange = vi.fn();
    render(
      <PaginationFooter
        page={2}
        pageSize={25}
        totalItems={60}
        onPageChange={onPageChange}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Próxima página" }));
    fireEvent.click(screen.getByRole("button", { name: "Página anterior" }));
    expect(onPageChange).toHaveBeenNthCalledWith(1, 3);
    expect(onPageChange).toHaveBeenNthCalledWith(2, 1);
  });

  it("com uma página só, mostra a faixa sem botões", () => {
    render(
      <PaginationFooter
        page={1}
        pageSize={25}
        totalItems={7}
        onPageChange={() => {}}
      />,
    );
    expect(
      screen.getByText(
        (_, el) =>
          el?.tagName === "P" && el.textContent === "Mostrando 1–7 de 7",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("desativa os botões enquanto troca de página", () => {
    render(
      <PaginationFooter
        page={2}
        pageSize={25}
        totalItems={60}
        isPending
        onPageChange={() => {}}
      />,
    );
    expect(
      screen.getByRole("button", { name: "Próxima página" }),
    ).toBeDisabled();
  });

  it("não renderiza nada sem itens", () => {
    const { container } = render(
      <PaginationFooter
        page={1}
        pageSize={25}
        totalItems={0}
        onPageChange={() => {}}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
