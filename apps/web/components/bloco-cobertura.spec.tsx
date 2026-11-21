import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BlocoCobertura } from "./bloco-cobertura";

const lacunas = [
  {
    secao: "contratos_licitacoes",
    nivel: "parcial" as const,
    descricao: "Contratos e licitações.",
    semPortalMunicipal: false,
  },
  {
    secao: "obras",
    nivel: "sem_dado_na_fonte" as const,
    descricao: "Obras.",
    semPortalMunicipal: false,
  },
];

describe("BlocoCobertura", () => {
  it("linka só a linha de contratos e licitações para a página da seção", () => {
    render(
      <BlocoCobertura
        lacunas={lacunas}
        hrefContratosLicitacoes="/cidade/licitacoes"
      />,
    );
    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute("href", "/cidade/licitacoes");
  });

  it("sem destino, nenhuma linha linka", () => {
    render(<BlocoCobertura lacunas={lacunas} />);
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("linka a linha de emendas só quando há destino", () => {
    const comEmendas = [
      ...lacunas,
      {
        secao: "emendas",
        nivel: "parcial" as const,
        descricao: "Emendas.",
        semPortalMunicipal: true,
      },
    ];
    const { rerender } = render(<BlocoCobertura lacunas={comEmendas} />);
    expect(screen.queryByRole("link")).toBeNull();
    rerender(
      <BlocoCobertura lacunas={comEmendas} hrefEmendas="/cidade/emendas" />,
    );
    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute("href", "/cidade/emendas");
  });
});
