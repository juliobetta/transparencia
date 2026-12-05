import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EmpenhosDoProcessoTable } from "./empenhos-do-processo-table";

const propriedades = {
  portalSlug: "portal-teste",
  licitacaoNumero: "000121/26",
  ano: 2031,
  empresaId: "entidade_a",
};

const linha = (indice: number) => ({
  empenhoId: `emp_${indice}`,
  dataEmpenho: "2031-05-10",
  fornecedorNome: `Fornecedor ${indice}`,
  descricao: `Compra ${indice}`,
  empenhadoLiquido: 100,
  liquidado: 50,
  pago: 20,
});

const totais = {
  totalEmpenhos: 3,
  totalEmpenhado: 300,
  totalLiquidado: 150,
  totalPago: 60,
};

function respostaJson(corpo: unknown, ok = true, status = ok ? 200 : 500) {
  return Promise.resolve({
    ok,
    status,
    json: () => Promise.resolve(corpo),
  } as Response);
}

describe("EmpenhosDoProcessoTable", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("lista os empenhos e mostra o total do processo no rodapé", async () => {
    const fetchSimulado = vi
      .fn()
      .mockReturnValue(
        respostaJson({ empenhos: [linha(1), linha(2), linha(3)], ...totais }),
      );
    vi.stubGlobal("fetch", fetchSimulado);

    render(<EmpenhosDoProcessoTable {...propriedades} />);

    expect((await screen.findAllByText("Fornecedor 1")).length).toBeGreaterThan(
      0,
    );
    expect(
      screen.getByText(/Total do processo inteiro: 3 empenhos/),
    ).toBeTruthy();
    expect(screen.queryByText("Mostrar mais")).toBeNull();
    const url = String(fetchSimulado.mock.calls[0][0]);
    expect(url).toContain("/api/portal-teste/licitacoes/empenhos?");
    expect(url).toContain("numero=000121%2F26");
    expect(url).toContain("empresaId=entidade_a");
    expect(url).toContain("pagina=1");
  });

  it("Mostrar mais traz a página seguinte e o rodapé não muda", async () => {
    const fetchSimulado = vi
      .fn()
      .mockReturnValueOnce(
        respostaJson({ empenhos: [linha(1), linha(2)], ...totais }),
      )
      .mockReturnValueOnce(respostaJson({ empenhos: [linha(3)], ...totais }));
    vi.stubGlobal("fetch", fetchSimulado);

    render(<EmpenhosDoProcessoTable {...propriedades} />);
    fireEvent.click(await screen.findByText("Mostrar mais"));

    expect((await screen.findAllByText("Fornecedor 3")).length).toBeGreaterThan(
      0,
    );
    expect(String(fetchSimulado.mock.calls[1][0])).toContain("pagina=2");
    expect(
      screen.getByText(/Total do processo inteiro: 3 empenhos/),
    ).toBeTruthy();
    expect(screen.queryByText("Mostrar mais")).toBeNull();
  });

  it("envia a modalidade da licitação para a rota", async () => {
    const fetchSimulado = vi
      .fn()
      .mockReturnValue(respostaJson({ empenhos: [linha(1)], ...totais }));
    vi.stubGlobal("fetch", fetchSimulado);

    render(
      <EmpenhosDoProcessoTable
        {...propriedades}
        modalidade="Pregão - Eletrônico"
      />,
    );

    await screen.findAllByText("Fornecedor 1");
    expect(
      new URL(
        String(fetchSimulado.mock.calls[0][0]),
        "http://x",
      ).searchParams.get("modalidade"),
    ).toBe("Pregão - Eletrônico");
  });

  it("falha do servidor (500) mostra mensagem neutra com Tentar de novo", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockReturnValue(respostaJson({}, false, 500)),
    );

    render(<EmpenhosDoProcessoTable {...propriedades} />);

    await waitFor(() =>
      expect(
        screen.getByText(/Não foi possível carregar os empenhos/),
      ).toBeTruthy(),
    );
    expect(screen.getByText("Tentar de novo")).toBeTruthy();
  });

  it("limite de requisições (429) pede para aguardar", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockReturnValue(respostaJson({}, false, 429)),
    );

    render(<EmpenhosDoProcessoTable {...propriedades} />);

    expect(await screen.findByText(/Muitas consultas seguidas/)).toBeTruthy();
    expect(screen.queryByText(/Não foi possível carregar/)).toBeNull();
  });

  it("erro na segunda página mantém as linhas e Tentar de novo pede a mesma página", async () => {
    const fetchSimulado = vi
      .fn()
      .mockReturnValueOnce(
        respostaJson({ empenhos: [linha(1), linha(2)], ...totais }),
      )
      .mockReturnValueOnce(respostaJson({}, false, 500))
      .mockReturnValueOnce(respostaJson({ empenhos: [linha(3)], ...totais }));
    vi.stubGlobal("fetch", fetchSimulado);

    render(<EmpenhosDoProcessoTable {...propriedades} />);
    fireEvent.click(await screen.findByText("Mostrar mais"));
    fireEvent.click(await screen.findByText("Tentar de novo"));

    expect((await screen.findAllByText("Fornecedor 3")).length).toBeGreaterThan(
      0,
    );
    expect(screen.getAllByText("Fornecedor 1").length).toBeGreaterThan(0);
    expect(String(fetchSimulado.mock.calls[2][0])).toContain("pagina=2");
  });

  it("trocar de processo cancela a carga anterior e ignora a resposta atrasada", async () => {
    let sinalDoPrimeiro: AbortSignal | undefined;
    const fetchSimulado = vi
      .fn()
      .mockImplementationOnce((_url: string, opcoes: RequestInit) => {
        sinalDoPrimeiro = opcoes.signal as AbortSignal;
        return new Promise<Response>(() => {});
      })
      .mockReturnValueOnce(
        respostaJson({ empenhos: [linha(9)], ...totais, totalEmpenhos: 1 }),
      );
    vi.stubGlobal("fetch", fetchSimulado);

    const { rerender } = render(<EmpenhosDoProcessoTable {...propriedades} />);
    rerender(
      <EmpenhosDoProcessoTable {...propriedades} licitacaoNumero="000122/26" />,
    );

    expect((await screen.findAllByText("Fornecedor 9")).length).toBeGreaterThan(
      0,
    );
    expect(sinalDoPrimeiro?.aborted).toBe(true);
  });

  it("o resumo mobile não traz entregue e pago; a linha aberta traz os dois e a descrição", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockReturnValue(respostaJson({ empenhos: [linha(1)], ...totais })),
    );

    render(<EmpenhosDoProcessoTable {...propriedades} />);
    await screen.findAllByText("Fornecedor 1");
    expect(screen.queryByText("Compra 1")).toBeNull();
    expect(screen.queryAllByText("Pago")).toHaveLength(1);

    fireEvent.click(screen.getAllByRole("button", { expanded: false })[0]);

    expect((await screen.findAllByText("Compra 1")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Entregue e conferido").length).toBeGreaterThan(
      1,
    );
    expect(screen.getAllByText("Pago").length).toBeGreaterThan(1);
    expect(screen.getByText(/Total do processo inteiro/)).toBeTruthy();
  });

  it("diz que o valor é a soma dos empenhos, nunca homologado", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockReturnValue(respostaJson({ empenhos: [linha(1)], ...totais })),
    );

    render(<EmpenhosDoProcessoTable {...propriedades} />);

    expect(await screen.findByText(/soma dos empenhos abaixo/)).toBeTruthy();
  });
});
