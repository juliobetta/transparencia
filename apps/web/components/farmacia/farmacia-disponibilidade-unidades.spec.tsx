import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  FarmaciaDisponibilidadeUnidades,
  LIMITE_QUADRADINHOS_UNIDADES,
} from "./farmacia-disponibilidade-unidades";

function renderizar(unidadesComRegistro: number, totalUnidadesAtivas: number) {
  return render(
    <FarmaciaDisponibilidadeUnidades
      unidadesComRegistro={unidadesComRegistro}
      totalUnidadesAtivas={totalUnidadesAtivas}
    />,
  );
}

describe("FarmaciaDisponibilidadeUnidades", () => {
  it("usa um quadradinho por unidade quando são poucas", () => {
    const { container } = renderizar(2, 4);
    expect(container.querySelectorAll("span.rounded-sm")).toHaveLength(4);
    expect(screen.queryByTestId("disponibilidade-barra")).toBeNull();
    expect(screen.getByText("2 de 4 unidades")).toBeInTheDocument();
  });

  it.each([LIMITE_QUADRADINHOS_UNIDADES + 1, 69, 300])(
    "usa barra de largura fixa com %i unidades, sem fileira de quadradinhos",
    (total) => {
      const { container } = renderizar(1, total);
      const barra = screen.getByTestId("disponibilidade-barra");
      expect(barra).toHaveClass("w-20", "max-w-full");
      expect(container.querySelectorAll("span.w-2")).toHaveLength(0);
      expect(screen.getByText(`1 de ${total} unidades`)).toBeInTheDocument();
    },
  );

  it("preenche a barra na proporção das unidades com registro", () => {
    renderizar(50, 200);
    const preenchimento = screen.getByTestId("disponibilidade-barra")
      .firstElementChild as HTMLElement;
    expect(preenchimento.style.width).toBe("25%");
  });
});
