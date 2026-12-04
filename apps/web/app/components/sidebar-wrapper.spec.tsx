import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useQueryState } from "nuqs";
import posthog from "posthog-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MobileNavProvider } from "@/components/mobile-nav-context";
import { SidebarWrapper } from "./sidebar-wrapper";

const mockPush = vi.fn();
let currentPathname = "/porciuncula-rj";
let currentSearchParams = new URLSearchParams("");

vi.mock("next/navigation", () => ({
  usePathname: () => currentPathname,
  useRouter: () => ({
    push: mockPush,
  }),
  useSearchParams: () => currentSearchParams,
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...resto
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} data-next-link="true" {...resto}>
      {children}
    </a>
  ),
}));

const mockBProgressStart = vi.fn();
vi.mock("@bprogress/core", () => ({
  BProgress: {
    start: () => mockBProgressStart(),
    done: vi.fn(),
  },
}));

vi.mock("posthog-js", () => ({
  default: {
    capture: vi.fn(),
  },
}));

vi.mock("nuqs", () => ({
  parseAsString: {
    withDefault: () => ({
      withOptions: (options: object) => options,
    }),
    withOptions: (options: object) => options,
  },
  useQueryState: vi.fn(),
}));

const mockUseQueryState = vi.mocked(useQueryState);

