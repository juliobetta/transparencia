import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { ContratoServicoVigente } from "@transparencia/db";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ContratosServicosVigentesSection } from "./contratos-servicos-vigentes-section";

describe("ContratosServicosVigentesSection", () => {
  const mockContratos: ContratoServicoVigente[] = [
    {
      contratoServicoId: "ctr-1",
      portalSlug: "porciuncula-rj",
      empresaId: "2",
      orgaoNome: "Fundo Municipal de Saúde",
      ano: 2024,
      contratoNumero: "0043/24",
      licitacaoNumero: "0015/24",
      fontePrincipal: "1.500 - Recursos Livres",
      fontesRecursos: "1.500 - Recursos Livres; 1.600 - Transferências do SUS",
      programaNome: "ATENÇÃO BÁSICA EM SAÚDE",
      projetoAtividadeNome: "Manutenção dos Postos de Saúde da Família",
      fornecedorNome: "JUSTINA REGINA R. MONTEIRO",
      fornecedorCnpj: "12345678000190",
      objetoDescricao:
        "Locação de Imóvel Residencial para funcionamento de unidade administrativa pública municipal.",
      dataInicio: "2024-01-01",
      vencimentoAtual: "2024-12-31",
      totalEmpenhado: 24000,
      totalLiquidado: 20000,
      totalPago: 18000,
      saldoPendente: 6000,
      percentualPago: 75,
      statusExecucao: "em_execucao",
    },
    {
      contratoServicoId: "ctr-2",
      portalSlug: "porciuncula-rj",
      ano: 2024,
      contratoNumero: "0010/24",
      fornecedorNome: "AUTO POSTO CENTRAL LTDA",
      fornecedorCnpj: "98765432000109",
      objetoDescricao: "Fornecimento de combustível para a frota municipal.",
      dataInicio: "2024-02-01",
      vencimentoAtual: "2024-11-30",
      totalEmpenhado: 120000,
      totalLiquidado: 120000,
      totalPago: 120000,
      saldoPendente: 0,
      percentualPago: 100,
      statusExecucao: "concluido",
    },
    {
      contratoServicoId: "ctr-3",
      portalSlug: "porciuncula-rj",
      ano: 2024,
      contratoNumero: "0005/24",
      fornecedorNome: "CONSTRUTORA NORTE LTDA",
      fornecedorCnpj: "11222333000144",
      objetoDescricao: "Serviços de recapeamento asfáltico.",
      dataInicio: "2024-03-01",
      vencimentoAtual: "2024-08-31",
      totalEmpenhado: 50000,
      totalLiquidado: 0,
      totalPago: 0,
      saldoPendente: 50000,
      percentualPago: 0,
      statusExecucao: "inexecutado",
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    global.fetch = vi.fn();
    window.HTMLElement.prototype.scrollIntoView = vi.fn();
    window.history.replaceState(null, "", "/porciuncula-rj/licitacoes");
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renderiza cabeçalho, contagens de filtro, cards top 3 e tabela", () => {
    render(
      <ContratosServicosVigentesSection
        contratos={mockContratos}
        portalSlug="porciuncula-rj"
        ano={2024}
      />,
    );

    expect(
      screen.getByRole("heading", { name: "Contratos de Serviços Vigentes" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/3 contratos/i)).toBeInTheDocument();
    expect(screen.getByText(/Em Execução \(1\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Concluídos \(1\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Não Executados \(1\)/i)).toBeInTheDocument();

    // Top cards
    expect(
      screen.getAllByText("JUSTINA REGINA R. MONTEIRO").length,
    ).toBeGreaterThan(0);
  });

  it("abre automaticamente o Modal de Detalhes 360° via deep-link de URL (?contratoNumero=...)", async () => {
    window.history.replaceState(
      null,
      "",
      "/porciuncula-rj/licitacoes?contratoNumero=0043%2F24",
    );

    render(
      <ContratosServicosVigentesSection
        contratos={mockContratos}
        portalSlug="porciuncula-rj"
        ano={2024}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole("dialog")).toBeInTheDocument();
    });

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Contrato nº 0043/24")).toBeInTheDocument();
    expect(within(dialog).getByText("12.345.678/0001-90")).toBeInTheDocument();
    expect(
      within(dialog).getByText(/Locação de Imóvel Residencial/i),
    ).toBeInTheDocument();

    // Validar métricas financeiras
    expect(within(dialog).getByText("R$ 24.000,00")).toBeInTheDocument(); // Empenhado
    expect(within(dialog).getByText("R$ 20.000,00")).toBeInTheDocument(); // Liquidado
    expect(within(dialog).getByText("R$ 18.000,00")).toBeInTheDocument(); // Pago
    expect(within(dialog).getByText("R$ 6.000,00")).toBeInTheDocument(); // Saldo Pendente
    expect(within(dialog).getByText(/75[.,]00%/)).toBeInTheDocument(); // % Pago

    // Validar rastreabilidade de órgão e recursos
    expect(
      within(dialog).getByText("Fundo Municipal de Saúde"),
    ).toBeInTheDocument();
    expect(within(dialog).getByText("0015/24")).toBeInTheDocument();
    expect(
      within(dialog).getByText("1.500 - Recursos Livres"),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText("1.600 - Transferências do SUS"),
    ).toBeInTheDocument();

    // Verifica scroll suave
    expect(window.HTMLElement.prototype.scrollIntoView).toHaveBeenCalled();
  });

  it("abre o modal via evento customizado 'contrato:selected' com retenção de busca e botão de voltar", async () => {
    render(
      <ContratosServicosVigentesSection
        contratos={mockContratos}
        portalSlug="porciuncula-rj"
        ano={2024}
      />,
    );

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    window.dispatchEvent(
      new CustomEvent("contrato:selected", {
        detail: {
          contratoNumero: "0043/24",
          fromSearch: true,
        },
      }),
    );

    await waitFor(() => {
      expect(screen.getByRole("dialog")).toBeInTheDocument();
    });

    // Botão Voltar aos resultados da busca
    const backBtn = screen.getByRole("button", {
      name: /Voltar aos resultados da busca/i,
    });
    expect(backBtn).toBeInTheDocument();

    // Clicar em voltar fecha o modal de contrato
    fireEvent.click(backBtn);
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });

  it("comuta automaticamente o statusFilter para 'todos' se o contrato selecionado tiver outro status", async () => {
    // Por padrão o filtro é 'em_execucao'. O contrato 0010/24 é 'concluido'.
    render(
      <ContratosServicosVigentesSection
        contratos={mockContratos}
        portalSlug="porciuncula-rj"
        ano={2024}
      />,
    );

    window.dispatchEvent(
      new CustomEvent("contrato:selected", {
        detail: {
          contratoNumero: "0010/24",
        },
      }),
    );

    await waitFor(() => {
      const dialog = screen.getByRole("dialog");
      expect(
        within(dialog).getByText("Contrato nº 0010/24"),
      ).toBeInTheDocument();
    });

    // O filtro 'Todos' deve estar ativo
    const todosBtn = screen.getByRole("button", { name: /Todos \(3\)/i });
    expect(todosBtn).toHaveAttribute("aria-pressed", "true");
  });

  it("busca detalhes via API quando o contrato não constar na lista pré-carregada", async () => {
    vi.mocked(global.fetch).mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        contrato: {
          contratoServicoId: "ctr-externo-99",
          portalSlug: "porciuncula-rj",
          ano: 2024,
          contratoNumero: "0999/24",
          fornecedorNome: "FORNECEDOR EXTERNO API LTDA",
          fornecedorCnpj: "44555666000177",
          objetoDescricao: "Serviço vindo via endpoint de detalhes.",
          dataInicio: "2024-05-01",
          vencimentoAtual: "2024-12-31",
          totalEmpenhado: 99000,
          totalLiquidado: 50000,
          totalPago: 40000,
          saldoPendente: 59000,
          percentualPago: 40.4,
          statusExecucao: "em_execucao",
        },
      }),
    } as unknown as Response);

    render(
      <ContratosServicosVigentesSection
        contratos={mockContratos}
        portalSlug="porciuncula-rj"
        ano={2024}
      />,
    );

    window.dispatchEvent(
      new CustomEvent("contrato:selected", {
        detail: {
          contratoNumero: "0999/24",
        },
      }),
    );

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining("numero=0999%2F24"),
      );
    });

    await waitFor(() => {
      const dialog = screen.getByRole("dialog");
      expect(dialog).toBeInTheDocument();
      expect(
        within(dialog).getAllByText("FORNECEDOR EXTERNO API LTDA").length,
      ).toBeGreaterThan(0);
      expect(
        within(dialog).getByText("44.555.666/0001-77"),
      ).toBeInTheDocument();
      expect(within(dialog).getByText("R$ 99.000,00")).toBeInTheDocument();
    });
  });

  it("abre o modal ao clicar no nome do fornecedor", async () => {
    render(
      <ContratosServicosVigentesSection
        contratos={mockContratos}
        portalSlug="porciuncula-rj"
        ano={2024}
      />,
    );

    const detalhesButtons = screen.getAllByRole("button", {
      name: "JUSTINA REGINA R. MONTEIRO",
    });
    expect(detalhesButtons.length).toBeGreaterThan(0);

    fireEvent.click(detalhesButtons[0]);

    await waitFor(() => {
      expect(screen.getByRole("dialog")).toBeInTheDocument();
    });
  });

  it("destaca a linha correspondente da tabela quando o contrato está selecionado via deep link", async () => {
    window.history.replaceState(
      null,
      "",
      "/porciuncula-rj/licitacoes?contratoNumero=0043%2F24",
    );

    render(
      <ContratosServicosVigentesSection
        contratos={mockContratos}
        portalSlug="porciuncula-rj"
        ano={2024}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole("dialog")).toBeInTheDocument();
    });

    const rows = screen.getAllByRole("row");
    const highlightedRow = rows.find((r) =>
      r.className.includes("border-l-warn"),
    );
    expect(highlightedRow).toBeDefined();
    expect(highlightedRow).toHaveClass("bg-line2");
  });

  it("exibe a fonte principal em destaque e a destinação orçamentária no modal de detalhes", async () => {
    window.history.replaceState(
      null,
      "",
      "/porciuncula-rj/licitacoes?contratoNumero=0043%2F24",
    );

    render(
      <ContratosServicosVigentesSection
        contratos={mockContratos}
        portalSlug="porciuncula-rj"
        ano={2024}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole("dialog")).toBeInTheDocument();
    });

    const dialog = screen.getByRole("dialog");
    expect(
      within(dialog).getByText(/Fonte de Recursos & Destinação Orçamentária/i),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText("1.500 - Recursos Livres"),
    ).toBeInTheDocument();
    expect(within(dialog).getByText("Principal")).toBeInTheDocument();
    expect(
      within(dialog).getByText("1.600 - Transferências do SUS"),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText("ATENÇÃO BÁSICA EM SAÚDE"),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText("Manutenção dos Postos de Saúde da Família"),
    ).toBeInTheDocument();
  });

  it("permite navegar para o processo licitatório vinculado a partir do modal do contrato", async () => {
    window.history.replaceState(
      null,
      "",
      "/porciuncula-rj/licitacoes?contratoNumero=0043%2F24",
    );

    const licitacaoSelectedListener = vi.fn();
    window.addEventListener("licitacao:selected", licitacaoSelectedListener);

    render(
      <ContratosServicosVigentesSection
        contratos={mockContratos}
        portalSlug="porciuncula-rj"
        ano={2024}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole("dialog")).toBeInTheDocument();
    });

    const licitacaoButton = screen.getByRole("button", {
      name: /0015\/24/i,
    });
    expect(licitacaoButton).toBeInTheDocument();

    fireEvent.click(licitacaoButton);

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(licitacaoSelectedListener).toHaveBeenCalledWith(
        expect.objectContaining({
          detail: expect.objectContaining({
            numero: "0015/24",
            portalSlug: "porciuncula-rj",
            ano: 2024,
            fromContrato: expect.objectContaining({
              contratoNumero: "0043/24",
              ano: 2024,
            }),
          }),
        }),
      );
    });

    window.removeEventListener("licitacao:selected", licitacaoSelectedListener);
  });

  it("exibe aviso de exercício diferente e restaura o ano base na URL ao fechar contrato aberto via busca", async () => {
    window.history.replaceState(
      null,
      "",
      "/porciuncula-rj/licitacoes?ano=2026",
    );

    render(
      <ContratosServicosVigentesSection
        contratos={mockContratos}
        portalSlug="porciuncula-rj"
        ano={2026}
      />,
    );

    window.dispatchEvent(
      new CustomEvent("contrato:selected", {
        detail: {
          contratoNumero: "0099/24",
          numero: "0099/24",
          ano: 2024,
          objeto: "Reforma de unidade escolar",
          fornecedorNome: "CONSTRUTORA ALVORADA LTDA",
          valor: 120000,
          fromSearch: true,
        },
      }),
    );

    const banner = await screen.findByText(/pertence ao exercício de/i);
    expect(banner).toBeInTheDocument();
    expect(banner).toHaveTextContent("2024");
    expect(banner).toHaveTextContent("2026");
    const link = screen.getByRole("link", { name: /mudar painel para 2024/i });
    expect(link).toBeInTheDocument();
    expect(link).toHaveAttribute(
      "href",
      "/porciuncula-rj/licitacoes?ano=2024&contratoNumero=0099%2F24#contratos-servicos-vigentes",
    );

    // Simula a URL intermediária aplicada pelo Spotlight ao selecionar o item de 2024
    window.history.replaceState(
      null,
      "",
      "/porciuncula-rj/licitacoes?ano=2024&contratoNumero=0099%2F24#contratos-servicos-vigentes",
    );

    const backButton = screen.getByRole("button", {
      name: /voltar aos resultados da busca/i,
    });
    fireEvent.click(backButton);

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    const currentUrl = new URL(window.location.href);
    expect(currentUrl.searchParams.get("ano")).toBe("2026");
    expect(currentUrl.searchParams.has("contratoNumero")).toBe(false);
  });

  it("desambigua exercício e não seleciona contrato homônimo pré-carregado de ano divergente", async () => {
    render(
      <ContratosServicosVigentesSection
        contratos={mockContratos}
        portalSlug="porciuncula-rj"
        ano={2026}
      />,
    );

    // Dispara busca por contrato com mesmo número 0043/24, mas de ano 2023
    window.dispatchEvent(
      new CustomEvent("contrato:selected", {
        detail: {
          contratoNumero: "0043/24",
          ano: 2023,
          objeto: "Contrato de 2023",
          fromSearch: true,
        },
      }),
    );

    const banner = await screen.findByText(/pertence ao exercício de/i);
    expect(banner).toHaveTextContent("2023");
    expect(banner).not.toHaveTextContent("2024");
  });

  it("abre automaticamente via deep-link (?contratoNumero=2939/24) mesmo quando o ano da tela for divergente", async () => {
    vi.mocked(global.fetch).mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        contrato: {
          contratoServicoId: "ctr-2939-24",
          portalSlug: "porciuncula-rj",
          ano: 2025,
          contratoNumero: "2939/24",
          fornecedorNome: "ENGTEC ENGENHARIA E EMPREITEIRA ITAPERUNA LTDA",
          fornecedorCnpj: "12345678000100",
          objetoDescricao: "Obras de engenharia",
          dataInicio: "2024-06-01",
          vencimentoAtual: "2025-06-01",
          totalEmpenhado: 500000,
          totalLiquidado: 400000,
          totalPago: 350000,
          saldoPendente: 150000,
          percentualPago: 70,
          statusExecucao: "em_execucao",
        },
      }),
    } as unknown as Response);

    window.history.replaceState(
      null,
      "",
      "/porciuncula-rj/licitacoes?contratoNumero=2939%2F24#contratos-servicos-vigentes",
    );

    render(
      <ContratosServicosVigentesSection
        contratos={mockContratos}
        portalSlug="porciuncula-rj"
        ano={2026}
      />,
    );

    const dialog = await screen.findByRole("dialog");
    expect(dialog).toBeInTheDocument();
    expect(screen.getByText("Contrato nº 2939/24")).toBeInTheDocument();
    expect(
      screen.getAllByText("ENGTEC ENGENHARIA E EMPREITEIRA ITAPERUNA LTDA")
        .length,
    ).toBeGreaterThanOrEqual(1);

    // Deve exibir banner informando que o contrato pertence ao exercício de 2025 enquanto a página está em 2026
    const banner = screen.getByText(/pertence ao exercício de/i);
    expect(banner).toHaveTextContent("2025");
    expect(banner).toHaveTextContent("2026");
  });

  it("não renderiza cartões iniciais e expande a linha com detalhe do contrato", () => {
    const { container } = render(
      <ContratosServicosVigentesSection contratos={mockContratos} />,
    );
    expect(
      container.querySelector("article, [data-testid='contrato-card']"),
    ).toBeNull();
    const tbody = container.querySelector("tbody") as HTMLElement;
    expect(within(tbody).queryByText("Ver detalhes")).not.toBeInTheDocument();
    fireEvent.click(
      within(tbody).getAllByRole("button", {
        name: "Expandir detalhes da linha",
      })[0],
    );
    expect(within(tbody).getByText("Ver detalhes")).toBeInTheDocument();
    expect(
      within(tbody).getByText(/do empenhado foi pago/),
    ).toBeInTheDocument();
    expect(
      within(tbody).getByRole("progressbar", {
        name: /percentual do empenhado/i,
      }),
    ).toBeInTheDocument();
  });

  it("clicar na linha expande; clicar no fornecedor abre o modal sem expandir", async () => {
    const { container } = render(
      <ContratosServicosVigentesSection contratos={mockContratos} />,
    );
    const tbody = container.querySelector("tbody") as HTMLElement;
    fireEvent.click(within(tbody).getByText(/Locação de Imóvel/));
    expect(within(tbody).getByText("Ver detalhes")).toBeInTheDocument();
    fireEvent.click(within(tbody).getAllByText(/Locação de Imóvel/)[0]);
    expect(within(tbody).queryByText("Ver detalhes")).not.toBeInTheDocument();

    fireEvent.click(
      within(tbody).getByRole("button", { name: "JUSTINA REGINA R. MONTEIRO" }),
    );
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(within(tbody).queryByText("Ver detalhes")).not.toBeInTheDocument();
  });

  it("mobile: resumo mostra o empenhado (não o pago) e a linha é tocável", () => {
    const { container } = render(
      <ContratosServicosVigentesSection contratos={mockContratos} />,
    );
    const linha = container.querySelector(
      "div[role='button'][aria-expanded]",
    ) as HTMLElement;
    expect(linha).toHaveTextContent("R$ 24.000,00");
    expect(linha).not.toHaveTextContent("R$ 18.000,00");
    fireEvent.click(linha);
    expect(linha).toHaveAttribute("aria-expanded", "true");
  });

  it("painel mostra status e aditamento; inexecutado oculta barra e saldo", () => {
    const { container } = render(
      <ContratosServicosVigentesSection
        contratos={[
          { ...mockContratos[0], valorAditado: 5000 },
          {
            ...mockContratos[1],
            contratoServicoId: "ctr-inex",
            statusExecucao: "inexecutado",
          },
        ]}
        portalSlug="porciuncula-rj"
        ano={2024}
      />,
    );
    const tbody = container.querySelector("tbody") as HTMLElement;
    fireEvent.click(
      within(tbody).getAllByRole("button", {
        name: "Expandir detalhes da linha",
      })[0],
    );
    expect(within(tbody).getByText("Com aditamento")).toBeInTheDocument();
    expect(within(tbody).getAllByText("Em Execução").length).toBeGreaterThan(0);
    expect(within(tbody).getByText("Saldo")).toBeInTheDocument();
    expect(within(tbody).getByRole("progressbar")).toBeInTheDocument();
  });

  it("painel de contrato inexecutado oculta barra de % pago e saldo", () => {
    const { container } = render(
      <ContratosServicosVigentesSection
        contratos={[{ ...mockContratos[0], statusExecucao: "inexecutado" }]}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Não Executados (1)" }));
    const tbody = container.querySelector("tbody") as HTMLElement;
    fireEvent.click(
      within(tbody).getByRole("button", { name: "Expandir detalhes da linha" }),
    );
    expect(within(tbody).getAllByText("Não Executado").length).toBeGreaterThan(
      0,
    );
    expect(within(tbody).queryByRole("progressbar")).not.toBeInTheDocument();
    expect(within(tbody).queryByText("Saldo")).not.toBeInTheDocument();
  });

  it("mobile mostra rótulo Empenhado e selo de status no resumo", () => {
    const { container } = render(
      <ContratosServicosVigentesSection contratos={mockContratos} />,
    );
    const linha = container.querySelector(
      "div[role='button'][aria-expanded]",
    ) as HTMLElement;
    expect(linha).toHaveTextContent("Empenhado");
    expect(linha).toHaveTextContent("Em Execução");
  });

  it("deep link ?contratoNumero= leva à página da linha e a expande", () => {
    window.history.replaceState(
      null,
      "",
      "/porciuncula-rj/licitacoes?contratoNumero=0012%2F24",
    );
    const muitos: ContratoServicoVigente[] = Array.from(
      { length: 12 },
      (_, i) => ({
        ...mockContratos[0],
        contratoServicoId: `ctr-m-${i}`,
        contratoNumero: `${String(i + 1).padStart(4, "0")}/24`,
        fornecedorNome: `Fornecedor ${i + 1}`,
      }),
    );
    const { container } = render(
      <ContratosServicosVigentesSection
        contratos={muitos}
        portalSlug="porciuncula-rj"
        ano={2024}
      />,
    );
    const tbody = container.querySelector("tbody") as HTMLElement;
    expect(within(tbody).getByText("Fornecedor 12")).toBeInTheDocument();
    expect(
      within(tbody).getByRole("button", { name: "Recolher detalhes da linha" }),
    ).toBeInTheDocument();
  });
});
