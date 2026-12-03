import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LicitacaoDetalheModal } from "./licitacao-detalhe-modal";

const base = {
  isOpen: true,
  onClose: vi.fn(),
  title: "Processo 1/2031",
  metadados: [{ rotulo: "Modalidade", valor: "Pregão" }],
  objeto: "Compra de material",
};

describe("LicitacaoDetalheModal", () => {
  it("mostra faixa, objeto integral e cartões; filhos entram no lugar dos itens", () => {
    render(
      <LicitacaoDetalheModal
        {...base}
        cartoes={{
          valorEstimado: "R$ 100,00",
          valorHomologado: "R$ 80,00",
          economia: { valor: 20, percentual: 20 },
        }}
      >
        <p>bloco de itens</p>
      </LicitacaoDetalheModal>,
    );
    expect(screen.getByText("Processo 1/2031")).toBeInTheDocument();
    expect(screen.getByText("Compra de material")).toBeInTheDocument();
    expect(screen.getByText("Economia Obtida")).toBeInTheDocument();
    expect(screen.getByText("bloco de itens")).toBeInTheDocument();
  });

  it("licitação derivada dos empenhos mostra empenhado, liquidado e pago, sem estimado nem homologado", () => {
    render(
      <LicitacaoDetalheModal
        {...base}
        cartoes={{ valorEstimado: null, valorHomologado: null, economia: null }}
        valoresEmpenhados={{
          valorEmpenhado: 143721.96,
          valorLiquidado: 96200,
          valorPago: 0,
        }}
      />,
    );
    expect(screen.getByText("Empenhado")).toBeInTheDocument();
    expect(screen.getByText("Liquidado")).toBeInTheDocument();
    expect(screen.getByText("Pago")).toBeInTheDocument();
    expect(screen.queryByText("Valor Homologado")).toBeNull();
    expect(screen.queryByText("Valor Estimado")).toBeNull();
    expect(screen.queryByText(/homologado/i)).toBeNull();
  });

  it("sem economia vinda da camada de dados: só dois cartões, sem buraco", () => {
    render(
      <LicitacaoDetalheModal
        {...base}
        cartoes={{
          valorEstimado: "R$ 100,00",
          valorHomologado: "—",
          economia: null,
          economiaSituacao: "nao_informado",
        }}
      />,
    );
    expect(screen.queryByText("Economia Obtida")).toBeNull();
    expect(
      screen.getByText("Valor Homologado").closest("div")?.parentElement,
    ).toHaveClass("sm:grid-cols-2");
  });

  it.each([
    ["sem_contratacao_registrada", "Sem contratação registrada"],
    ["acima_do_estimado", "Acima do valor estimado"],
  ] as const)(
    "situação %s mostra a frase, sem valor negativo",
    (situacao, frase) => {
      render(
        <LicitacaoDetalheModal
          {...base}
          cartoes={{
            valorEstimado: "R$ 10,00",
            valorHomologado: "R$ 15,00",
            economia: null,
            economiaSituacao: situacao,
          }}
        />,
      );
      expect(screen.getByText(frase)).toBeInTheDocument();
      expect(screen.queryByText(/-R\$|\(-/)).toBeNull();
    },
  );

  it("sem economia mostra R$ 0 (0%) com a explicação, e não R$ 0,00", () => {
    render(
      <LicitacaoDetalheModal
        {...base}
        cartoes={{
          valorEstimado: "R$ 100,00",
          valorHomologado: "R$ 100,00",
          economia: null,
          economiaSituacao: "sem_economia",
        }}
      />,
    );
    expect(screen.getByText("Economia Obtida")).toBeInTheDocument();
    expect(screen.getByText("(0%)").parentElement?.textContent).toMatch(
      /R\$ 0\s*\(0%\)/,
    );
    expect(
      screen.getByText("O valor final ficou igual ao estimado."),
    ).toBeInTheDocument();
    expect(screen.queryByText("R$ 0,00")).toBeNull();
  });

  it("valor ausente omite o cartão em vez de mostrar R$ 0,00", () => {
    render(
      <LicitacaoDetalheModal
        {...base}
        cartoes={{
          valorEstimado: null,
          valorHomologado: "R$ 80,00",
          economia: null,
          economiaSituacao: "nao_informado",
        }}
      />,
    );
    expect(screen.queryByText("Valor Estimado")).toBeNull();
    expect(screen.getByText("Valor Homologado")).toBeInTheDocument();
  });
});
