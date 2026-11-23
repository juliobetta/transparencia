import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { MedidorLimiteModel } from "@/lib/situacao-cidade";
import { MedidorLimite } from "./medidor-limite";

const medidor = (
  parcial: Partial<MedidorLimiteModel> = {},
): MedidorLimiteModel => ({
  pergunta: "A Prefeitura respeita o limite de gasto com pessoal?",
  texto: "48,50% da receita em gasto com pessoal; limite legal de 54,00%.",
  aplicadoTexto: "48,50%",
  limiteTexto: "54,00%",
  barraPercentual: 48.5,
  tracoLimitePercentual: 54,
  emAlerta: false,
  eyebrow: null,
  linhaStatus: null,
  exibirPar: true,
  rotuloAplicado: null,
  rotuloLimite: null,
  valoresSegmentos: [
    { texto: "R$ 78,7 mi", destaque: true },
    { texto: " em gasto com pessoal, para uma receita de " },
    { texto: "R$ 162,4 mi", destaque: true },
    { texto: ". Valores oficiais do RGF." },
  ],
  baseLegal: "Lei de Responsabilidade Fiscal, art. 20",
  urlBaseLegal: "https://exemplo.gov.br/lrf#art20",
  ...parcial,
});

describe("MedidorLimite", () => {
  it("destaca com strong só os dois valores em reais e mantém a frase inteira", () => {
    const { container } = render(<MedidorLimite medidor={medidor()} />);
    const destaques = Array.from(container.querySelectorAll("strong")).map(
      (elemento) => elemento.textContent,
    );
    expect(destaques).toEqual(["R$ 78,7 mi", "R$ 162,4 mi"]);
    expect(
      screen.getByText(/Valores oficiais do RGF/).closest("p"),
    ).toHaveTextContent(
      "R$ 78,7 mi em gasto com pessoal, para uma receita de R$ 162,4 mi. Valores oficiais do RGF.",
    );
  });

  it("sem valores em reais não desenha o parágrafo", () => {
    const { container } = render(
      <MedidorLimite medidor={medidor({ valoresSegmentos: null })} />,
    );
    expect(container.querySelector("strong")).toBeNull();
  });

  it("com linha de status e sem o par, abre com a pergunta e não repete aplicado / limite", () => {
    render(
      <MedidorLimite
        medidor={medidor({
          eyebrow: "O gasto com pessoal passou do limite?",
          linhaStatus:
            "Em andamento: 48,50% da receita nos 12 meses até o fim do 2º quadrimestre de 2031 (limite de 54,00%).",
          exibirPar: false,
        })}
      />,
    );
    expect(
      screen.getByText("O gasto com pessoal passou do limite?"),
    ).toHaveClass("eyebrow");
    expect(
      screen.getByText(/^Em andamento: 48,50% da receita/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/^Aplicado:/)).not.toBeInTheDocument();
    expect(screen.queryByText(/^Limite legal:/)).not.toBeInTheDocument();
    expect(screen.getByRole("meter")).toBeInTheDocument();
  });

  it("usa os rótulos próprios da régua quando existem e os padrões quando não", () => {
    const { unmount } = render(<MedidorLimite medidor={medidor()} />);
    expect(screen.getByText("Aplicado: 48,50%")).toBeInTheDocument();
    expect(screen.getByText("Limite legal: 54,00%")).toBeInTheDocument();
    unmount();
    render(
      <MedidorLimite
        medidor={medidor({ rotuloAplicado: "Dívida", rotuloLimite: "Limite" })}
      />,
    );
    expect(screen.getByText("Dívida: 48,50%")).toBeInTheDocument();
    expect(screen.getByText("Limite: 54,00%")).toBeInTheDocument();
  });
});
