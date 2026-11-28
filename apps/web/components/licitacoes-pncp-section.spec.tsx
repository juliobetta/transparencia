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
import { parseComprasPncpFiltros } from "@/lib/compras-pncp-filtros";
import { LoadingAnnouncement, LoadingRows } from "./compras-pncp-lista";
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
    filtrosPncp: parseComprasPncpFiltros(searchParams),
    primeiroAnoPncp: primeiroAno,
    opcoesFiltroPncp: {
      modalidades: ["dispensa", "nao_informada"],
      situacoes: ["homologado"],
    },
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
      filters={viewModel.filtrosPncp}
      options={viewModel.opcoesFiltroPncp}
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
  it("lista as compras com a fonte nomeada, rótulos traduzidos e o resumo dos totais", () => {
    desenhar({ pncp: pncpComUma(60) });
    expect(screen.getAllByText(/\(PNCP\)/).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Pregão eletrônico").length).toBeGreaterThan(0);
    expect(
      screen.getByText(/não são somadas nem comparadas/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/60 compras · valor estimado somado/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        (_, element) =>
          element?.tagName === "P" &&
          element.textContent === "Mostrando 1–25 de 60",
      ),
    ).toBeInTheDocument();
  });

  it("não mostra mais o aviso de lista parcial", () => {
    desenhar({ pncp: pncpComUma(60) });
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

  it("filtro sem resultado mantém a lista na tela com 'Limpar filtros'", () => {
    desenhar({
      pncp: makePncp(),
      semCompras: true,
      searchParams: { modalidade: "dispensa" },
    });
    expect(
      screen.getByText("Nenhuma compra encontrada com esses filtros."),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole("button", { name: "Limpar filtros" }).length,
    ).toBeGreaterThan(0);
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

  it("filtrar escreve os filtros na URL e volta para a primeira página", async () => {
    const onUrlUpdate = vi.fn();
    desenhar({
      pncp: pncpComUma(60),
      searchParams: { pagina: "2" },
      onUrlUpdate,
    });
    const busca = screen
      .getAllByPlaceholderText("Buscar por objeto, número ou fornecedor")
      .at(0) as HTMLElement;
    fireEvent.change(busca, { target: { value: "merenda" } });
    fireEvent.change(screen.getByLabelText("Modalidade"), {
      target: { value: "dispensa" },
    });
    fireEvent.click(
      screen
        .getAllByRole("button", { name: "Filtrar" })
        .find(
          (botao) => botao.getAttribute("type") === "submit",
        ) as HTMLElement,
    );
    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalled());
    const consulta = new URLSearchParams(
      onUrlUpdate.mock.calls.at(-1)?.[0].queryString,
    );
    expect(consulta.get("q")).toBe("merenda");
    expect(consulta.get("modalidade")).toBe("dispensa");
    expect(consulta.get("pagina")).toBeNull();
  });

  it("Próxima escreve a página na URL", async () => {
    const onUrlUpdate = vi.fn();
    desenhar({ pncp: pncpComUma(60), onUrlUpdate });
    fireEvent.click(screen.getByRole("button", { name: "Próxima página" }));
    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalled());
    expect(
      new URLSearchParams(onUrlUpdate.mock.calls.at(-1)?.[0].queryString).get(
        "pagina",
      ),
    ).toBe("2");
  });

  it("mostra o contador de filtros ativos no botão do celular", () => {
    desenhar({
      pncp: pncpComUma(),
      searchParams: { modalidade: "dispensa", situacao: "homologado" },
    });
    expect(
      screen.getByRole("button", { name: /Filtrar \(2\)/ }),
    ).toBeInTheDocument();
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
});

describe("carregamento da lista", () => {
  it("esqueleto tem 5 linhas de 5 colunas", () => {
    const { container } = render(
      <table>
        <tbody>
          <LoadingRows />
        </tbody>
      </table>,
    );
    const linhas = container.querySelectorAll("tr");
    expect(linhas).toHaveLength(5);
    expect(linhas[0].querySelectorAll("td")).toHaveLength(5);
  });

  it("anuncia 'Carregando compras...' só enquanto carrega, em região de status", () => {
    const { rerender } = render(<LoadingAnnouncement isLoading />);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Carregando compras...",
    );
    rerender(<LoadingAnnouncement isLoading={false} />);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });
});
