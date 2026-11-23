import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  emendaComRecebido,
  emendaMultipla,
} from "@/app/[portalSlug]/emendas/fixtures";
import type { EmendaFederalLinha } from "@/app/[portalSlug]/emendas/view-model";
import { rotuloTipoEmendaFederal } from "@/lib/rotulos-emendas-federais";
import { EmendasFederaisTable } from "./emendas-federais-table";

const linha = (
  parcial: Partial<EmendaFederalLinha>,
  base = emendaComRecebido,
): EmendaFederalLinha => ({
  ...base,
  tipoRotulo: "Individual, repasse direto",
  autorExibicao: "Marcos Soares",
  finalidadeExibicao: "Apoio a manutencao de unidades de saude",
  programaExibicao: "Fortalecimento do sistema unico de saude (sus)",
  subfuncaoExibicao: null,
  instrumentos: [],
  fornecedores: [],
  ...parcial,
});

const AUTOR_AINDA_NAO_REGISTRADO =
  "Autor ainda não registrado. Ele aparece quando a emenda começa a ser executada.";
const FINALIDADE_TRANSFERENCIA_ESPECIAL =
  "Repasse direto, sem destino fixado. A Prefeitura informa o uso depois, no plano de trabalho.";
const FINALIDADE_AINDA_NAO_REGISTRADA =
  "Uso ainda não registrado. Aparece quando a emenda começa a ser executada.";
const LINK_STF =
  "https://portal.stf.jus.br/noticias/verNoticiaDetalhe.asp?idConteudo=499330&ori=1";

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

describe("EmendasFederaisTable autor e detalhe", () => {
  it("mostra o autor da emenda na linha, o texto de ausência quando a fonte não traz, e a busca encontra pelo autor", () => {
    const emendas = [
      linha({ codigoEmenda: "203100000001", autorExibicao: "Marcos Soares" }),
      linha({ codigoEmenda: "203100000002", autorExibicao: null }),
    ];
    render(<EmendasFederaisTable emendas={emendas} {...props} />);
    expect(screen.getAllByText("Autor da emenda").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Marcos Soares").length).toBeGreaterThan(0);
    expect(
      screen.getAllByText(AUTOR_AINDA_NAO_REGISTRADO).length,
    ).toBeGreaterThan(0);
    fireEvent.change(screen.getByPlaceholderText(/Buscar por número, autor/), {
      target: { value: "marcos" },
    });
    expect(screen.queryAllByText(AUTOR_AINDA_NAO_REGISTRADO)).toHaveLength(0);
    expect(screen.getAllByText("Marcos Soares").length).toBeGreaterThan(0);
  });

  it("sem modal: o detalhe expande na própria linha com autor, ano, pago e a ausência de quem recebeu", () => {
    render(
      <EmendasFederaisTable
        emendas={[linha({ codigoEmenda: "203100000001", ano: 2031 })]}
        {...props}
      />,
    );
    expect(screen.queryByRole("link", { name: /Ver detalhes/ })).toBeNull();
    fireEvent.click(screen.getAllByText("203100000001")[0] as HTMLElement);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getAllByText("Ano da emenda").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Pago segundo a União").length).toBeGreaterThan(
      0,
    );
    expect(
      screen.getAllByText(/Nenhuma empresa ou entidade da cidade aparece/)
        .length,
    ).toBeGreaterThan(0);
  });

  it("detalhe lista quem recebeu (PJ) com total", () => {
    const fornecedor = {
      codigoEmenda: "203100000001",
      documentoFavorecido: "12345678000190",
      nomeFavorecido: "EMPRESA X LTDA",
      categoria: "fornecedor" as const,
      naturezaJuridicaCodigo: "x",
      recebidoFavorecido: 40,
      primeiroMesPagamento: "2031-03-01",
      ultimoMesPagamento: "2031-03-01",
      nomeExibicao: "EMPRESA X LTDA",
      categoriaRotulo: "Empresa ou entidade",
    };
    render(
      <EmendasFederaisTable
        emendas={[linha({ fornecedores: [fornecedor] })]}
        {...props}
      />,
    );
    fireEvent.click(screen.getAllByText(/\d{12}/)[0] as HTMLElement);
    expect(
      screen.getAllByText("Quem recebeu desta emenda").length,
    ).toBeGreaterThan(0);
    expect(screen.getAllByText("EMPRESA X LTDA").length).toBeGreaterThan(0);
    expect(screen.getAllByText("03/2031").length).toBeGreaterThan(0);
  });
});

