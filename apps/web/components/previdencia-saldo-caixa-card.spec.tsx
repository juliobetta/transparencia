import { render, screen } from "@testing-library/react";
import type { SiconfiPosicaoFinanceiraDTO } from "@transparencia/db";
import { describe, expect, it } from "vitest";
import { PrevidenciaSaldoCaixaCard } from "./previdencia-saldo-caixa-card";

const samplePosicao: SiconfiPosicaoFinanceiraDTO = {
  portalSlug: "porciuncula-rj",
  ano: 2024,
  mesMaisRecente: 12,
  dataHomologacao: "2024-12-31",
  totalCaixaGeral: 15000000,
  totalRecursosLivres: 5000000,
  totalRecursosVinculados: 10000000,
  totalCaixaPrevidencia: 8500000,
  totalRecursosPrevidencia: 8500000,
  hasSaldoDescoberto: false,
  hasRecursosLivresNegativos: false,
  entidades: [],
  previdencia: [
    {
      poderOrgao: "10132",
      entidadeNome: "CAPREM",
      cnpj: "33.444.555/0001-66",
      empresaId: "4",
      grupoDestinacao: "previdencia",
      saldoCaixaBancos: 8500000,
      saldoRecursosLivres: 0,
      saldoRecursosVinculados: 8500000,
      saldoCaixaAnoAnterior: 7500000,
      variacaoAnualPercentual: 13.3,
      saldoDescobertoFlag: false,
      recursosLivresNegativosFlag: false,
      mesReferencia: 12,
      dataReferencia: "2024-12-31",
    },
  ],
};

describe("PrevidenciaSaldoCaixaCard", () => {
  it("renderiza cabeçalho, selo de segregação constitucional com link para CF art. 167, XI e valores do RPPS", () => {
    render(
      <PrevidenciaSaldoCaixaCard
        posicaoFinanceira={samplePosicao}
        ano={2024}
        portalSlug="porciuncula-rj"
      />,
    );

    expect(
      screen.getByRole("heading", {
        name: /quanto o fundo de aposentadoria (tem|tinha) em caixa e aplicado em/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/segregado do caixa geral do município/i),
    ).toBeInTheDocument();

    const legalLink = screen.getByRole("link", { name: /CF art\. 167, XI/i });
    expect(legalLink).toBeInTheDocument();
    expect(legalLink).toHaveAttribute(
      "href",
      "https://www.planalto.gov.br/ccivil_03/constituicao/constituicao.htm#art167",
    );
    expect(legalLink).toHaveAttribute("target", "_blank");
    expect(legalLink).toHaveAttribute("rel", "noopener noreferrer");

    expect(screen.getByText("Total em Caixa e Aplicações")).toBeInTheDocument();
    expect(
      screen.getByText(/Recursos Vinculados \(RPPS\)/i),
    ).toBeInTheDocument();
    expect(screen.getByText("R$ 8,5 mi")).toBeInTheDocument();
    expect(screen.getByText("+13.3% vs. 2023")).toBeInTheDocument();
    expect(screen.getByText("SICONFI")).toBeInTheDocument();
    expect(screen.getByText(/posição:\s*dezembro\/2024/i)).toBeInTheDocument();
  });

  it("a legenda segue a ordem e a cor dos segmentos da barra: livres primeiro", () => {
    render(
      <PrevidenciaSaldoCaixaCard
        posicaoFinanceira={samplePosicao}
        ano={2024}
      />,
    );
    const barra = screen.getByRole("progressbar");
    expect(barra).toHaveClass("gap-0.5");
    const [segmentoLivre, segmentoVinculado] = Array.from(barra.children);
    const rotuloLivres = screen.getByText(/Recursos Ordinários \/ Livres/);
    const rotuloVinculados = screen.getByText(/Recursos Vinculados \(RPPS\)/);
    // Na legenda, o rótulo dos livres vem antes do dos vinculados, como na barra.
    expect(
      rotuloLivres.compareDocumentPosition(rotuloVinculados) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    // E cada um leva a cor do seu segmento.
    expect(rotuloLivres.previousElementSibling?.className).toContain(
      segmentoLivre.className
        .split(" ")
        .find((c) => c.startsWith("bg-") && c !== "bg-track"),
    );
    expect(rotuloVinculados.previousElementSibling?.className).toContain(
      segmentoVinculado.className.split(" ").find((c) => c.startsWith("bg-")),
    );
  });

  it("renderiza variação percentual anual negativa corretamente", () => {
    const posicaoQueda: SiconfiPosicaoFinanceiraDTO = {
      ...samplePosicao,
      previdencia: [
        {
          ...samplePosicao.previdencia[0],
          variacaoAnualPercentual: -8.5,
        },
      ],
    };

    render(
      <PrevidenciaSaldoCaixaCard posicaoFinanceira={posicaoQueda} ano={2024} />,
    );
    expect(screen.getAllByText("-8.5% vs. 2023").length).toBeGreaterThanOrEqual(
      1,
    );
  });

  it("renderiza alerta de saldo a descoberto quando saldoDescobertoFlag for verdadeiro", () => {
    const posicaoComDescoberto: SiconfiPosicaoFinanceiraDTO = {
      ...samplePosicao,
      previdencia: [
        {
          ...samplePosicao.previdencia[0],
          saldoDescobertoFlag: true,
          recursosLivresNegativosFlag: false,
        },
      ],
    };

    render(
      <PrevidenciaSaldoCaixaCard
        posicaoFinanceira={posicaoComDescoberto}
        ano={2024}
      />,
    );

    expect(
      screen.getByText(/Aviso de Insuficiência Financeira no RPPS/i),
    ).toBeInTheDocument();
  });

  it("renderiza fallback pedagógico quando posicaoFinanceira for nula ou não tiver previdência", () => {
    render(<PrevidenciaSaldoCaixaCard posicaoFinanceira={null} ano={2024} />);

    expect(
      screen.getByText(
        /aguardando homologação da remessa msc pelo tesouro nacional para o fundo previdenciário em 2024/i,
      ),
    ).toBeInTheDocument();
  });
});
