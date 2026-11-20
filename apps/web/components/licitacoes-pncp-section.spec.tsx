import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { makePncp } from "@/app/[portalSlug]/licitacoes/fixtures-tce";
import { LicitacoesPncpSection } from "./licitacoes-pncp-section";

const compra = {
  numeroControlePncp: "p1",
  ano: 2031,
  numeroCompra: "10/2031",
  processo: null,
  objeto: "Compra de material",
  linkSistemaOrigem: null,
  modalidade: "pregao_eletronico",
  situacaoCompra: "homologado",
  dataPublicacao: "2031-02-01",
  dataAberturaProposta: null,
  valorEstimado: 100,
  valorHomologado: null,
  registroDePrecos: false,
};

describe("LicitacoesPncpSection", () => {
  it("lista as compras com a fonte nomeada, rótulos traduzidos e '—' para valor ausente", () => {
    const pncp = makePncp({
      compras: [compra],
      totais: { quantidadeCompras: 1, valorEstimado: 100, valorHomologado: 0 },
    });
    render(
      <LicitacoesPncpSection
        pncp={pncp}
        semCompras={false}
        selectedYear={2031}
      />,
    );
    expect(screen.getByText(/\(PNCP\)/)).toBeInTheDocument();
    expect(screen.getByText("Pregão eletrônico")).toBeInTheDocument();
    expect(screen.getByText("Homologada")).toBeInTheDocument();
    expect(
      screen.getByText(/não são somadas nem comparadas/),
    ).toBeInTheDocument();
  });

  it("sem compras: '—' com a causa", () => {
    render(
      <LicitacoesPncpSection
        pncp={makePncp()}
        semCompras
        selectedYear={2031}
      />,
    );
    expect(screen.getByText(/Nenhuma compra publicada/)).toBeInTheDocument();
  });

  it("consulta que falhou: mensagem de falha, sem fingir lista vazia", () => {
    render(
      <LicitacoesPncpSection
        pncp={null}
        semCompras={false}
        selectedYear={2031}
      />,
    );
    expect(screen.getByText(/Não conseguimos carregar/)).toBeInTheDocument();
    expect(screen.queryByText(/Nenhuma compra publicada/)).toBeNull();
  });
});
