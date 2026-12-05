import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Sidebar } from "../sidebar";

describe("Sidebar Component", () => {
  it("cidade sem provedor municipal marca Receitas e Despesas com 'em breve'", () => {
    render(
      <Sidebar
        portalSlug="cidade_sem_provedor"
        currentPathname="/cidade_sem_provedor"
        semProvedorMunicipal
      />,
    );
    expect(screen.getByRole("link", { name: /Receitas/ })).toHaveTextContent(
      "em breve",
    );
    expect(
      screen.getByRole("link", { name: /Despesas Detalhadas/ }),
    ).toHaveTextContent("em breve");
    expect(
      screen.getByRole("link", { name: /Execução Orçamentária/ }),
    ).not.toHaveTextContent("em breve");
  });

  it("cidade com provedor municipal não mostra 'em breve'", () => {
    render(
      <Sidebar portalSlug="porciuncula-rj" currentPathname="/porciuncula-rj" />,
    );
    expect(screen.queryByText("em breve")).toBeNull();
  });

  it("renderiza itens de navegacao como <a href> por padrao", () => {
    render(
      <Sidebar
        portalSlug="porciuncula-rj"
        currentPathname="/porciuncula-rj/radar"
      />,
    );
    const radar = screen.getByRole("link", { name: /Radar Cívico/ });
    expect(radar.tagName).toBe("A");
    expect(radar).toHaveAttribute("href");
  });

  it("usa o componente de link injetado", () => {
    render(
      <Sidebar
        portalSlug="porciuncula-rj"
        currentPathname="/porciuncula-rj"
        linkComponent={({ href, className, children }) => (
          <a href={href} className={className} data-injetado="sim">
            {children}
          </a>
        )}
      />,
    );
    expect(screen.getByRole("link", { name: /Radar Cívico/ })).toHaveAttribute(
      "data-injetado",
      "sim",
    );
  });

  beforeEach(() => {
    document.documentElement.classList.remove("dark");
    localStorage.clear();
  });

  it("exibe badge com contagem e pulso suave ao lado de Radar Cívico quando radarAlertCount > 0", () => {
    render(
      <Sidebar
        currentPathname="/porciuncula-rj"
        portalName="Porciúncula"
        portalSlug="porciuncula-rj"
        radarAlertCount={3}
      />,
    );

    const badge = screen.getByLabelText("3 alertas críticos apurados");
    expect(badge).toBeInTheDocument();
    expect(badge).toHaveTextContent("3");

    // Valida respeito à acessibilidade (motion-safe e motion-reduce)
    const dot = badge.querySelector('[aria-hidden="true"]');
    expect(dot).toBeInTheDocument();
    expect(dot).toHaveClass("motion-safe:animate-pulse");
    expect(dot).toHaveClass("motion-reduce:animate-none");
  });

  it("não exibe badge quando radarAlertCount for 0", () => {
    render(
      <Sidebar
        currentPathname="/porciuncula-rj"
        portalName="Porciúncula"
        portalSlug="porciuncula-rj"
        radarAlertCount={0}
      />,
    );

    expect(
      screen.queryByLabelText(/alertas críticos apurados/i),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("não exibe badge quando radarAlertCount for indefinido", () => {
    render(
      <Sidebar
        portalName="Porciúncula"
        portalSlug="porciuncula-rj"
        currentPathname="/porciuncula-rj"
      />,
    );

    expect(
      screen.queryByLabelText(/alertas críticos apurados/i),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("renderiza o item de navegação Radar Cívico", () => {
    render(
      <Sidebar
        currentPathname="/porciuncula-rj"
        portalName="Porciúncula"
        portalSlug="porciuncula-rj"
        radarAlertCount={5}
      />,
    );

    expect(screen.getByText("Radar Cívico")).toBeInTheDocument();
  });

  it("renderiza o item solto Farmácia SUS logo abaixo de Radar Cívico", () => {
    render(
      <Sidebar
        portalName="Porciúncula"
        portalSlug="porciuncula-rj"
        currentPathname="/porciuncula-rj"
      />,
    );

    const farmacia = screen.getByRole("link", { name: /^Farmácia SUS$/ });
    expect(farmacia).toHaveAttribute(
      "href",
      expect.stringContaining("/porciuncula-rj/farmacia"),
    );
    const radar = screen.getByRole("link", { name: /Radar Cívico/ });
    expect(
      radar.compareDocumentPosition(farmacia) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(radar.nextElementSibling).toBe(farmacia);
  });

  it("renderiza o item de navegação Obras Públicas", () => {
    render(
      <Sidebar
        portalName="Porciúncula"
        portalSlug="porciuncula-rj"
        currentPathname="/porciuncula-rj"
      />,
    );

    const obrasLink = screen.getByRole("link", { name: /Obras Públicas/i });
    expect(obrasLink).toBeInTheDocument();
    expect(obrasLink).toHaveAttribute(
      "href",
      expect.stringContaining("/porciuncula-rj/obras"),
    );
  });

  it("usa borda de tokens, sem fundo próprio no desktop, e marca o item ativo com filete", () => {
    render(
      <Sidebar
        portalName="Porciúncula"
        portalSlug="porciuncula-rj"
        currentPathname="/porciuncula-rj"
      />,
    );

    const aside = screen.getByRole("complementary");
    expect(aside).toHaveClass("border-r", "border-line");
    expect(aside).not.toHaveClass("bg-white");

    const ativo = screen.getByRole("link", { name: /Visão geral/i });
    expect(ativo).toHaveClass("border-l-2", "border-ink", "font-semibold");
  });

  it("drawer mobile fechado fica invisível (fora da tela e fora do foco) e visível no desktop", () => {
    render(
      <Sidebar
        portalName="Porciúncula"
        portalSlug="porciuncula-rj"
        currentPathname="/porciuncula-rj"
      />,
    );

    const aside = screen.getByRole("complementary");
    expect(aside).toHaveClass("-translate-x-full", "invisible", "md:visible");
  });

  it("rodapé tem compartilhar e alternador de tema, sem slots de push/pwa", () => {
    render(
      <Sidebar
        portalName="Porciúncula"
        portalSlug="porciuncula-rj"
        currentPathname="/porciuncula-rj"
      />,
    );

    expect(
      screen.getByRole("button", { name: "Claro", pressed: true }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Escuro", pressed: false }),
    ).toBeInTheDocument();
  });

  it("renderiza o item de previdência com a sigla correspondente quando habilitado", () => {
    render(
      <Sidebar
        currentPathname="/porciuncula-rj"
        portalName="Natividade"
        portalSlug="natividade-rj"
        previdencia={{
          habilitado: true,
          sigla: "NATPREVI",
          nome: "Instituto de Previdência de Natividade - NATPREVI",
        }}
      />,
    );

    const prevLink = screen.getByRole("link", { name: /NATPREVI/i });
    expect(prevLink).toBeInTheDocument();
    expect(prevLink).toHaveAttribute(
      "href",
      expect.stringContaining("/natividade-rj/previdencia"),
    );
  });

  it("oculta o item de previdência quando previdencia.habilitado for false", () => {
    render(
      <Sidebar
        currentPathname="/porciuncula-rj"
        portalName="Município Sem RPPS"
        portalSlug="sem_rpps"
        previdencia={{
          habilitado: false,
          sigla: "INSS",
        }}
      />,
    );

    expect(
      screen.queryByRole("link", { name: /INSS/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /previdência/i }),
    ).not.toBeInTheDocument();
  });

  it("renderiza o seletor de municípios e dispara onPortalChange ao selecionar novo portal", () => {
    const onPortalChange = vi.fn();
    const mockPortais = [
      {
        portalSlug: "porciuncula-rj",
        displayName: "Porciúncula",
        uf: "RJ",
      },
      {
        portalSlug: "natividade-rj",
        displayName: "Natividade",
        uf: "RJ",
      },
      {
        portalSlug: "sao_fidelis_prefeitura",
        displayName: "São Fidélis",
        uf: "RJ",
      },
    ];

    render(
      <Sidebar
        currentPathname="/porciuncula-rj"
        portalName="Porciúncula"
        portalSlug="porciuncula-rj"
        portais={mockPortais}
        onPortalChange={onPortalChange}
      />,
    );

    const gatilhos = screen.getAllByRole("button", {
      name: /selecionar município/i,
    });
    expect(gatilhos.length).toBeGreaterThan(0);
    expect(document.querySelector("select#portal-select-desktop")).toBeNull();

    fireEvent.click(gatilhos[0]);
    fireEvent.click(screen.getByRole("button", { name: /natividade/i }));

    expect(onPortalChange).toHaveBeenCalledWith("natividade-rj");
  });

  it("renderiza os botões de compartilhamento no cabeçalho mobile e no rodapé do sidebar", () => {
    render(
      <Sidebar
        portalName="Porciúncula"
        portalSlug="porciuncula-rj"
        currentPathname="/porciuncula-rj"
      />,
    );

    const mobileShare = screen.getByRole("button", {
      name: "Compartilhar página",
    });
    expect(mobileShare).toBeInTheDocument();

    const desktopShare = screen.getByRole("button", {
      name: "Compartilhar página atual",
    });
    expect(desktopShare).toBeInTheDocument();
  });

  it("permite customização via mobileShareSlot e desktopShareSlot", () => {
    render(
      <Sidebar
        currentPathname="/porciuncula-rj"
        portalName="Porciúncula"
        portalSlug="porciuncula-rj"
        mobileShareSlot={<button type="button">Custom Mobile Share</button>}
        desktopShareSlot={<button type="button">Custom Desktop Share</button>}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Custom Mobile Share" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Custom Desktop Share" }),
    ).toBeInTheDocument();
  });

  it("dispara callback onShare ao clicar no botão de compartilhamento móvel", async () => {
    const onShare = vi.fn();
    const originalNavigator = window.navigator;
    Object.defineProperty(window, "navigator", {
      value: {
        ...originalNavigator,
        clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
      },
      writable: true,
      configurable: true,
    });

    try {
      render(
        <Sidebar
          currentPathname="/porciuncula-rj"
          portalName="Porciúncula"
          portalSlug="porciuncula-rj"
          onShare={onShare}
        />,
      );

      const mobileShare = screen.getByRole("button", {
        name: "Compartilhar página",
      });
      fireEvent.click(mobileShare);

      await waitFor(() => {
        expect(onShare).toHaveBeenCalled();
      });
    } finally {
      Object.defineProperty(window, "navigator", {
        value: originalNavigator,
        writable: true,
        configurable: true,
      });
    }
  });

  it("renderiza o item de navegação Educação no grupo de temas canônicos", () => {
    render(
      <Sidebar
        portalName="Porciúncula"
        portalSlug="porciuncula-rj"
        currentPathname="/porciuncula-rj"
      />,
    );

    const educacaoLink = screen.getByRole("link", { name: /educação/i });
    expect(educacaoLink).toBeInTheDocument();
    expect(educacaoLink).toHaveAttribute(
      "href",
      expect.stringContaining("/porciuncula-rj/educacao"),
    );
  });

  it("posiciona Temas antes de Administrativo", () => {
    render(<Sidebar portalName="Portal" portalSlug="portal_teste" />);
    const temas = screen.getAllByText("Temas")[0];
    const administrativo = screen.getAllByText("Administrativo")[0];
    expect(
      temas.compareDocumentPosition(administrativo) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("não marca nenhum item como ativo sem currentPathname", () => {
    render(<Sidebar portalName="Portal" portalSlug="portal_teste" />);
    const visaoGeral = screen.getByRole("link", { name: /Visão geral/i });
    expect(visaoGeral).not.toHaveClass("border-ink");
  });

  it("drawer móvel desliza (transform) sempre e em md só anima a largura", () => {
    const { container } = render(
      <Sidebar portalName="Portal" portalSlug="portal_teste" />,
    );
    const aside = container.querySelector("aside");
    expect(aside).toHaveClass(
      "transition-[translate,visibility]",
      "md:transition-[width]",
    );
    expect(aside).not.toHaveClass("motion-reduce:transition-none");
  });

  it("recolhido, mostra o tooltip do design system em vez do title nativo", async () => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: true });
    render(<Sidebar portalName="Portal" portalSlug="portal_teste" />);
    fireEvent.click(
      screen.getByRole("button", { name: "Recolher menu lateral" }),
    );

    // O layout só de ícones entra no fim da animação de largura.
    const link = screen.getByRole("link", { name: "Visão geral" });
    await waitFor(() => expect(link).toHaveAttribute("aria-label"));
    expect(link).not.toHaveAttribute("title");
    fireEvent.pointerOver(link);
    expect(screen.getByRole("tooltip")).toHaveTextContent("Visão geral");
  });

  it("exibe o nome da marca no topo do sidebar e da topbar mobile", () => {
    render(<Sidebar portalSlug="porciuncula-rj" brandName="MarcaX" />);

    expect(screen.getAllByText("MarcaX")).toHaveLength(2);
  });

  it("mostra o nome da cidade e o estado nas opções do seletor de municípios", () => {
    render(
      <Sidebar
        portalSlug="porciuncula-rj"
        portalName="Porciúncula"
        onPortalChange={vi.fn()}
        portais={[
          {
            portalSlug: "porciuncula-rj",
            displayName: "Prefeitura Municipal de Porciúncula",
            uf: "RJ",
          },
          {
            portalSlug: "sao_fidelis_prefeitura",
            displayName: "Prefeitura de São Fidélis",
            uf: "RJ",
          },
          {
            portalSlug: "natividade-rj",
            displayName: "Natividade",
            uf: "RJ",
          },
        ]}
      />,
    );

    fireEvent.click(
      screen.getAllByRole("button", { name: /selecionar município/i })[0],
    );
    const opcoes = screen
      .getAllByRole("button")
      .map((botao) => botao.textContent ?? "");
    expect(opcoes.some((t) => t.startsWith("São Fidélis"))).toBe(true);
    expect(opcoes.some((t) => t.startsWith("Natividade"))).toBe(true);
    expect(opcoes.some((t) => t.includes("Prefeitura"))).toBe(false);
    expect(screen.getByText("Cidade atual")).toBeInTheDocument();
  });
});
