import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  emendaComRecebido,
  emendaMultipla,
} from "@/app/[portalSlug]/emendas/fixtures";
import type { EmendaFederalLinha } from "@/app/[portalSlug]/emendas/view-model";
import { EmendasFederaisTable } from "./emendas-federais-table";

const linha = (
  parcial: Partial<EmendaFederalLinha>,
  base = emendaComRecebido,
): EmendaFederalLinha => ({
  ...base,
  tipoRotulo: "Individual, transferência especial",
  fornecedores: [],
  ...parcial,
});

const props = {
  rotuloRecebido: "Recebido pela Prefeitura e pelos fundos municipais",
  rotuloPago: "Pago segundo a União",
  rotuloNaoInformado: "Não informado por município",
};

describe("EmendasFederaisTable total", () => {
  it("soma o recebido de todas as emendas, mesmo as que a paginação esconde, sem somar o pago", () => {
    const emendas = Array.from({ length: 12 }, (_, i) =>
      linha({
        codigoEmenda: `20310000${String(i).padStart(4, "0")}`,
        recebidoFavorecido: 100,
        pagoEmenda: 999,
      }),
    );
    render(<EmendasFederaisTable emendas={emendas} {...props} />);
    const rodape = screen.getAllByRole("row").at(-1) as HTMLElement;
    expect(within(rodape).getByText("Total de 12 emendas")).toBeInTheDocument();
    expect(rodape.textContent).toMatch(/1\.200,00/);
    expect(rodape.textContent).not.toMatch(/11\.988|999/);
  });

  it("recebido nulo soma 0 e o rótulo diz a quantidade", () => {
    const emendas = [
      linha({ recebidoFavorecido: 50 }),
      linha(
        { codigoEmenda: "203100000099", recebidoFavorecido: null },
        emendaMultipla,
      ),
    ];
    render(<EmendasFederaisTable emendas={emendas} {...props} />);
    const rodape = screen.getAllByRole("row").at(-1) as HTMLElement;
    expect(within(rodape).getByText("Total de 2 emendas")).toBeInTheDocument();
    expect(rodape.textContent).toMatch(/50,00/);
  });
});
