import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  contratoPessoaFisicaEmConferencia,
  contratoPessoaJuridica,
  makePncp,
  makeTce,
} from "@/app/[portalSlug]/licitacoes/fixtures-tce";
import { buildContratosTceViewModel } from "@/app/[portalSlug]/licitacoes/view-model-tce";
import { ContratosTceSection } from "./contratos-tce-section";

const base = { portalSlug: "cidade", selectedYear: 2031, pncp: makePncp() };

describe("ContratosTceSection", () => {
  it("responde à pergunta do cidadão e diz que o dado é declarado e não conferido", () => {
    render(
      <ContratosTceSection
        viewModel={buildContratosTceViewModel({ ...base, tce: makeTce() })}
      />,
    );
    expect(
      screen.getByRole("heading", {
        name: /Quais contratos a Prefeitura declarou ao Tribunal de Contas/,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText(/sem conferir/)).toBeInTheDocument();
    expect(
      screen.getByText(
        "Quanto a Prefeitura declarou ter pago em contratos em 2031?",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Quantas licitações/)).toBeNull();
    expect(screen.queryByRole("heading", { name: "Licitações" })).toBeNull();
    expect(
      screen.queryByText("Valor pago, sem os contratos em conferência"),
    ).not.toBeInTheDocument();
  });

  it("fornecedor: pessoa jurídica com nome e CNPJ; pessoa física sem nome nem documento", () => {
    const tce = makeTce({
      contratos: [contratoPessoaJuridica, contratoPessoaFisicaEmConferencia],
      totais: {
        ...makeTce().totais,
        quantidadeContratos: 2,
        quantidadeValorAConferir: 1,
        pagoContrato: 5500,
        pagoContratoSemConferir: 500,
      },
    });
    render(
      <ContratosTceSection
        viewModel={buildContratosTceViewModel({ ...base, tce })}
      />,
    );
    expect(
      screen.getAllByText("Fornecedor Exemplo LTDA").length,
    ).toBeGreaterThan(0);
    expect(screen.getAllByText("12.345.678/0001-90").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Pessoa física").length).toBeGreaterThan(0);
  });

  it("com contrato marcado: dois totais, selo e aviso sem acusação", () => {
    const tce = makeTce({
      contratos: [contratoPessoaFisicaEmConferencia],
      totais: {
        ...makeTce().totais,
        quantidadeValorAConferir: 1,
        pagoContrato: 5000,
        pagoContratoSemConferir: 0,
      },
    });
    const { container } = render(
      <ContratosTceSection
        viewModel={buildContratosTceViewModel({ ...base, tce })}
      />,
    );
    expect(
      screen.getByText(
        "Quanto a Prefeitura declarou ter pago em contratos em 2031?",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Valor pago, sem os contratos em conferência"),
    ).toBeInTheDocument();
    expect(screen.getByText("Valores em conferência")).toBeInTheDocument();
    expect(screen.getByText(/não indica irregularidade/)).toBeInTheDocument();
    expect(container.textContent).not.toMatch(
      /Merece atenção|suspeit|descumpr|fraude/i,
    );
  });

  it("sem contratos no ano: '—' com a causa, sem 'R$ 0'", () => {
    const tce = makeTce({
      contratos: [],
      totais: { ...makeTce().totais, quantidadeContratos: 0, pagoContrato: 0 },
    });
    const { container } = render(
      <ContratosTceSection
        viewModel={buildContratosTceViewModel({ ...base, tce })}
      />,
    );
    expect(
      screen.getByText("Nenhum contrato declarado em 2031."),
    ).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/R\$\s*0,00/);
    expect(screen.queryByRole("heading", { name: "Contratos" })).toBeNull();
  });

  it("completude parcial: estimativa e 'Ver detalhes' com o cálculo", () => {
    const tce = makeTce({
      completude: {
        estimativa: true,
        parcial: true,
        anos: [
          {
            ano: 2031,
            unidadesContratos: 1,
            unidadesLicitacoes: 2,
            parcial: true,
          },
        ],
        explicacao: "Estimativa: explicação do cálculo.",
      },
    });
    render(
      <ContratosTceSection
        viewModel={buildContratosTceViewModel({ ...base, tce })}
      />,
    );
    expect(
      screen.getByText("A lista pode estar incompleta"),
    ).toBeInTheDocument();
    expect(screen.getByText("Ver detalhes")).toBeInTheDocument();
    expect(screen.getByText(/explicação do cálculo/)).toBeInTheDocument();
  });

  it("lista cortada: avisa com o número real e que os totais cobrem todos; sem lista de licitações", () => {
    const padrao = makeTce();
    render(
      <ContratosTceSection
        viewModel={buildContratosTceViewModel({
          ...base,
          tce: makeTce({
            contratosTruncados: true,
            totais: { ...padrao.totais, quantidadeContratos: 130 },
          }),
        })}
      />,
    );
    expect(screen.getByTestId("aviso-lista-contratos").textContent).toMatch(
      new RegExp(`Mostrando ${padrao.contratos.length} de 130 contratos`),
    );
    expect(screen.queryByTestId("aviso-lista-licitacoes")).toBeNull();
  });

  it("aviso de lista cortada segue com o mesmo número depois de filtrar a lista", () => {
    const padrao = makeTce();
    render(
      <ContratosTceSection
        viewModel={buildContratosTceViewModel({
          ...base,
          tce: makeTce({
            contratosTruncados: true,
            totais: { ...padrao.totais, quantidadeContratos: 130 },
          }),
        })}
      />,
    );
    const aviso = screen.getByTestId("aviso-lista-contratos");
    const antes = aviso.textContent;
    fireEvent.change(
      screen.getByPlaceholderText(/Buscar por fornecedor, contrato ou objeto/),
      {
        target: { value: "zzz-sem-resultado" },
      },
    );
    expect(screen.getByTestId("aviso-lista-contratos").textContent).toBe(antes);
    expect(antes).toMatch(
      new RegExp(`Mostrando ${padrao.contratos.length} de 130 contratos`),
    );
  });

  it("busca da lista de contratos filtra por fornecedor", () => {
    const tce = makeTce({
      contratos: [
        contratoPessoaJuridica,
        {
          ...contratoPessoaJuridica,
          idRegistro: "c7",
          contratoNumero: "0007/2031",
          fornecedorNome: "Outra Empresa SA",
        },
      ],
      totais: { ...makeTce().totais, quantidadeContratos: 2 },
    });
    render(
      <ContratosTceSection
        viewModel={buildContratosTceViewModel({ ...base, tce })}
      />,
    );
    fireEvent.change(
      screen.getByPlaceholderText(/Buscar por fornecedor, contrato ou objeto/),
      { target: { value: "Outra Empresa" } },
    );
    expect(screen.queryAllByText("Fornecedor Exemplo LTDA")).toHaveLength(0);
    expect(screen.getAllByText("Outra Empresa SA").length).toBeGreaterThan(0);
  });

  it("conferência: o detalhe mostra valor do contrato e pago de cada contrato marcado", () => {
    const tce = makeTce({
      contratos: [contratoPessoaFisicaEmConferencia],
      contratosEmConferencia: [contratoPessoaFisicaEmConferencia],
      totais: {
        ...makeTce().totais,
        quantidadeValorAConferir: 1,
        pagoContrato: 5000,
        pagoContratoSemConferir: 0,
      },
    });
    render(
      <ContratosTceSection
        viewModel={buildContratosTceViewModel({ ...base, tce })}
      />,
    );
    expect(
      screen.getByText(
        /Contrato 0002\/2031: valor do contrato .*100,00, pago .*5\.000,00/,
      ),
    ).toBeInTheDocument();
  });

  it("licitações do Tribunal de Contas não aparecem: a lista única é a do PNCP", () => {
    const tce = makeTce({
      totais: {
        ...makeTce().totais,
        quantidadeLicitacoes: 3,
        quantidadeLicitacoesSigilosas: 2,
        valorEstimadoLicitacoes: 1000,
      },
    });
    const { container } = render(
      <ContratosTceSection
        viewModel={buildContratosTceViewModel({ ...base, tce })}
      />,
    );
    expect(screen.queryByText("Orçamento sigiloso")).toBeNull();
    expect(container.textContent).not.toMatch(/orçamento sigiloso/i);
  });
});
