import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AvisoRgfAusente } from "./aviso-rgf-ausente";

describe("AvisoRgfAusente", () => {
  it("mostra o título e o texto recebido", () => {
    render(<AvisoRgfAusente texto="Sem RGF depois de 30/04/2025." />);

    expect(
      screen.getByText("RGF mais recente ainda não publicado"),
    ).toBeTruthy();
    expect(screen.getByText("Sem RGF depois de 30/04/2025.")).toBeTruthy();
  });

  it("não renderiza nada sem texto", () => {
    const { container } = render(<AvisoRgfAusente texto={null} />);

    expect(container.innerHTML).toBe("");
  });
});
