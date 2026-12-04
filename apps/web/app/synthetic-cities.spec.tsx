import { fireEvent, render, screen } from "@testing-library/react";
import type { PortalConfig } from "@transparencia/db";
import { getAllPortais } from "@transparencia/db";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MobileNavProvider } from "@/components/mobile-nav-context";
import { SidebarWrapper } from "./components/sidebar-wrapper";
import { MunicipalLandingClient } from "./municipal-landing-client";

// As cidades vêm só do cadastro (`getAllPortais`): a lista inteira é sintética, sem nome de município real.
let currentPathname = "/";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => currentPathname,
  useSearchParams: () => new URLSearchParams(""),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("@bprogress/core", () => ({
  BProgress: { start: vi.fn(), done: vi.fn() },
}));

vi.mock("posthog-js", () => ({ default: { capture: vi.fn() } }));

vi.mock("nuqs", () => ({
  parseAsString: {
    withDefault: () => ({ withOptions: (options: object) => options }),
    withOptions: (options: object) => options,
  },
  useQueryState: () => [null, vi.fn()],
}));

vi.mock("next/og", () => ({
  ImageResponse: class MockImageResponse {
    jsx: unknown;
    constructor(jsx: unknown) {
      this.jsx = jsx;
    }
  },
}));

vi.mock("@/posthog-server", () => ({
  getPostHogServer: vi.fn(() => ({ captureException: vi.fn() })),
}));

vi.mock("@transparencia/db", () => ({
  getAllPortais: vi.fn(),
}));

const longName = "Município Sintético de Nome Muito Comprido Para a Lista";

const syntheticPortais = Array.from({ length: 13 }, (_, index) => {
  const number = String(index + 1).padStart(2, "0");
  return {
    portalSlug: `cidade-sintetica-${number}-zz`,
    displayName:
      index === 0
        ? `Prefeitura de ${longName}`
        : `Prefeitura de Cidade Sintética ${number}`,
    uf: "ZZ",
    brasaoAsset: "",
    brasaoFonteUrl: "",
    slugsLegados: [],
    anoInicial: 2000 + index,
    semProvedorMunicipal: true,
    highlights: [],
  } as unknown as PortalConfig;
});

describe("cidades cadastradas aparecem sem lista fixa", () => {
  beforeEach(() => {
    currentPathname = "/";
    vi.mocked(getAllPortais).mockResolvedValue(syntheticPortais);
  });

  it("home: lista todas as cidades do cadastro, inclusive de nome comprido", () => {
    render(<MunicipalLandingClient portais={syntheticPortais} />);

    expect(screen.getByText(new RegExp(longName))).toBeInTheDocument();
    for (const portal of syntheticPortais.slice(1)) {
      const name = portal.displayName.replace(/^Prefeitura de\s+/, "");
      expect(screen.getByText(new RegExp(name))).toBeInTheDocument();
    }
  });

  it("home: sem cidade cadastrada não assume nenhuma prefeitura", () => {
    render(<MunicipalLandingClient portais={[]} />);

    expect(screen.queryByText(/Cidade Sintética/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Prefeitura de/)).not.toBeInTheDocument();
  });

  it("OpenGraph da home: o card recebe todas as cidades do cadastro", async () => {
    const { default: generateImage } = await import("./opengraph-image");

    const response = (await generateImage()) as unknown as {
      jsx: { props: { cities: { slug: string; name: string }[] } };
    };

    expect(response.jsx.props.cities.map((city) => city.slug)).toEqual(
      syntheticPortais.map((portal) => portal.portalSlug),
    );
    expect(response.jsx.props.cities[1].name).toBe("Cidade Sintética 02");
  });

  it("sidebar: o seletor de município oferece todas as cidades e marca a da rota", () => {
    currentPathname = "/cidade-sintetica-07-zz/saude";

    render(
      <MobileNavProvider>
        <SidebarWrapper
          portalName="Cidade Sintética 07"
          portalSlug="cidade-sintetica-07-zz"
          portais={syntheticPortais}
        />
      </MobileNavProvider>,
    );

    fireEvent.click(
      screen.getAllByRole("button", { name: /selecionar município/i })[0],
    );
    // Sem região no cadastro, todas caem em "Outras cidades", aberta por conter a cidade da rota.
    expect(
      screen.getAllByRole("button", { name: /Cidade Sintética/ }).length,
    ).toBeGreaterThan(0);
    expect(screen.getByText("Cidade atual")).toBeInTheDocument();
  });
});
