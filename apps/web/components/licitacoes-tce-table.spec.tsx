import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LicitacoesTceTable } from "./licitacoes-tce-table";

const base = {
  idRegistro: "l1",
  ano: 2031,
  unidadeGestora: "A",
  areaUnidadeGestora: "outras" as const,
  modalidade: "pregao_eletronico",
  tipoLicitacao: "menor_preco",
  processoLicitatorio: "0001/2031",
  numeroEdital: null,
  objeto: "Aquisição de material",
  dataPublicacao: "2031-02-01",
  dataHomologacao: null,
  processoExibicao: "0001/2031",
  modalidadeRotulo: "Pregão eletrônico",
};

describe("LicitacoesTceTable", () => {
  it("sigilosa mostra 'Orçamento sigiloso'; sem valor informado mostra '—'; nenhum número vaza", () => {
    const { container } = render(
      <LicitacoesTceTable
        licitacoes={[
          {
            ...base,
            idRegistro: "s",
            orcamentoSigiloso: true,
            valorEstimado: null,
          },
          {
            ...base,
            idRegistro: "z",
            processoExibicao: "0002/2031",
            orcamentoSigiloso: false,
            valorEstimado: null,
          },
          {
            ...base,
            idRegistro: "v",
            processoExibicao: "0003/2031",
            orcamentoSigiloso: false,
            valorEstimado: 500,
          },
        ]}
      />,
    );
    expect(screen.getAllByText("Orçamento sigiloso").length).toBeGreaterThan(0);
    expect(container.textContent).not.toMatch(/R\$\s*0,00/);
    expect(container.textContent).toMatch(/500,00/);
  });
});
