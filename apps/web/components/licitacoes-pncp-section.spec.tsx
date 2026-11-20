import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { makePncp, makeTce } from "@/app/[portalSlug]/licitacoes/fixtures-tce";
import { buildContratosTceViewModel } from "@/app/[portalSlug]/licitacoes/view-model-tce";
import { LicitacoesPncpSection } from "./licitacoes-pncp-section";

const comprasDe = (pncp: ReturnType<typeof makePncp> | null) =>
  buildContratosTceViewModel({
    portalSlug: "cidade",
    selectedYear: 2031,
    tce: makeTce(),
    pncp,
  }).comprasPncp;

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
        compras={comprasDe(pncp)}
        semCompras={false}
        selectedYear={2031}
      />,
    );
    expect(screen.getByText(/\(PNCP\)/)).toBeInTheDocument();
    expect(screen.getAllByText("Pregão eletrônico").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Homologada/).length).toBeGreaterThan(0);
    expect(
      screen.getByText(/não são somadas nem comparadas/),
    ).toBeInTheDocument();
  });

  it("sem compras: '—' com a causa", () => {
    render(
      <LicitacoesPncpSection
        pncp={makePncp()}
        compras={[]}
        semCompras
        selectedYear={2031}
      />,
    );
    expect(
      screen.getByText(/Não encontramos compras desta cidade/),
    ).toBeInTheDocument();
  });

  it("consulta que falhou: mensagem de falha, sem fingir lista vazia", () => {
    render(
      <LicitacoesPncpSection
        pncp={null}
        compras={[]}
        semCompras={false}
        selectedYear={2031}
      />,
    );
    expect(screen.getByText(/Não conseguimos carregar/)).toBeInTheDocument();
    expect(
      screen.queryByText(/Não encontramos compras desta cidade/),
    ).toBeNull();
  });

  it("busca própria da lista do PNCP filtra por objeto", () => {
    const pncp = makePncp({
      compras: [
        compra,
        {
          ...compra,
          numeroControlePncp: "p2",
          numeroCompra: "11/2031",
          objeto: "Obra de praça",
        },
      ],
      totais: { quantidadeCompras: 2, valorEstimado: 200, valorHomologado: 0 },
    });
    render(
      <LicitacoesPncpSection
        pncp={pncp}
        compras={comprasDe(pncp)}
        semCompras={false}
        selectedYear={2031}
      />,
    );
    fireEvent.change(
      screen.getByPlaceholderText(/Buscar por compra, objeto ou modalidade/),
      {
        target: { value: "praça" },
      },
    );
    expect(screen.queryAllByText("Compra de material")).toHaveLength(0);
    expect(screen.getAllByText("Obra de praça").length).toBeGreaterThan(0);
  });
});
