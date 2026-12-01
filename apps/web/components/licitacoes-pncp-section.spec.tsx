import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { withNuqsTestingAdapter } from "nuqs/adapters/testing";
import { describe, expect, it, vi } from "vitest";
import {
  makeCompra,
  makePncp,
  makeTce,
} from "@/app/[portalSlug]/licitacoes/fixtures-tce";
import { buildContratosTceViewModel } from "@/app/[portalSlug]/licitacoes/view-model-tce";
import { LicitacoesPncpSection } from "./licitacoes-pncp-section";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const compra = makeCompra({
  valorHomologado: null,
  valorHomologadoSituacao: "nao_informado",
  economia: null,
});

interface Opcoes {
  pncp: ReturnType<typeof makePncp> | null;
  semCompras?: boolean;
  searchParams?: Record<string, string>;
  ultimoAnoComCompras?: number | null;
  primeiroAno?: number | null;
  destaque?: ReturnType<typeof makeCompra> | null;
  onUrlUpdate?: (event: { queryString: string }) => void;
  compraNaoEncontrada?: boolean;
}

const desenhar = ({
  pncp,
  semCompras = false,
  searchParams = {},
  ultimoAnoComCompras = null,
  primeiroAno = 2028,
  destaque = null,
  onUrlUpdate,
  compraNaoEncontrada = false,
}: Opcoes) => {
  const viewModel = buildContratosTceViewModel({
    portalSlug: "cidade",
    selectedYear: 2031,
    tce: makeTce(),
    pncp,
    primeiroAnoPncp: primeiroAno,
    compraEmDestaque: destaque,
    compraNaoEncontrada,
  });
  return render(
    <LicitacoesPncpSection
      pncp={pncp}
      compras={viewModel.comprasPncp}
      semCompras={semCompras}
      selectedYear={2031}
      portalSlug="cidade"
      ultimoAnoComCompras={ultimoAnoComCompras}
      primeiroAno={viewModel.primeiroAnoPncp}
      compraEmDestaque={viewModel.compraEmDestaque}
      compraNaoEncontrada={viewModel.compraNaoEncontrada}
    />,
    {
      wrapper: withNuqsTestingAdapter({ searchParams, onUrlUpdate }),
    },
  );
};

const pncpComUma = (quantidade = 1) =>
  makePncp({
    compras: [compra],
    totais: {
      quantidadeCompras: quantidade,
      valorEstimado: 100,
      valorHomologado: 0,
    },
  });

