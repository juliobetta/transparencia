import { render, screen } from "@testing-library/react";
import { DenseTable } from "@transparencia/ui";
import { isValidElement, type ReactNode } from "react";
import { describe, expect, it } from "vitest";
import {
  makeEmendas,
  makeFavorecidos,
} from "@/app/[portalSlug]/emendas/fixtures";
import { buildEmendasFederaisViewModel } from "@/app/[portalSlug]/emendas/view-model";
import type { LicitacaoTceLinha } from "@/app/[portalSlug]/licitacoes/view-model-tce";
import {
  FiscalizacaoFederalArea,
  resumirFiscalizacaoFederal,
  temFiscalizacaoFederal,
} from "./fiscalizacao-federal-area";

const emendas = buildEmendasFederaisViewModel({
  portalSlug: "cidade",
  selectedYear: 2031,
  emendas: makeEmendas(),
  favorecidos: makeFavorecidos(),
});
const semEmendas = buildEmendasFederaisViewModel({
  portalSlug: "cidade",
  selectedYear: 2031,
  emendas: makeEmendas([]),
  favorecidos: null,
});
const licitacao: LicitacaoTceLinha = {
  idRegistro: "l1",
  ano: 2031,
  unidadeGestora: "FUNDO X",
  areaUnidadeGestora: "saude",
  modalidade: "pregao_eletronico",
  tipoLicitacao: "menor_preco",
  processoLicitatorio: "0001/2031",
  numeroEdital: null,
  objeto: "Aquisição de material",
  dataPublicacao: "2031-02-01",
  dataHomologacao: null,
  valorEstimado: 1000,
  orcamentoSigiloso: false,
  processoExibicao: "0001/2031",
  modalidadeRotulo: "Pregão eletrônico",
};

describe("FiscalizacaoFederalArea", () => {
  it("sem licitação nem emenda da área, a seção inteira some, sem texto de lacuna", () => {
    const { container } = render(
      <FiscalizacaoFederalArea
        area="educação"
        selectedYear={2031}
        licitacoes={[]}
        quantidadeLicitacoes={0}
        emendas={semEmendas}
      />,
    );
    expect(container).toBeEmptyDOMElement();
    expect(
      temFiscalizacaoFederal({ quantidadeLicitacoes: 0, emendas: null }),
    ).toBe(false);
  });

  it("só emendas: mostra as emendas da área e a nota sobre emenda de vários municípios", () => {
    render(
      <FiscalizacaoFederalArea
        area="educação"
        selectedYear={2031}
        licitacoes={[]}
        quantidadeLicitacoes={0}
        emendas={emendas}
      />,
    );
    expect(screen.getAllByText("Para fiscalizar").length).toBeGreaterThan(0);
    expect(
      screen.getByText(
        /Que emendas federais da educação chegaram à cidade em 2031/,
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Quais licitações da educação/)).toBeNull();
    expect(
      screen.getByText(/Emendas que atendem vários municípios não entram aqui/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Quem recebeu das emendas/)).toBeNull();
  });

  it("saúde: licitações do Tribunal e quem recebeu, dizendo que não é o total pago", () => {
    render(
      <FiscalizacaoFederalArea
        area="saúde"
        selectedYear={2031}
        licitacoes={[licitacao]}
        quantidadeLicitacoes={1}
        emendas={emendas}
        mostrarQuemRecebeu
      />,
    );
    expect(
      screen.getByText(
        /Quais licitações da saúde a Prefeitura declarou ao Tribunal de Contas do Estado em 2031/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Quem recebeu das emendas federais da saúde em 2031/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Não é o total que a saúde pagou/),
    ).toBeInTheDocument();
  });

  it("resumo para o topo da página só cita o que existe", () => {
    expect(
      resumirFiscalizacaoFederal({
        quantidadeLicitacoes: 0,
        emendas: semEmendas,
      }),
    ).toEqual([]);
    expect(
      resumirFiscalizacaoFederal({ quantidadeLicitacoes: 2, emendas }),
    ).toHaveLength(2);
  });

  it("não passa colunas com função de renderização direto de servidor para o cliente", () => {
    const contemDenseTable = (no: ReactNode): boolean =>
      Array.isArray(no)
        ? no.some(contemDenseTable)
        : isValidElement<{ children?: ReactNode }>(no) &&
          (no.type === DenseTable || contemDenseTable(no.props.children));
    const arvore = FiscalizacaoFederalArea({
      area: "saúde",
      selectedYear: 2031,
      licitacoes: [licitacao],
      quantidadeLicitacoes: 1,
      emendas,
      mostrarQuemRecebeu: true,
    });
    expect(contemDenseTable(arvore)).toBe(false);
  });
});
