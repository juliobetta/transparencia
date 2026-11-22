import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { LrfDividaEntrada } from "@/lib/situacao-cidade";
import { SecaoDividaLrf } from "./secao-divida-lrf";

const divida = (parcial: Partial<LrfDividaEntrada> = {}): LrfDividaEntrada => ({
  ano: 2031,
  periodo: 2,
  periodicidade: "quadrimestral",
  origemAnexo: "divida_consolidada",
  dividaConsolidada: 150_000_000,
  deducoesDividaConsolidada: 90_000_000,
  dividaConsolidadaLiquida: 60_000_000,
  percentualDividaLiquidaReceita: 60,
  limiteDividaReais: 120_000_000,
  limitePercentualReceita: 120,
  alertaPercentualDoLimite: 90,
  percentualDoLimite: 50,
  statusDivida: "abaixo_do_alerta",
  baseLegalLimite: {
    baseLegal: "Res. SF 40/2001 art. 3º II",
    urlBaseLegal: "https://exemplo.gov.br/resolucao-40",
  },
  ...parcial,
});

describe("SecaoDividaLrf", () => {
  it("abre com a pergunta do cidadão e mostra a régua do limite com a base legal", () => {
    render(<SecaoDividaLrf divida={divida()} />);
    expect(
      screen.getByRole("heading", {
        name: "A dívida da Prefeitura passou do limite?",
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole("meter")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Res\. SF 40\/2001 art\. 3º II/ }),
    ).toHaveAttribute("target", "_blank");
    expect(
      screen.getByText(/O percentual é calculado por nós/),
    ).toBeInTheDocument();
  });

  it("com Anexo 02 há Ver detalhes com a composição; no simplificado não há seção vazia", () => {
    const { unmount } = render(<SecaoDividaLrf divida={divida()} />);
    expect(screen.getByText("Ver detalhes")).toBeInTheDocument();
    expect(screen.getByText("Dívida consolidada líquida")).toBeInTheDocument();
    unmount();

    render(
      <SecaoDividaLrf
        divida={divida({
          origemAnexo: "simplificado",
          dividaConsolidada: null,
          deducoesDividaConsolidada: null,
        })}
      />,
    );
    expect(screen.queryByText("Ver detalhes")).not.toBeInTheDocument();
    expect(screen.getByText(/Relatório simplificado/)).toBeInTheDocument();
  });

  it("sem dívida publicada diz que não há dado e nunca que está dentro do limite", () => {
    render(<SecaoDividaLrf divida={null} />);
    expect(
      screen.getByText(/Ainda não temos a dívida deste período no Tesouro/),
    ).toBeInTheDocument();
    expect(screen.queryByRole("meter")).not.toBeInTheDocument();
    expect(
      screen.queryByText(/está dentro do limite/i),
    ).not.toBeInTheDocument();
  });

  it("dado a conferir mostra o aviso, sem barra e sem percentual sobre a receita", () => {
    render(
      <SecaoDividaLrf
        divida={divida({
          statusDivida: "dado_a_conferir",
          percentualDoLimite: null,
        })}
      />,
    );
    expect(screen.getByText(/parece inconsistente/)).toBeInTheDocument();
    expect(screen.queryByRole("meter")).not.toBeInTheDocument();
    expect(screen.queryByText(/Cálculo do portal/)).not.toBeInTheDocument();
  });

  it("dívida líquida negativa não mostra barra nem percentual do limite", () => {
    render(
      <SecaoDividaLrf
        divida={divida({
          statusDivida: "divida_liquida_negativa",
          dividaConsolidadaLiquida: -5_000_000,
          percentualDoLimite: null,
        })}
      />,
    );
    expect(
      screen.getByText(/tinha em caixa e a receber mais do que devia/),
    ).toBeInTheDocument();
    expect(screen.queryByRole("meter")).not.toBeInTheDocument();
  });
});
