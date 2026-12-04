import { render, screen } from "@testing-library/react";
import type { LicitacaoEmAndamentoDTO } from "@transparencia/db";
import { describe, expect, it } from "vitest";
import { TotaisDosEmpenhosPanel } from "@/components/totais-dos-empenhos-panel";

const compra = (
  empenhado: number,
  liquidado: number,
  pago: number,
): LicitacaoEmAndamentoDTO =>
  ({
    valorEmpenhadoLiquido: empenhado,
    valorLiquidado: liquidado,
    valorPago: pago,
  }) as LicitacaoEmAndamentoDTO;

describe("TotaisDosEmpenhosPanel", () => {
  it("soma empenhado, entregue e conferido e pago em valor abreviado e exato", () => {
    render(
      <TotaisDosEmpenhosPanel
        licitacoes={[
          compra(4_000_000, 3_000_000, 2_000_000),
          compra(2_500_000, 1_500_000, 1_000_000),
        ]}
      />,
    );

    const painel = screen.getByLabelText(
      "Total empenhado, entregue e pago nestas compras",
    );
    expect(painel).toHaveTextContent("Compras2");
    expect(painel).toHaveTextContent("Empenhado (soma dos empenhos)");
    expect(painel).toHaveTextContent(/6,5/);
    expect(painel).toHaveTextContent(/R\$\s*6\.500\.000,00/);
  });

  it("valor exato alinhado à esquerda, na mesma coluna do rótulo", () => {
    render(
      <TotaisDosEmpenhosPanel
        licitacoes={[compra(4_000_000, 3_000_000, 2_000_000)]}
      />,
    );

    const exatos = screen.getAllByText(/R\$\s*[0-9.]+,00/);
    expect(exatos).toHaveLength(3);
    for (const exato of exatos) expect(exato).toHaveClass("text-left");
  });
});
