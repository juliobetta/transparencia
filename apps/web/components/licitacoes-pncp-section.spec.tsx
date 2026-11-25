import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import {
  makeCompra,
  makePncp,
  makeTce,
} from "@/app/[portalSlug]/licitacoes/fixtures-tce";
import { buildContratosTceViewModel } from "@/app/[portalSlug]/licitacoes/view-model-tce";
import { LicitacoesPncpSection } from "./licitacoes-pncp-section";

const comprasDe = (pncp: ReturnType<typeof makePncp> | null) =>
  buildContratosTceViewModel({
    portalSlug: "cidade",
    selectedYear: 2031,
    tce: makeTce(),
    pncp,
  }).comprasPncp;

const compra = makeCompra({
  valorHomologado: null,
  valorHomologadoSituacao: "nao_informado",
  economia: null,
});

describe("LicitacoesPncpSection", () => {
  afterEach(() => {
    window.history.replaceState(null, "", "/");
  });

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
    expect(screen.getAllByText(/\(PNCP\)/).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Pregão eletrônico").length).toBeGreaterThan(0);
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
      screen.getByText(
        "Não encontramos compras desta Prefeitura no Portal Nacional de Contratações Públicas (PNCP).",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Consultar no PNCP" }),
    ).toHaveAttribute("href", "https://pncp.gov.br/app/editais");
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("ano vazio com compras em outro ano: link para o último ano", () => {
    render(
      <LicitacoesPncpSection
        pncp={makePncp({ ultimoAnoComCompras: 2029 })}
        compras={[]}
        semCompras
        selectedYear={2031}
        portalSlug="cidade"
        ultimoAnoComCompras={2029}
      />,
    );
    expect(
      screen.getByRole("link", { name: /último ano com dado \(2029\)/ }),
    ).toHaveAttribute("href", "/cidade/licitacoes?ano=2029#compras-pncp");
    expect(screen.queryByText(/Não encontramos compras/)).toBeNull();
  });

  it("rodapé com nota de fonte única e legenda das datas; rótulo da data por linha", () => {
    const pncp = makePncp({
      compras: [
        compra,
        {
          ...compra,
          numeroControlePncp: "p2",
          numeroCompra: "12/2031",
          dataPrincipal: { tipo: "publicacao", data: "2031-03-01" },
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
    expect(screen.getAllByText(/este site não os confere/)).toHaveLength(1);
    expect(
      screen.getByText(/Abertura das propostas é quando/),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText("Abertura das propostas").length,
    ).toBeGreaterThan(0);
    expect(screen.getAllByText("Publicado em").length).toBeGreaterThan(0);
  });

  it("modal único: faixa, objeto, cartões e a frase dos itens com o link; sem 'Detalhes da Compra'", () => {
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
    fireEvent.click(
      screen
        .getAllByRole("button", { name: /10\/2031/ })
        .find(
          (botao) => botao.getAttribute("aria-haspopup") === "dialog",
        ) as HTMLElement,
    );
    expect(screen.getByText("Processo 10/2031")).toBeInTheDocument();
    expect(screen.getByText("Fundo Municipal de Saúde")).toBeInTheDocument();
    expect(screen.getAllByText("Municipio de Cidade").length).toBeGreaterThan(
      0,
    );
    expect(
      screen.getByText("Objeto Integral da Licitação"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/A lista de itens desta compra está no/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Não avaliada: esta compra não tem itens/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Detalhes da Compra/)).toBeNull();
    expect(screen.queryByText("Economia Obtida")).toBeNull();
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