describe("EmendasFederaisTable finalidade", () => {
  it("mostra a finalidade registrada pela União na linha, no detalhe e na busca, sem afirmar que foi cumprida", () => {
    const emendas = [
      linha({ codigoEmenda: "203100000001" }),
      linha({
        codigoEmenda: "203100000002",
        finalidadeExibicao: null,
        programaExibicao: null,
      }),
    ];
    render(<EmendasFederaisTable emendas={emendas} {...props} />);
    expect(screen.getAllByText("Finalidade").length).toBeGreaterThan(0);
    expect(
      screen.getAllByText("Apoio a manutencao de unidades de saude").length,
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByText(FINALIDADE_TRANSFERENCIA_ESPECIAL).length,
    ).toBeGreaterThan(0);
    expect(
      screen.getByText(/Este site não confere se foi gasto nisso/),
    ).toBeInTheDocument();
    fireEvent.click(screen.getAllByText("203100000001")[0] as HTMLElement);
    expect(
      screen.getAllByText("Finalidade registrada pela União").length,
    ).toBeGreaterThan(0);
    expect(screen.getAllByText("Programa").length).toBeGreaterThan(0);
    fireEvent.change(screen.getByPlaceholderText(/finalidade/), {
      target: { value: "manutencao" },
    });
    expect(
      screen.queryAllByText(FINALIDADE_TRANSFERENCIA_ESPECIAL),
    ).toHaveLength(0);
  });
});

