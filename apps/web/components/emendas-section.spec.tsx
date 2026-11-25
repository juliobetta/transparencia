import { fireEvent, render, screen, within } from "@testing-library/react";
import { fmtCurrency } from "@transparencia/ui";
import { describe, expect, it } from "vitest";
import { EmendasSection, type SaudeEmendasStatsProps } from "./emendas-section";

const mockStats: SaudeEmendasStatsProps = {
  totalAutorizado: 2031183,
  totalEmpenhado: 1015591,
  totalRecebidoFundo: 0,
  totalReceitaPossivel: 0,
  taxaEmpenho: 0.5,
  maiorEmenda: 2031183,
  lista: [
    {
      id: "1",
      numero: "63000759632202600",
      objeto: "Incremento Temporário PAP",
      valorAutorizado: 2031183,
      empenhado: 1015591,
      autor: "DANIELA CARNEIRO",
      origem: "Federal",
      tipoEmenda: "INDIVIDUAL",
      esferaOrigem: "FEDERAL",
      atoNormativo: "Portaria GM/MS 11.813/2026",
      destinacao: "Atenção Primária",
      valorRecebidoFundo: 0,
      recebimentoFundo: "nao_identificado",
      receitaCodigo: null,
      receitaDescricao: null,
      quantidadeEmpenhos: 2,
      empenhos: [
        {
          empenhoId: "24339",
          dataEmpenho: "2026-03-01",
          fornecedorNome: "L FORASTIERI MACHADO LTDA",
          fornecedorCpfCnpj: "12.345.678/0001-90",
          licitacaoNumero: "000121/26",
          licitacaoModalidade: "PREGÃO ELETRÔNICO",
          valorEmpenhado: 20300,
          valorLiquidado: 20300,
          valorPago: 20300,
          descricao:
            "Aquisição de material médico hospitalar conforme proposta 63000759631202600",
        },
        {
          empenhoId: "24340",
          dataEmpenho: "2026-03-02",
          fornecedorNome: "HEALTH EQUIPAMENTOS LTDA",
          fornecedorCpfCnpj: "98.765.432/0001-10",
          licitacaoNumero: "000121/26",
          licitacaoModalidade: "PREGÃO ELETRÔNICO",
          valorEmpenhado: 75900,
          valorLiquidado: 75900,
          valorPago: 0,
          descricao:
            "Aquisição de equipamentos conforme proposta 63000759631202600",
        },
      ],
    },
    {
      id: "2",
      numero: "202643380001",
      objeto: "Custeio Atenção Especializada",
      valorAutorizado: 500000,
      empenhado: 400000,
      autor: "DANIEL SORANZ",
      tipoEmenda: "INDIVIDUAL",
      esferaOrigem: "FEDERAL",
      atoNormativo: "",
      destinacao: "Média e Alta Complexidade",
      valorRecebidoFundo: 0,
      recebimentoFundo: "nao_identificado",
      receitaCodigo: null,
      receitaDescricao: null,
      quantidadeEmpenhos: 0,
      empenhos: [],
    },
  ],
};

