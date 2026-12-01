import { render, screen } from "@testing-library/react";
import type {
  SiconfiEvolucaoMensalDTO,
  SiconfiPosicaoFinanceiraDTO,
} from "@transparencia/db";
import { describe, expect, it } from "vitest";
import { SaldoCaixaEntidadesSection } from "./saldo-caixa-entidades-section";

describe("SaldoCaixaEntidadesSection Component", () => {
  const samplePosicao: SiconfiPosicaoFinanceiraDTO = {
    portalSlug: "porciuncula",
    ano: 2024,
    mesMaisRecente: 12,
    dataHomologacao: "2024-12-31",
    totalCaixaGeral: 17000000.5,
    totalRecursosLivres: 3800000.25,
    totalRecursosVinculados: 13200000.25,
    totalCaixaPrevidencia: 1500000,
    totalRecursosPrevidencia: 1100000,
    hasSaldoDescoberto: false,
    hasRecursosLivresNegativos: false,
    variacaoAnualPercentual: 15.2,
    entidades: [
      {
        poderOrgao: "Executivo",
        entidadeNome: "Prefeitura Municipal",
        cnpj: "29.138.342/0001-30",
        empresaId: "1",
        grupoDestinacao: "recursos_ordinarios_e_vinculados",
        saldoCaixaBancos: 10000000,
        saldoRecursosLivres: 3000000,
        saldoRecursosVinculados: 7000000,
        mesReferencia: 12,
        dataReferencia: "2024-12-31",
        saldoDescobertoFlag: false,
        recursosLivresNegativosFlag: false,
        variacaoAnualPercentual: 10.5,
      },
      {
        poderOrgao: "Executivo",
        entidadeNome: "Fundo Municipal de Saúde",
        cnpj: "11.222.333/0001-44",
        empresaId: "2",
        grupoDestinacao: "recursos_vinculados_saude",
        saldoCaixaBancos: 5000000,
        saldoRecursosLivres: 500000,
        saldoRecursosVinculados: 4500000,
        mesReferencia: 12,
        dataReferencia: "2024-12-31",
        saldoDescobertoFlag: false,
        recursosLivresNegativosFlag: false,
        variacaoAnualPercentual: -5.0,
      },
      {
        poderOrgao: "Executivo",
        entidadeNome: "Fundo Municipal de Assistência Social",
        cnpj: "22.333.444/0001-55",
        empresaId: "3",
        grupoDestinacao: "recursos_vinculados_assistencia",
        saldoCaixaBancos: 1500000,
        saldoRecursosLivres: 200000,
        saldoRecursosVinculados: 1300000,
        mesReferencia: 12,
        dataReferencia: "2024-12-31",
        saldoDescobertoFlag: false,
        recursosLivresNegativosFlag: false,
      },
      {
        poderOrgao: "Legislativo",
        entidadeNome: "Câmara Municipal",
        cnpj: "44.555.666/0001-77",
        empresaId: "5",
        grupoDestinacao: "duodecimo",
        saldoCaixaBancos: 500000.5,
        saldoRecursosLivres: 100000.25,
        saldoRecursosVinculados: 400000.25,
        mesReferencia: 12,
        dataReferencia: "2024-12-31",
        saldoDescobertoFlag: false,
        recursosLivresNegativosFlag: false,
      },
    ],
    previdencia: [
      {
        poderOrgao: "10132",
        entidadeNome: "CAPREM",
        cnpj: "33.444.555/0001-66",
        empresaId: "4",
        grupoDestinacao: "recursos_previdenciarios",
        saldoCaixaBancos: 1500000,
        saldoRecursosLivres: 400000,
        saldoRecursosVinculados: 1100000,
        mesReferencia: 12,
        dataReferencia: "2024-12-31",
        saldoDescobertoFlag: false,
        recursosLivresNegativosFlag: false,
      },
    ],
  };

  it("renderiza título, subtítulo e link oficial do SICONFI", () => {
    render(
      <SaldoCaixaEntidadesSection
        posicaoFinanceira={samplePosicao}
        ano={2024}
      />,
    );

    expect(
      screen.getByRole("heading", {
        name: /dinheiro em caixa e nos bancos/i,
      }),
    ).toBeInTheDocument();

    expect(
      screen.getByText(/enviado todo mês ao tesouro nacional/i),
    ).toBeInTheDocument();

    expect(screen.getByText("SICONFI")).toBeInTheDocument();
  });

  it("exibe a competência contábil homologada mais recente", () => {
    render(
      <SaldoCaixaEntidadesSection
        posicaoFinanceira={samplePosicao}
        ano={2024}
      />,
    );

    expect(
      screen.getByText(/posição em dezembro de 2024/i),
    ).toBeInTheDocument();
  });

  it("exibe o callout didático prevenindo equívocos de desinformação", () => {
    render(
      <SaldoCaixaEntidadesSection
        posicaoFinanceira={samplePosicao}
        ano={2024}
      />,
    );

    expect(
      screen.getByText(/dinheiro em caixa não é dinheiro sobrando/i),
    ).toBeInTheDocument();
  });

  it("renderiza cards individuais para todas as entidades autônomas", () => {
    render(
      <SaldoCaixaEntidadesSection
        posicaoFinanceira={samplePosicao}
        ano={2024}
      />,
    );

    expect(screen.getByText("Prefeitura Municipal")).toBeInTheDocument();
    expect(screen.getByText("Fundo Municipal de Saúde")).toBeInTheDocument();
    expect(
      screen.getByText("Fundo Municipal de Assistência Social"),
    ).toBeInTheDocument();
    expect(screen.getByText("Câmara Municipal")).toBeInTheDocument();
    expect(screen.queryByText("CAPREM")).not.toBeInTheDocument();
  });

  it("exibe fallback amigável quando não houver dados homologados", () => {
    render(<SaldoCaixaEntidadesSection posicaoFinanceira={null} ano={2025} />);

    expect(
      screen.getByText(/ainda não há dados de caixa de 2025/i),
    ).toBeInTheDocument();
  });

  it("remove códigos brutos, badges e CNPJs dos cards individuais", () => {
    const posicaoComCodigoBruto: SiconfiPosicaoFinanceiraDTO = {
      ...samplePosicao,
      entidades: [
        {
          poderOrgao: "10131",
          entidadeNome: "Prefeitura Municipal",
          cnpj: "29.138.342/0001-30",
          empresaId: "1",
          grupoDestinacao: "livre",
          saldoCaixaBancos: 10000000,
          saldoRecursosLivres: 3000000,
          saldoRecursosVinculados: 7000000,
          saldoDescobertoFlag: false,
          recursosLivresNegativosFlag: false,
          mesReferencia: 12,
          dataReferencia: "2024-12-31",
        },
        {
          poderOrgao: "10131",
          entidadeNome: "Fundo Municipal de Saúde",
          cnpj: "11.222.333/0001-44",
          empresaId: "2",
          grupoDestinacao: "saude",
          saldoCaixaBancos: 5000000,
          saldoRecursosLivres: 500000,
          saldoRecursosVinculados: 4500000,
          saldoDescobertoFlag: false,
          recursosLivresNegativosFlag: false,
          mesReferencia: 12,
          dataReferencia: "2024-12-31",
        },
      ],
    };

    render(
      <SaldoCaixaEntidadesSection
        posicaoFinanceira={posicaoComCodigoBruto}
        ano={2024}
        portalSlug="porciuncula"
      />,
    );

    expect(screen.getByText("Prefeitura Municipal")).toBeInTheDocument();
    expect(screen.getByText("Fundo Municipal de Saúde")).toBeInTheDocument();
    expect(screen.queryByText("Administração Direta")).not.toBeInTheDocument();
    expect(screen.queryByText("Fundo Municipal")).not.toBeInTheDocument();
    expect(screen.queryByText("10131")).not.toBeInTheDocument();
    expect(screen.queryByText(/29\.138\.342/)).not.toBeInTheDocument();
  });

  it("renderiza o botão ShowYourWorkButton quando portalSlug é fornecido", () => {
    render(
      <SaldoCaixaEntidadesSection
        posicaoFinanceira={samplePosicao}
        ano={2024}
        portalSlug="porciuncula"
      />,
    );

    expect(
      screen.getByRole("button", {
        name: /opções de auditoria/i,
      }),
    ).toBeInTheDocument();
  });

  it("exibe callout explicativo quando hasEntityFilter for true e oculta os cards detalhados", () => {
    render(
      <SaldoCaixaEntidadesSection
        posicaoFinanceira={samplePosicao}
        ano={2024}
        hasEntityFilter={true}
      />,
    );

    expect(
      screen.getByText(/este saldo é do município todo/i),
    ).toBeInTheDocument();
    expect(screen.getByText("Todas as entidades")).toBeInTheDocument();
    expect(screen.queryByText("Prefeitura Municipal")).not.toBeInTheDocument();
  });

  it("avisa de forma neutra quando só os recursos livres estão negativos e o caixa total é positivo", () => {
    render(
      <SaldoCaixaEntidadesSection
        posicaoFinanceira={{
          ...samplePosicao,
          hasSaldoDescoberto: false,
          hasRecursosLivresNegativos: true,
        }}
        ano={2024}
      />,
    );

    expect(
      screen.getByText(/dinheiro de uso livre aparece negativo/i),
    ).toBeInTheDocument();
    expect(screen.queryByText(/merece atenção/i)).not.toBeInTheDocument();
  });

  it("renderiza callout técnico de saldo a descoberto e badges quando hasSaldoDescoberto for true", () => {
    const posicaoComSaldoDescoberto: SiconfiPosicaoFinanceiraDTO = {
      ...samplePosicao,
      hasSaldoDescoberto: true,
      hasRecursosLivresNegativos: false,
      entidades: [
        {
          poderOrgao: "10131",
          entidadeNome: "Fundo Municipal de Educação",
          cnpj: "32.169.444/0001-41",
          empresaId: "6",
          grupoDestinacao: "educacao",
          saldoCaixaBancos: -1794864.11,
          saldoRecursosLivres: 0,
          saldoRecursosVinculados: -1794864.11,
          mesReferencia: 12,
          dataReferencia: "2024-12-31",
          saldoDescobertoFlag: true,
          recursosLivresNegativosFlag: false,
          variacaoAnualPercentual: -45.2,
        },
      ],
    };

    render(
      <SaldoCaixaEntidadesSection
        posicaoFinanceira={posicaoComSaldoDescoberto}
        ano={2024}
      />,
    );

    expect(
      screen.getByText(/pagamentos superaram o que foi arrecadado até o mês/i),
    ).toBeInTheDocument();
    expect(screen.getByText("Saldo negativo")).toBeInTheDocument();
    expect(screen.getByText(/saldo negativo neste mês/i)).toBeInTheDocument();
  });

  it("exibe indicativo de variação anual em relação ao ano anterior", () => {
    render(
      <SaldoCaixaEntidadesSection
        posicaoFinanceira={samplePosicao}
        ano={2024}
      />,
    );

    expect(screen.getByText("15,2% a mais que em 2023")).toBeInTheDocument();
    expect(screen.getByText("10,5% a mais que em 2023")).toBeInTheDocument();
    expect(screen.getByText("5% a menos que em 2023")).toBeInTheDocument();
  });

  it("renderiza a seção de evolução mensal, KPIs de média, piso e queima quando evolucaoMensal for fornecido", () => {
    const sampleEvolucao: SiconfiEvolucaoMensalDTO = {
      portalSlug: "porciuncula",
      ano: 2024,
      mediaRecursosLivres: 8000000,
      minRecursosLivres: 2000000,
      mesMinRecursosLivres: 12,
      maxRecursosLivres: 16000000,
      mesMaxRecursosLivres: 1,
      variacaoIntraAnualLivresPct: -87.5,
      queimaPicoRecursosLivres: 14000000,
      pontos: [
        {
          mesReferencia: 1,
          mesNome: "Janeiro",
          mesAbreviado: "Jan",
          saldoCaixaBancos: 18000000,
          saldoRecursosLivres: 16000000,
          saldoRecursosVinculados: 2000000,
        },
        {
          mesReferencia: 12,
          mesNome: "Dezembro",
          mesAbreviado: "Dez",
          saldoCaixaBancos: 4000000,
          saldoRecursosLivres: 2000000,
          saldoRecursosVinculados: 2000000,
        },
      ],
    };

    render(
      <SaldoCaixaEntidadesSection
        posicaoFinanceira={samplePosicao}
        evolucaoMensal={sampleEvolucao}
        ano={2024}
      />,
    );

    expect(
      screen.getByText("Como o caixa mudou mês a mês"),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("2 competências apuradas"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText("Média mensal dos recursos livres"),
    ).toBeInTheDocument();
    expect(screen.getByText("Menor saldo do ano")).toBeInTheDocument();
    expect(screen.getByText("em dezembro")).toBeInTheDocument();
    expect(screen.getByText("Queda desde o maior saldo")).toBeInTheDocument();
    expect(screen.queryByText(/abertura/i)).not.toBeInTheDocument();
  });

  it("livres negativos e vinculados acima do total: sem percentuais, com a frase e os três valores", () => {
    render(
      <SaldoCaixaEntidadesSection
        posicaoFinanceira={{
          ...samplePosicao,
          totalCaixaGeral: 13_000_000,
          totalRecursosLivres: -35_000_000,
          totalRecursosVinculados: 48_000_000,
          hasSaldoDescoberto: false,
          hasRecursosLivresNegativos: false,
        }}
        ano={2024}
      />,
    );

    const frase = screen.getByTestId("caixa-vinculados-superam");
    expect(frase.textContent).toMatch(
      /^Os recursos com destino obrigatório \(.*48.*\) superam o dinheiro em caixa \(.*13.*\)\. Por isso o que sobra de uso livre aparece negativo \(.*35.*\)\.$/,
    );
    expect(document.body.textContent).not.toMatch(/-272|372%|\d+% do total/);
  });

  it("composição normal continua com os percentuais do total e sem a frase", () => {
    render(
      <SaldoCaixaEntidadesSection
        posicaoFinanceira={samplePosicao}
        ano={2024}
      />,
    );
    expect(screen.queryByTestId("caixa-vinculados-superam")).toBeNull();
    expect(document.body.textContent).toMatch(/% do total/);
  });
});
