import { fireEvent, render, screen } from "@testing-library/react";
import type { PortalConfig } from "@transparencia/db";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MunicipalLandingClient } from "./municipal-landing-client";

const mockBProgressStart = vi.fn();
vi.mock("@bprogress/core", () => ({
  BProgress: {
    start: () => mockBProgressStart(),
  },
}));

const mockPush = vi.fn();
let currentPathname = "/";
const mockSearchParams = new URLSearchParams("select=true");

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
  }),
  usePathname: () => currentPathname,
  useSearchParams: () => mockSearchParams,
}));

vi.mock("posthog-js", () => ({
  default: {
    capture: vi.fn(),
  },
}));

const mockPortais: PortalConfig[] = [
  {
    portalSlug: "porciuncula-rj",
    displayName: "Porciúncula",
    uf: "RJ",
    isDefault: true,
    ibgeCode: "3304106",
  } as unknown as PortalConfig,
  {
    portalSlug: "natividade-rj",
    displayName: "Natividade",
    uf: "RJ",
    isDefault: false,
    ibgeCode: "3303108",
  } as unknown as PortalConfig,
];

describe("MunicipalLandingClient", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    currentPathname = "/";
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("renderiza a lista de municípios e dispara BProgress.start ao selecionar um portal", () => {
    render(<MunicipalLandingClient portais={mockPortais} />);

    expect(screen.getByText("Porciúncula")).toBeInTheDocument();
    expect(screen.getByText("Natividade")).toBeInTheDocument();

    const natividadeLink = screen.getByRole("link", {
      name: /Natividade/i,
    });
    fireEvent.click(natividadeLink);

    expect(mockBProgressStart).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith("/natividade-rj");
  });

  it("mostra a população abaixo do nome só das cidades que têm o dado", () => {
    const comPopulacao = [
      {
        ...mockPortais[0],
        populacaoResidente: 179142,
        anoPopulacaoReferencia: 2025,
      },
      mockPortais[1],
    ] as PortalConfig[];
    render(<MunicipalLandingClient portais={comPopulacao} />);
    expect(screen.getByText("179.142 habitantes")).toBeInTheDocument();
    expect(screen.getAllByText(/habitantes/)).toHaveLength(1);
  });

  it("não dispara BProgress.start nem router.push se já estiver no mesmo portal", () => {
    currentPathname = "/porciuncula-rj";
    render(<MunicipalLandingClient portais={mockPortais} />);

    const porciunculaLink = screen.getByRole("link", {
      name: /Porciúncula/i,
    });
    fireEvent.click(porciunculaLink);

    expect(mockBProgressStart).not.toHaveBeenCalled();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("a partir de 5 cidades pergunta a cidade, agrupa por região e navega pelo link", () => {
    const muitas = Array.from({ length: 6 }, (_, n) => ({
      portalSlug: `cidade-${n}-zz`,
      displayName: `Prefeitura de Cidade ${n}`,
      uf: "ZZ",
      regiao: n < 4 ? "Região A" : "Região B",
    })) as unknown as PortalConfig[];
    render(<MunicipalLandingClient portais={muitas} />);

    expect(
      screen.getByRole("heading", { level: 1, name: "Qual é a sua cidade?" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Estado" })).toBeInTheDocument();
    expect(screen.getByText(/Região A/)).toBeInTheDocument();
    expect(screen.getByText(/Região B/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("link", { name: "Cidade 5" }));
    expect(mockPush).toHaveBeenCalledWith("/cidade-5-zz");
  });
});