describe("EmendasSection", () => {
  it("renderiza cabeçalho, KPIs e lista de emendas", () => {
    render(
      <EmendasSection
        ano={2026}
        emendasStats={mockStats}
        portalSlug="porciuncula-rj"
      />,
    );

    expect(
      screen.getByText(/^Emendas parlamentares destinadas à Saúde em \d{4}$/),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Daniela Carneiro").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Daniel Soranz").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/2 empenhos/i).length).toBeGreaterThan(0);
    expect(
      screen.getAllByText("Empenho sem notas ligadas").length,
    ).toBeGreaterThan(0);
  });

  it("abre modal com rastreabilidade ao clicar no botão de empenhos", () => {
    render(
      <EmendasSection
        ano={2026}
        emendasStats={mockStats}
        portalSlug="porciuncula-rj"
      />,
    );

    const button = screen.getAllByRole("button", { name: /^2 empenhos$/i })[0];
    if (!button) throw new Error("Botão de empenhos não encontrado");
    fireEvent.click(button);

    // Modal deve ser exibido com os detalhes da emenda e dos empenhos
    expect(
      screen.getByText("Emenda Parlamentar · Daniela Carneiro"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Notas de Empenho Vinculadas (2)"),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText("L Forastieri Machado Ltda").length,
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByText("Health Equipamentos Ltda").length,
    ).toBeGreaterThan(0);
    expect(screen.getAllByText("000121/26").length).toBeGreaterThan(0);
  });

  it("abre modal com rastreabilidade ao clicar no nome do autor da emenda", () => {
    render(
      <EmendasSection
        ano={2026}
        emendasStats={mockStats}
        portalSlug="porciuncula-rj"
      />,
    );

    const authorBtn = screen.getAllByRole("button", {
      name: "Daniela Carneiro",
    })[0];
    if (!authorBtn) throw new Error("Botão de autor não encontrado");
    fireEvent.click(authorBtn);

    expect(
      screen.getByText("Emenda Parlamentar · Daniela Carneiro"),
    ).toBeInTheDocument();
  });

  it("permite expandir e recolher o histórico da despesa no modal", () => {
    const longDesc =
      "Aquisição emergencial de medicamentos e insumos médicos para atendimento das unidades básicas de saúde da família e pronto atendimento municipal durante o exercício financeiro de 2026";
    const baseEmenda = mockStats.lista[0];
    if (!baseEmenda?.empenhos?.[0]) {
      throw new Error("mockStats inválido");
    }
    const baseEmpenho = baseEmenda.empenhos[0];

    const customStats: SaudeEmendasStatsProps = {
      ...mockStats,
      lista: [
        {
          ...baseEmenda,
          empenhos: [
            {
              ...baseEmpenho,
              descricao: longDesc,
            },
          ],
        },
      ],
    };

    render(
      <EmendasSection
        ano={2026}
        emendasStats={customStats}
        portalSlug="porciuncula-rj"
      />,
    );

    const button = screen.getAllByRole("button", { name: /^2 empenhos$/i })[0];
    if (!button) throw new Error("Botão de empenhos não encontrado");
    fireEvent.click(button);

    // O botão de expansão do histórico deve estar disponível
    const expandButtons = screen.getAllByRole("button", {
      name: /ler histórico completo/i,
    });
    expect(expandButtons.length).toBeGreaterThan(0);

    // Ao clicar, o botão deve alternar para "Recolher texto"
    fireEvent.click(expandButtons[0]);
    expect(
      screen.getByRole("button", { name: /recolher texto/i }),
    ).toBeInTheDocument();

    // Ao clicar novamente, deve voltar para "Ler histórico completo"
    const collapseButton = screen.getByRole("button", {
      name: /recolher texto/i,
    });
    fireEvent.click(collapseButton);
    expect(
      screen.getAllByRole("button", { name: /ler histórico completo/i }).length,
    ).toBeGreaterThan(0);
  });

  it("renderiza linhas mobile compactas com autor, valor e rastreabilidade", () => {
    render(
      <EmendasSection
        ano={2026}
        emendasStats={mockStats}
        portalSlug="porciuncula-rj"
      />,
    );

    expect(screen.getAllByText("Daniela Carneiro").length).toBeGreaterThan(1);
    expect(
      screen.getAllByRole("button", { name: /^2 empenhos$/i }).length,
    ).toBeGreaterThan(0);
  });

  it("mostra a proposta e a destinação ao expandir a linha no mobile", () => {
    const { container } = render(
      <EmendasSection
        ano={2026}
        emendasStats={mockStats}
        portalSlug="porciuncula-rj"
      />,
    );

    const gatilhos = container.querySelectorAll<HTMLElement>(
      "div[role='button'][aria-expanded]",
    );
    expect(gatilhos.length).toBeGreaterThan(0);
    const primeiro = gatilhos[0];
    if (primeiro) fireEvent.click(primeiro);
    expect(container.textContent).toMatch(/Proposta/);
    expect(container.textContent).toMatch(/Empenhado no cadastro/);
  });

  it("ordena a tabela dando precedência a emendas que possuem empenho", () => {
    const unorderedStats: SaudeEmendasStatsProps = {
      totalAutorizado: 1500000,
      totalEmpenhado: 200000,
      totalRecebidoFundo: 0,
      totalReceitaPossivel: 0,
      taxaEmpenho: 200000 / 1500000,
      maiorEmenda: 1000000,
      lista: [
        {
          id: "sem-empenho",
          numero: "000001",
          objeto: "Sem empenho mas valor alto",
          valorAutorizado: 1000000,
          empenhado: null,
          autor: "AUTOR SEM EMPENHO",
          tipoEmenda: "INDIVIDUAL",
          esferaOrigem: "FEDERAL",
          atoNormativo: "",
          destinacao: "Atenção Primária",
          valorRecebidoFundo: 0,
          recebimentoFundo: "nao_identificado",
          receitaCodigo: null,
          receitaDescricao: null,
          quantidadeEmpenhos: 0,
          empenhos: [],
        },
        {
          id: "com-empenho",
          numero: "000002",
          objeto: "Com empenho vinculado",
          valorAutorizado: 500000,
          empenhado: 200000,
          autor: "AUTOR COM EMPENHO",
          tipoEmenda: "INDIVIDUAL",
          esferaOrigem: "FEDERAL",
          atoNormativo: "",
          destinacao: "Média Complexidade",
          valorRecebidoFundo: 0,
          recebimentoFundo: "nao_identificado",
          receitaCodigo: null,
          receitaDescricao: null,
          quantidadeEmpenhos: 1,
          empenhos: [
            {
              empenhoId: "999",
              dataEmpenho: "2026-01-01",
              fornecedorNome: "TESTE",
              fornecedorCpfCnpj: null,
              licitacaoNumero: null,
              licitacaoModalidade: null,
              valorEmpenhado: 200000,
              valorLiquidado: 0,
              valorPago: 0,
              descricao: "Teste",
            },
          ],
        },
      ],
    };

    const { container } = render(
      <EmendasSection
        ano={2026}
        emendasStats={unorderedStats}
        portalSlug="porciuncula-rj"
      />,
    );

    const rows = container.querySelectorAll("tbody tr");
    expect(rows.length).toBe(2);
    // A primeira linha deve ser do autor que possui empenho
    expect(rows[0]?.textContent).toContain("Autor com Empenho");
    expect(rows[1]?.textContent).toContain("Autor Sem Empenho");
  });

  it("usa título e descrição customizados e rodapé com os totais na tabela", () => {
    render(
      <EmendasSection
        ano={2026}
        emendasStats={mockStats}
        titulo="Emendas parlamentares destinadas à Educação"
        descricao="Recursos destinados à educação do município."
      />,
    );
    expect(
      screen.getByText(
        /^Emendas parlamentares destinadas à Educação em \d{4}$/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/^Emendas parlamentares destinadas à Saúde em \d{4}$/),
    ).not.toBeInTheDocument();

    const rodape = screen.getAllByRole("row").at(-1) as HTMLElement;
    expect(within(rodape).getByText("Total")).toBeInTheDocument();
    const somaAutorizado = mockStats.lista.reduce(
      (soma, emenda) => soma + emenda.valorAutorizado,
      0,
    );
    expect(rodape.textContent).toContain(fmtCurrency(somaAutorizado));
  });

  it("recalcula o rodapé ao buscar na tabela", () => {
    render(<EmendasSection ano={2026} emendasStats={mockStats} />);
    fireEvent.change(screen.getByPlaceholderText(/Buscar/), {
      target: { value: "Soranz" },
    });
    const rodape = screen.getAllByRole("row").at(-1) as HTMLElement;
    expect(rodape.textContent).toContain(fmtCurrency(500000));
    expect(rodape.textContent).toContain(fmtCurrency(400000));
  });
});