describe("EmendasFederaisTable textos de ausência por tipo", () => {
  const semAutor = (tipoEmenda: EmendaFederalLinha["tipoEmenda"]) =>
    linha({
      tipoEmenda,
      autorExibicao: null,
      finalidadeExibicao: null,
    });

  it.each([
    ["individual_finalidade_definida", AUTOR_AINDA_NAO_REGISTRADO],
    ["transferencia_especial", AUTOR_AINDA_NAO_REGISTRADO],
    ["nao_informado", AUTOR_AINDA_NAO_REGISTRADO],
    [
      "comissao",
      "Emenda de uma comissão do Congresso, não de um parlamentar só.",
    ],
    ["bancada", "Emenda de uma bancada, um grupo de parlamentares do estado."],
  ] as const)("autor sem registro de uma emenda %s", (tipo, texto) => {
    render(<EmendasFederaisTable emendas={[semAutor(tipo)]} {...props} />);
    expect(screen.getAllByText(texto).length).toBeGreaterThan(0);
  });

  it("emenda de relator explica que não identifica quem pediu e leva ao Supremo em outra aba", () => {
    render(<EmendasFederaisTable emendas={[semAutor("relator")]} {...props} />);

    const link = screen.getAllByRole("link", {
      name: /Supremo Tribunal Federal/,
    })[0] as HTMLAnchorElement;
    expect(link.getAttribute("href")).toBe(LINK_STF);
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect(document.body.textContent).toContain(
      "Esse tipo de emenda não identifica quem pediu o dinheiro. Em 2022, o Supremo Tribunal Federal julgou esse modelo inconstitucional por falta de transparência.",
    );
  });

  it("só a emenda de relator tem link do Supremo", () => {
    render(
      <EmendasFederaisTable emendas={[semAutor("comissao")]} {...props} />,
    );
    expect(screen.queryByRole("link", { name: /Supremo/ })).toBeNull();
  });

  it("finalidade sem registro: repasse direto para a transferência especial e uso ainda não registrado para os demais", () => {
    const { unmount } = render(
      <EmendasFederaisTable
        emendas={[semAutor("transferencia_especial")]}
        {...props}
      />,
    );
    expect(
      screen.getAllByText(FINALIDADE_TRANSFERENCIA_ESPECIAL).length,
    ).toBeGreaterThan(0);
    unmount();

    render(
      <EmendasFederaisTable
        emendas={[semAutor("individual_finalidade_definida")]}
        {...props}
      />,
    );
    expect(
      screen.getAllByText(FINALIDADE_AINDA_NAO_REGISTRADA).length,
    ).toBeGreaterThan(0);
  });

  it("autor e finalidade que existem aparecem como a fonte traz, sem o texto de ausência", () => {
    render(<EmendasFederaisTable emendas={[linha({})]} {...props} />);
    expect(screen.queryAllByText(AUTOR_AINDA_NAO_REGISTRADO)).toHaveLength(0);
    expect(screen.queryByText(FINALIDADE_AINDA_NAO_REGISTRADA)).toBeNull();
  });

  it("o aviso da página aparece uma vez, junto da frase sobre finalidade", () => {
    render(<EmendasFederaisTable emendas={[linha({})]} {...props} />);
    const aviso = screen.getByText(/Na fonte que usamos \(Controladoria-Geral/);
    expect(aviso.textContent).toContain(
      "Este site não confere se foi gasto nisso.",
    );
    expect(aviso.textContent).toContain(
      "Isso não quer dizer que a emenda seja secreta nem que o dinheiro tenha sumido.",
    );
    expect(
      document.body.textContent?.match(/Na fonte que usamos/g),
    ).toHaveLength(1);
  });

  it("rótulos de tipo: destino definido e repasse direto", () => {
    expect(rotuloTipoEmendaFederal("individual_finalidade_definida")).toBe(
      "Individual, destino definido",
    );
    expect(rotuloTipoEmendaFederal("transferencia_especial")).toBe(
      "Individual, repasse direto",
    );
  });
});

describe("EmendasFederaisTable convênios e parcerias", () => {
  const instrumento = {
    tipo: "parceria" as const,
    tipoRotulo: "Parceria",
    codigo: "202500011573",
    beneficiario: "FUNDO MUNICIPAL DE SAUDE",
    cnpjBeneficiario: "39215827000158",
    objeto: "INCREMENTO DA MEDIA E ALTA COMPLEXIDADE (MAC)",
    objetoExibicao: "Incremento da media e alta complexidade (mac)",
    dataInicio: "2025-07-23",
    dataFim: "2026-07-23",
    valorInstrumento: 600000,
  };

  it("o detalhe mostra o objeto, quem recebe e o período em dd/mm/aaaa, e diz que o valor pactuado não é o recebido", () => {
    render(
      <EmendasFederaisTable
        emendas={[linha({ instrumentos: [instrumento] })]}
        {...props}
      />,
    );
    fireEvent.click(screen.getAllByText(/\d{12}/)[0] as HTMLElement);
    expect(
      screen.getAllByText("Para que o repasse foi pedido?").length,
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByText("Incremento da media e alta complexidade (mac)")
        .length,
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByText("FUNDO MUNICIPAL DE SAUDE").length,
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByText("23/07/2025 a 23/07/2026").length,
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByText(/não é o que a cidade recebeu e não se soma a ele/)
        .length,
    ).toBeGreaterThan(0);
  });

  it("emenda sem convênio nem parceria não mostra o bloco", () => {
    render(<EmendasFederaisTable emendas={[linha({})]} {...props} />);
    fireEvent.click(screen.getAllByText(/\d{12}/)[0] as HTMLElement);
    expect(screen.queryByText("Para que o repasse foi pedido?")).toBeNull();
  });
});
