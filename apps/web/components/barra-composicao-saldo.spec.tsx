import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  BarraComposicaoSaldo,
  COR_SALDO_LIVRE,
  COR_SALDO_VINCULADO,
} from "./barra-composicao-saldo";

describe("BarraComposicaoSaldo", () => {
  it("põe os livres primeiro, os vinculados depois e um espaço entre os segmentos", () => {
    render(
      <BarraComposicaoSaldo percentualLivres={30} percentualVinculados={70} />,
    );
    const barra = screen.getByRole("progressbar");
    expect(barra).toHaveClass("gap-0.5");
    expect(barra).toHaveAttribute("aria-valuenow", "30");
    expect(barra).toHaveAttribute(
      "aria-label",
      "Composição do saldo: 30% livres, 70% vinculados",
    );
    const [livres, vinculados] = Array.from(barra.children) as HTMLElement[];
    expect(livres).toHaveClass(COR_SALDO_LIVRE);
    expect(livres.style.width).toBe("30%");
    expect(vinculados).toHaveClass(COR_SALDO_VINCULADO);
    expect(vinculados.style.width).toBe("70%");
  });
});