describe("SidebarWrapper Component", () => {
  const originalNavigator = window.navigator;

  beforeEach(() => {
    vi.clearAllMocks();
    currentPathname = "/porciuncula-rj";
    currentSearchParams = new URLSearchParams("");
  });

  afterEach(() => {
    Object.defineProperty(window, "navigator", {
      value: originalNavigator,
      writable: true,
      configurable: true,
    });
  });

  it("renderiza itens de navegacao e marca a rota ativa conforme o pathname", () => {
    mockUseQueryState.mockImplementation((() => [
      null,
      vi.fn(),
    ]) as unknown as typeof useQueryState);
    currentPathname = "/porciuncula-rj/radar";

    render(
      <MobileNavProvider>
        <SidebarWrapper portalName="Porciúncula" portalSlug="porciuncula-rj" />
      </MobileNavProvider>,
    );

    const radar = screen.getByRole("link", { name: /Radar Cívico/ });
    expect(radar).toHaveAttribute("href");
    expect(radar).toHaveAttribute("data-next-link", "true");
    expect(radar.className).toContain("border-ink");
    const visaoGeral = screen.getByRole("link", { name: /Visão geral/ });
    expect(visaoGeral.className).toContain("border-transparent");
  });

  it("roda a troca de ano e de órgão em transição, para a barra de progresso acompanhar o recarregamento", () => {
    mockUseQueryState.mockImplementation((() => [
      null,
      vi.fn(),
    ]) as unknown as typeof useQueryState);

    render(
      <MobileNavProvider>
        <SidebarWrapper portalName="Porciúncula" portalSlug="porciuncula-rj" />
      </MobileNavProvider>,
    );

    for (const key of ["ano", "entidades"]) {
      expect(mockUseQueryState).toHaveBeenCalledWith(
        key,
        expect.objectContaining({
          shallow: false,
          startTransition: expect.any(Function),
        }),
      );
    }
  });

  it("deve repassar radarAlertCount correspondente ao ano selecionado a partir de radarAlertsCountByYear", () => {
    mockUseQueryState.mockImplementation(((key: string) => {
      if (key === "ano") return ["2024", vi.fn()];
      return [null, vi.fn()];
    }) as unknown as typeof useQueryState);

    const { rerender } = render(
      <MobileNavProvider>
        <SidebarWrapper
          portalName="Porciúncula"
          portalSlug="porciuncula-rj"
          radarAlertsCountByYear={{ 2024: 7, 2026: 0 }}
        />
      </MobileNavProvider>,
    );

    expect(
      screen.getByLabelText("7 alertas críticos apurados"),
    ).toBeInTheDocument();
    expect(screen.getByText("7")).toBeInTheDocument();

    // Troca para 2026 (onde contagem é 0)
    mockUseQueryState.mockImplementation(((key: string) => {
      if (key === "ano") return ["2026", vi.fn()];
      return [null, vi.fn()];
    }) as unknown as typeof useQueryState);

    rerender(
      <MobileNavProvider>
        <SidebarWrapper
          portalName="Porciúncula"
          portalSlug="porciuncula-rj"
          radarAlertsCountByYear={{ 2024: 7, 2026: 0 }}
        />
      </MobileNavProvider>,
    );

    expect(
      screen.queryByLabelText(/alertas críticos apurados/i),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("portal sem contagem do Radar (cidade sem portal municipal): sem selo, nem com ano selecionado", () => {
    mockUseQueryState.mockImplementation(((key: string) => {
      if (key === "ano") return ["2024", vi.fn()];
      return [null, vi.fn()];
    }) as unknown as typeof useQueryState);

    render(
      <MobileNavProvider>
        <SidebarWrapper
          portalName="Cidade"
          portalSlug="cidade-sem-provedor"
          radarAlertsByPortal={{ "cidade-sem-provedor": {} }}
        />
      </MobileNavProvider>,
    );

    expect(
      screen.queryByLabelText(/alertas críticos apurados/i),
    ).not.toBeInTheDocument();
  });

  it("deve utilizar radarAlertCount diretamente quando radarAlertsCountByYear não for informado", () => {
    mockUseQueryState.mockImplementation(((key: string) => {
      if (key === "ano") return ["2024", vi.fn()];
      return [null, vi.fn()];
    }) as unknown as typeof useQueryState);

    render(
      <MobileNavProvider>
        <SidebarWrapper
          portalName="Porciúncula"
          portalSlug="porciuncula-rj"
          radarAlertCount={2}
        />
      </MobileNavProvider>,
    );

    expect(
      screen.getByLabelText("2 alertas críticos apurados"),
    ).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
  });

  it("deve navegar para novo portal preservando sub-rota e query ano (sem entidades) e registrar evento no posthog", () => {
    currentPathname = "/porciuncula-rj/receitas";
    currentSearchParams = new URLSearchParams("ano=2024&entidades=1,2");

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
        portalSlug: "bom_jesus_itabapoana_prefeitura",
        displayName: "Bom Jesus do Itabapoana",
        uf: "RJ",
      },
      {
        portalSlug: "sao_fidelis_prefeitura",
        displayName: "São Fidélis",
        uf: "RJ",
      },
    ];

    render(
      <MobileNavProvider>
        <SidebarWrapper
          portalName="Porciúncula"
          portalSlug="porciuncula-rj"
          portais={mockPortais}
        />
      </MobileNavProvider>,
    );

    const gatilhos = screen.getAllByRole("button", {
      name: /selecionar município/i,
    });
    expect(gatilhos.length).toBeGreaterThan(0);

    fireEvent.click(gatilhos[0]);
    fireEvent.click(screen.getByRole("button", { name: /^Natividade/ }));

    expect(mockPush).toHaveBeenCalledWith("/natividade-rj/receitas?ano=2024");
    expect(window.localStorage.getItem("preferred_portal")).toBe(
      "natividade-rj",
    );
    expect(posthog.capture).toHaveBeenCalledWith("portal_changed", {
      from_portal: "porciuncula-rj",
      to_portal: "natividade-rj",
    });
  });

  it("deve permitir alternar de volta de um município secundário para Porciúncula", () => {
    mockPush.mockClear();
    currentPathname = "/natividade-rj/licitacoes";
    currentSearchParams = new URLSearchParams("ano=2025");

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
    ];

    render(
      <MobileNavProvider>
        <SidebarWrapper
          portalName="Porciúncula"
          portalSlug="porciuncula-rj"
          portais={mockPortais}
        />
      </MobileNavProvider>,
    );

    fireEvent.click(
      screen.getAllByRole("button", { name: /selecionar município/i })[0],
    );
    fireEvent.click(screen.getByRole("button", { name: /^Porciúncula/ }));

    expect(mockPush).toHaveBeenCalledWith(
      "/porciuncula-rj/licitacoes?ano=2025",
    );
    expect(mockBProgressStart).toHaveBeenCalled();
    expect(posthog.capture).toHaveBeenCalledWith("portal_changed", {
      from_portal: "natividade-rj",
      to_portal: "porciuncula-rj",
    });
  });

  it("não deve disparar BProgress.start nem router.push ao selecionar o mesmo portal já ativo", () => {
    mockPush.mockClear();
    mockBProgressStart.mockClear();
    currentPathname = "/porciuncula-rj/receitas";
    currentSearchParams = new URLSearchParams("ano=2024");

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
    ];

    render(
      <MobileNavProvider>
        <SidebarWrapper
          portalName="Porciúncula"
          portalSlug="porciuncula-rj"
          portais={mockPortais}
        />
      </MobileNavProvider>,
    );

    fireEvent.click(
      screen.getAllByRole("button", { name: /selecionar município/i })[0],
    );
    fireEvent.click(screen.getByRole("button", { name: /^Porciúncula/ }));

    expect(mockPush).not.toHaveBeenCalled();
    expect(mockBProgressStart).not.toHaveBeenCalled();
  });

  it("deve navegar para a raiz do portal ao alternar estando em página estática /termos", () => {
    mockPush.mockClear();
    currentPathname = "/termos";
    currentSearchParams = new URLSearchParams("");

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
    ];

    render(
      <MobileNavProvider>
        <SidebarWrapper
          portalName="Porciúncula"
          portalSlug="porciuncula-rj"
          portais={mockPortais}
        />
      </MobileNavProvider>,
    );

    fireEvent.click(
      screen.getAllByRole("button", { name: /selecionar município/i })[0],
    );
    fireEvent.click(screen.getByRole("button", { name: /^Natividade/ }));

    expect(mockPush).toHaveBeenCalledWith("/natividade-rj");
  });

  it("não deve navegar se o portal selecionado for o mesmo atual", () => {
    mockPush.mockClear();
    currentPathname = "/porciuncula-rj";

    render(
      <MobileNavProvider>
        <SidebarWrapper
          portalName="Porciúncula"
          portalSlug="porciuncula-rj"
          portais={[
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
          ]}
        />
      </MobileNavProvider>,
    );

    fireEvent.click(
      screen.getAllByRole("button", { name: /selecionar município/i })[0],
    );
    fireEvent.click(screen.getByRole("button", { name: /^Porciúncula/ }));

    expect(mockPush).not.toHaveBeenCalled();
  });

  it("não deve renderizar a sidebar quando estiver na página raiz ('/')", () => {
    currentPathname = "/";

    const { container } = render(
      <MobileNavProvider>
        <SidebarWrapper portalName="Porciúncula" portalSlug="porciuncula-rj" />
      </MobileNavProvider>,
    );

    expect(container.firstChild).toBeNull();
  });

  it("deve disparar evento de telemetria page_shared no PostHog ao compartilhar", async () => {
    const mockClipboardWrite = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(window, "navigator", {
      value: {
        clipboard: { writeText: mockClipboardWrite },
      },
      writable: true,
      configurable: true,
    });

    render(
      <MobileNavProvider>
        <SidebarWrapper portalName="Porciúncula" portalSlug="porciuncula-rj" />
      </MobileNavProvider>,
    );

    const shareButton = screen.getByRole("button", {
      name: "Compartilhar página atual",
    });
    fireEvent.click(shareButton);

    await waitFor(() => {
      expect(posthog.capture).toHaveBeenCalledWith(
        "page_shared",
        expect.objectContaining({
          portal_slug: "porciuncula-rj",
          method: "clipboard",
        }),
      );
    });
  });

  it("deve disparar evento de telemetria ao compartilhar através do botão móvel", async () => {
    const mockClipboardWrite = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(window, "navigator", {
      value: {
        clipboard: { writeText: mockClipboardWrite },
      },
      writable: true,
      configurable: true,
    });

    render(
      <MobileNavProvider>
        <SidebarWrapper portalName="Porciúncula" portalSlug="porciuncula-rj" />
      </MobileNavProvider>,
    );

    const mobileShareButton = screen.getByRole("button", {
      name: "Compartilhar página",
    });
    fireEvent.click(mobileShareButton);

    await waitFor(() => {
      expect(posthog.capture).toHaveBeenCalledWith(
        "page_shared",
        expect.objectContaining({
          portal_slug: "porciuncula-rj",
          method: "clipboard",
        }),
      );
    });
  });

  it("recolhe a sidebar em faixa de ícones, sem filtros e sem rodapé, e expande de novo", async () => {
    mockUseQueryState.mockImplementation((() => [
      null,
      vi.fn(),
    ]) as unknown as typeof useQueryState);
    currentPathname = "/porciuncula-rj/radar";

    const { container } = render(
      <MobileNavProvider>
        <SidebarWrapper portalName="Porciúncula" portalSlug="porciuncula-rj" />
      </MobileNavProvider>,
    );
    const aside = container.querySelector("aside") as HTMLElement;
    expect(aside.className).toContain("md:w-[266px]");

    fireEvent.click(
      screen.getByRole("button", { name: "Recolher menu lateral" }),
    );

    expect(aside.className).toContain("md:w-14");
    // O layout só de ícones entra no fim da animação de largura; o nome vai para
    // o aria-label e o tooltip do design system substitui o title nativo.
    const radar = screen.getByRole("link", { name: "Radar Cívico" });
    await waitFor(() =>
      expect(radar).toHaveAttribute("aria-label", "Radar Cívico"),
    );
    expect(radar).not.toHaveAttribute("title");
    expect(radar.className).toContain("border-ink");
    for (const nome of ["Visão geral", "Farmácia SUS"]) {
      const link = screen.getByRole("link", { name: nome });
      expect(link).toHaveAttribute("aria-label", nome);
      expect(link).not.toHaveAttribute("title");
    }
    expect(screen.getByText("Filtros").closest("div")?.className).toContain(
      "md:hidden",
    );
    expect(
      screen.getByText("Compartilhar página").closest("div.space-y-2")
        ?.className,
    ).toContain("md:hidden");

    fireEvent.click(
      screen.getByRole("button", { name: "Expandir menu lateral" }),
    );
    expect(aside.className).toContain("md:w-[266px]");
  });
});