describe("LicitacoesPncpSection", () => {
  it("lista as compras na DenseTable, sem somar os valores de modalidades diferentes", () => {
    desenhar({ pncp: pncpComUma() });
    expect(screen.getAllByText(/\(PNCP\)/).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Pregão eletrônico").length).toBeGreaterThan(0);
    expect(
      screen.getByText(/não são somadas nem comparadas/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/valor estimado somado/)).toBeNull();
    expect(screen.getByText(/licitações/)).toBeInTheDocument();
  });

  it("não mostra mais o aviso de lista parcial", () => {
    desenhar({ pncp: pncpComUma() });
    expect(screen.queryByTestId("aviso-lista-compras")).toBeNull();
  });

  it("aviso de cobertura diz o primeiro ano da série", () => {
    desenhar({ pncp: pncpComUma(), primeiroAno: 2028 });
    expect(screen.getByTestId("aviso-cobertura-pncp")).toHaveTextContent(
      "Esta lista começa em 2028",
    );
  });

  it("sem série (nenhum ano), não mostra o aviso de cobertura", () => {
    desenhar({ pncp: makePncp(), semCompras: true, primeiroAno: null });
    expect(screen.queryByTestId("aviso-cobertura-pncp")).toBeNull();
  });

  it("sem compras: mensagem com a causa e link para o PNCP", () => {
    desenhar({ pncp: makePncp(), semCompras: true, primeiroAno: null });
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
    desenhar({
      pncp: makePncp({ ultimoAnoComCompras: 2029 }),
      semCompras: true,
      ultimoAnoComCompras: 2029,
    });
    expect(
      screen.getByRole("link", { name: /último ano com dado \(2029\)/ }),
    ).toHaveAttribute("href", "/cidade/licitacoes?ano=2029#compras-pncp");
  });

  it("consulta que falhou: mensagem e 'Tentar novamente', sem fingir lista vazia", () => {
    desenhar({ pncp: null, primeiroAno: null });
    expect(
      screen.getByText("Não conseguimos carregar as compras agora."),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
    expect(refresh).toHaveBeenCalled();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("modal abre pelo deep link ?compra= mesmo fora da página atual", () => {
    desenhar({
      pncp: pncpComUma(),
      searchParams: { compra: "destaque-1" },
      destaque: makeCompra({
        numeroControlePncp: "destaque-1",
        objeto: "Objeto da compra do Radar",
      }),
    });
    const modal = screen.getByRole("dialog");
    expect(
      within(modal).getByText("Detalhes da Licitação"),
    ).toBeInTheDocument();
    expect(
      within(modal).getByText("Objeto da compra do Radar"),
    ).toBeInTheDocument();
    expect(
      within(modal).getByRole("link", { name: /Ver no PNCP/ }),
    ).toHaveAttribute("target", "_blank");
  });

  it("modal: linha legada mostra a nota da modalidade e não mostra selo de registro de preços", () => {
    desenhar({
      pncp: pncpComUma(),
      searchParams: { compra: "legada" },
      destaque: makeCompra({
        numeroControlePncp: "legada",
        modalidade: "nao_informada",
        registroDePrecos: null,
      }),
    });
    const modal = screen.getByRole("dialog");
    expect(
      within(modal).getByText(
        "A Prefeitura não informou a modalidade desta compra ao PNCP.",
      ),
    ).toBeInTheDocument();
    expect(within(modal).queryByText("Registro de preços")).toBeNull();
  });

  it("modal: preço acima do estimado diz isso sem falar em desconto", () => {
    desenhar({
      pncp: pncpComUma(),
      searchParams: { compra: "acima" },
      destaque: makeCompra({
        numeroControlePncp: "acima",
        valorHomologadoSituacao: "acima_do_estimado",
        economia: null,
      }),
    });
    expect(
      within(screen.getByRole("dialog")).getByText(
        /O preço homologado ficou acima do estimado/,
      ),
    ).toBeInTheDocument();
  });

  it("nenhum texto da lista usa 'inexequível'", () => {
    const { container } = desenhar({ pncp: pncpComUma() });
    expect(container.textContent).not.toMatch(/inexequ/i);
  });

  it.each([
    [true, /em registro de preços, o valor homologado não é o que foi gasto/],
    [null, /não informou se a compra é registro de preços/],
    [false, /não é homologada ou não tem itens registrados/],
  ])(
    "modal: desconto não avaliado com registro de preços %s",
    (registroDePrecos, texto) => {
      desenhar({
        pncp: pncpComUma(),
        searchParams: { compra: "rp" },
        destaque: makeCompra({
          numeroControlePncp: "rp",
          registroDePrecos,
          anomaliaDesconto: { situacao: "nao_avaliada" },
        }),
      });
      const frase = within(screen.getByRole("dialog")).getByText(
        /Desconto nos itens não avaliado/,
      );
      expect(frase).toHaveTextContent(texto);
      if (registroDePrecos === null) {
        expect(frase).not.toHaveTextContent(/em registro de preços/);
      }
    },
  );

  it("compra inexistente: avisa, não abre modal e limpa o parâmetro da URL", async () => {
    const onUrlUpdate = vi.fn();
    desenhar({
      pncp: pncpComUma(),
      searchParams: { compra: "nao-existe" },
      compraNaoEncontrada: true,
      onUrlUpdate,
    });
    expect(
      screen.getByText(
        "Compra não encontrada. O link pode estar desatualizado.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalled());
    expect(
      new URLSearchParams(onUrlUpdate.mock.calls.at(-1)?.[0].queryString).has(
        "compra",
      ),
    ).toBe(false);
  });

  it("depois do aviso, abrir uma compra válida mantém o modal aberto", async () => {
    desenhar({
      pncp: pncpComUma(),
      searchParams: { compra: "nao-existe" },
      compraNaoEncontrada: true,
    });
    await waitFor(() =>
      expect(screen.queryByText(/Compra não encontrada/)).not.toBeNull(),
    );
    fireEvent.click(
      screen
        .getAllByRole("button", { name: /10\/2031/ })
        .find(
          (botao) => botao.getAttribute("aria-haspopup") === "dialog",
        ) as HTMLElement,
    );
    await waitFor(() => expect(screen.getByRole("dialog")).toBeInTheDocument());
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.queryByText(/Compra não encontrada/)).toBeNull();
  });

  it("sem ?compra= ruim, não mostra o aviso de compra não encontrada", () => {
    desenhar({ pncp: pncpComUma() });
    expect(screen.queryByText(/Compra não encontrada/)).toBeNull();
  });

  it("mostra 10 compras por página", () => {
    const compras = Array.from({ length: 12 }, (_, indice) =>
      makeCompra({ numeroControlePncp: `c-${indice}` }),
    );
    desenhar({
      pncp: makePncp({
        compras,
        totais: {
          quantidadeCompras: 12,
          valorEstimado: 1200,
          valorHomologado: 0,
        },
      }),
    });
    expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(
      11,
    );
  });

  it("o accordion da linha mostra o objeto completo", () => {
    const objeto = "Objeto longo ".repeat(40).trim();
    const unica = makeCompra({ objeto });
    desenhar({
      pncp: makePncp({ compras: [unica] }),
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Expandir detalhes da linha" }),
    );
    expect(screen.getAllByText(objeto, { exact: true }).length).toBeGreaterThan(
      0,
    );
    expect(screen.getByText("Ver detalhes")).toBeInTheDocument();
  });

  it("a busca da tabela acha a compra pelo nome do fornecedor", () => {
    const comFornecedor = makeCompra({
      numeroControlePncp: "c-forn",
      numeroCompra: "1/2031",
      fornecedores: ["Auto Mecânica São José Ltda"],
    });
    const semFornecedor = makeCompra({
      numeroControlePncp: "c-sem",
      numeroCompra: "2/2031",
    });
    desenhar({
      pncp: makePncp({ compras: [comFornecedor, semFornecedor] }),
    });
    fireEvent.change(
      screen.getByPlaceholderText(/Buscar por objeto, processo/),
      { target: { value: "são josé" } },
    );
    expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(
      2,
    );
  });

  it("lista cortada: avisa quantas compras aparecem e quantas há no ano", () => {
    desenhar({
      pncp: makePncp({
        compras: [makeCompra()],
        comprasTruncadas: true,
        totais: {
          quantidadeCompras: 730,
          valorEstimado: 1,
          valorHomologado: 0,
        },
      }),
    });
    expect(
      screen.getByTestId("aviso-lista-compras-cortada").textContent,
    ).toMatch(
      /Esta lista mostra as 1 compras mais recentes de 2031\. No ano há 730 compras/,
    );
  });

  it("lista completa: sem aviso de corte", () => {
    desenhar({ pncp: pncpComUma() });
    expect(screen.queryByTestId("aviso-lista-compras-cortada")).toBeNull();
  });

  it("explica que a busca por fornecedor só alcança compras homologadas", () => {
    desenhar({ pncp: pncpComUma() });
    expect(
      screen.getByText(
        /busca por fornecedor só encontra compras já homologadas, isto é/,
      ),
    ).toBeInTheDocument();
  });

  it("linha legada mostra a modalidade 'Não informada' na tabela", () => {
    const legada = makeCompra({
      numeroControlePncp: "legada",
      modalidade: "nao_informada",
    });
    desenhar({ pncp: makePncp({ compras: [legada] }) });
    expect(
      within(screen.getByRole("table")).getByText("Não informada"),
    ).toBeInTheDocument();
  });

  it("modal: mostra o fornecedor da compra quando há itens com vencedor", () => {
    desenhar({
      pncp: pncpComUma(),
      searchParams: { compra: "com-fornecedor" },
      destaque: makeCompra({
        numeroControlePncp: "com-fornecedor",
        fornecedores: ["Gráfica Exemplo Ltda"],
      }),
    });
    const modal = screen.getByRole("dialog");
    expect(within(modal).getByText("Fornecedor")).toBeInTheDocument();
    expect(within(modal).getByText("Gráfica Exemplo Ltda")).toBeInTheDocument();
  });

  it("modal: sem fornecedor registrado, não mostra o campo", () => {
    desenhar({
      pncp: pncpComUma(),
      searchParams: { compra: "sem-fornecedor" },
      destaque: makeCompra({ numeroControlePncp: "sem-fornecedor" }),
    });
    expect(
      within(screen.getByRole("dialog")).queryByText(/^Fornecedor/),
    ).toBeNull();
  });

  describe("cobertura das compras", () => {
    const aviso = "Aqui aparecem as compras publicadas pelo ComprasGov.";

    it("cidade com a API do PNCP mostra o aviso da lacuna: demais órgãos só aparecem pelo ComprasGov", () => {
      desenhar({
        pncp: {
          ...pncpComUma(),
          avisoCoberturaCompras:
            "Dos demais órgãos municipais, aparecem só as publicadas pelo ComprasGov.",
        },
      });
      expect(
        screen.getByTestId("aviso-compras-pncp-e-comprasgov"),
      ).toHaveTextContent("só as publicadas pelo ComprasGov");
      expect(screen.queryByTestId("aviso-somente-comprasgov")).toBeNull();
    });

    it("cidade só com ComprasGov e com compras mostra o aviso acima da lista, sem o aviso de série do PNCP", () => {
      const pncp = {
        ...pncpComUma(),
        coberturaCompras: "somente_comprasgov" as const,
        avisoCoberturaCompras: aviso,
      };
      desenhar({ pncp, primeiroAno: 2028 });
      expect(screen.getByTestId("aviso-somente-comprasgov")).toHaveTextContent(
        aviso,
      );
      expect(screen.queryByTestId("aviso-cobertura-pncp")).toBeNull();
      expect(
        screen.queryByTestId("aviso-compras-pncp-e-comprasgov"),
      ).toBeNull();
    });

    it("cidade só com ComprasGov usa descrição e rodapé próprios, sem 'declarados pela Prefeitura', e não soma valores em reais", () => {
      const pncp = {
        ...makePncp({
          compras: [compra],
          totais: {
            quantidadeCompras: 1,
            valorEstimado: 123456,
            valorHomologado: 654321,
          },
        }),
        coberturaCompras: "somente_comprasgov" as const,
        avisoCoberturaCompras: aviso,
      };
      const { container } = desenhar({ pncp });
      expect(screen.getByTestId("rodape-fonte-compras")).toHaveTextContent(
        "publicados pelos órgãos municipais no ComprasGov",
      );
      expect(container).not.toHaveTextContent("declarados pela Prefeitura");
      expect(container).toHaveTextContent("órgãos municipais (Prefeitura");
      expect(container).toHaveTextContent(
        "as duas listas não são somadas nem comparadas",
      );
      expect(container).not.toHaveTextContent(/123\.456|654\.321/);
    });

    it("cidade só com ComprasGov e sem nenhuma compra diz que não encontrou, nunca que não há compras", () => {
      const pncp = {
        ...makePncp(),
        coberturaCompras: "somente_comprasgov" as const,
        avisoCoberturaCompras: aviso,
      };
      desenhar({ pncp, semCompras: true, primeiroAno: null });
      expect(screen.getByTestId("sem-compras-nenhum-ano")).toHaveTextContent(
        "Não encontramos compras da Prefeitura nem de órgãos municipais publicadas pelo ComprasGov",
      );
      expect(
        screen.getByTestId("aviso-somente-comprasgov"),
      ).toBeInTheDocument();
      expect(screen.queryByText(/nenhuma compra/i)).toBeNull();
    });
  });
});
