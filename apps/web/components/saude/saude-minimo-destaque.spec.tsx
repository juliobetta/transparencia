import { fireEvent, render, screen } from "@testing-library/react";
import type {
  SaudeMinimoAnoDTO,
  SaudeMinimoConstitucionalDTO,
} from "@transparencia/db";
import { describe, expect, it } from "vitest";
import { SaudeMinimoDestaque } from "./saude-minimo-destaque";

const anoBase: SaudeMinimoAnoDTO = {
  ano: 2024,
  periodo: 6,
  situacao: "encerrado",
  anoEmTransmissaoIncompleta: false,
  percentualAplicadoSaude: 21.4,
  despesaSaudePorHabitante: 1500,
  percentualTransferenciasSaude: 40,
  percentualTransferenciasSaudeTabnet: 40,
  divergenciaTransferenciasAcimaDoLimiar: false,
  transferenciasSaudeAcimaDaDespesaTotal: false,
  receitaImpostosTransferenciasConstitucionais: 50_000_000,
  despesaRecursosProprios: 10_700_000,
  despesaTotalSaude: 30_000_000,
  divergenciaEntreVias: false,
  indicadoresDivergentes: [],
  coletadoEm: "2026-11-01T10:00:00.000Z",
  ocultoPorAnoAnterior: false,
  motivoOcultacao: null,
};

const base: SaudeMinimoConstitucionalDTO = {
  portalSlug: "qualquer_prefeitura",
  ano: 2024,
  atual: anoBase,
  minimo: {
    limite: 15,
    percentualAplicado: 21.4,
    resultado: "cumpriu",
    comparavel: true,
    mesesCobertos: null,
    baseLegal: "Lei Complementar 141/2012 art. 7º",
    urlBaseLegal: "https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp141.htm",
  },
  serie: [anoBase],
  anoInicial: 2017,
  anoFinal: 2024,
};

describe("SaudeMinimoDestaque", () => {
  it("mostra o rótulo, o valor, a régua com o limite e a leitura do ano", () => {
    render(<SaudeMinimoDestaque minimoSaude={base} />);

    expect(
      screen.getByRole("heading", {
        level: 3,
        name: /^A Prefeitura aplica o mínimo em saúde em \d{4}\?$/,
      }),
    ).toBeTruthy();
    expect(screen.getByText("Exigido por lei: 15%")).toBeTruthy();
    expect(
      screen.getByText(/Receita de impostos aplicada em saúde em 2024/),
    ).toBeTruthy();
    expect(screen.getByRole("meter", { hidden: true })).toBeTruthy();
  });

  it("ano parcial ganha barra e leitura até o bimestre, sem veredito", () => {
    render(
      <SaudeMinimoDestaque
        minimoSaude={{
          ...base,
          ano: 2026,
          atual: { ...anoBase, ano: 2026, periodo: 3, situacao: "parcial" },
          minimo: {
            ...base.minimo,
            percentualAplicado: 121.91,
            resultado: "parcial",
            comparavel: false,
            mesesCobertos: 6,
          },
        }}
      />,
    );

    expect(screen.getByRole("meter", { hidden: true })).toBeTruthy();
    expect(
      screen.getByText(
        /Receita de impostos aplicada em saúde até o 3º bimestre de 2026/,
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/abaixo do mínimo/)).toBeNull();
  });

  it("abaixo do mínimo fala em indício, sem acusar", () => {
    render(
      <SaudeMinimoDestaque
        minimoSaude={{
          ...base,
          minimo: {
            ...base.minimo,
            percentualAplicado: 12,
            resultado: "abaixo",
          },
        }}
      />,
    );

    expect(screen.getByText("Abaixo dos 15% exigidos")).toBeTruthy();
    expect(screen.getByText(/indício a ser esclarecido/)).toBeTruthy();
  });

  it("valor em conferência cita o SIOPS, não afirma cumprimento e não desenha barra", () => {
    render(
      <SaudeMinimoDestaque
        minimoSaude={{
          ...base,
          atual: { ...anoBase, percentualAplicadoSaude: 20 },
          minimo: {
            ...base.minimo,
            percentualAplicado: 20,
            resultado: "indeterminado",
            comparavel: false,
          },
        }}
      />,
    );

    expect(screen.queryByRole("meter", { hidden: true })).toBeNull();
    expect(screen.getByText(/ainda não confirmou esse valor/)).toBeTruthy();
    expect(screen.queryByText(/abaixo do mínimo/)).toBeNull();
    expect(screen.queryByText(/cumpriu/)).toBeNull();
  });

  it("o medidor descreve valor e régua sem afirmar cumprimento", () => {
    render(<SaudeMinimoDestaque minimoSaude={base} />);

    const medidor = screen.getByRole("meter", { hidden: true });
    expect(medidor.getAttribute("aria-valuetext")).not.toMatch(/cumpriu/);
  });

  it("sem dado mostra traço e nunca zero", () => {
    render(
      <SaudeMinimoDestaque
        minimoSaude={{
          ...base,
          ano: 2026,
          atual: null,
          minimo: {
            ...base.minimo,
            percentualAplicado: null,
            resultado: "sem_dado",
            comparavel: false,
          },
          serie: [],
          anoInicial: null,
          anoFinal: null,
        }}
      />,
    );

    expect(screen.getByText("—")).toBeTruthy();
    expect(
      screen.getByText(/não tem dado de saúde publicado para 2026/),
    ).toBeTruthy();
    expect(screen.queryByTestId("saude-minimo-ver-detalhes")).toBeNull();
  });

  it("nota de transferências acima de 100% aparece só quando a flag vem ligada, e avisa se o ano está em andamento", () => {
    const acima = (situacao: "encerrado" | "parcial") => ({
      ...base,
      atual: {
        ...anoBase,
        situacao,
        percentualTransferenciasSaude: 125.2,
        transferenciasSaudeAcimaDaDespesaTotal: true,
      },
    });
    const { unmount } = render(
      <SaudeMinimoDestaque minimoSaude={acima("encerrado")} />,
    );
    fireEvent.click(screen.getByTestId("saude-minimo-ver-detalhes"));
    const nota = screen.getByTestId("nota-transferencias-acima").textContent;
    expect(nota).toMatch(/passa de 100% porque a Prefeitura recebeu do SUS/);
    expect(nota).not.toMatch(/em andamento/);
    expect(screen.getByText(/125,20%/)).toBeTruthy();
    unmount();

    const parcial = render(
      <SaudeMinimoDestaque minimoSaude={acima("parcial")} />,
    );
    fireEvent.click(screen.getByTestId("saude-minimo-ver-detalhes"));
    expect(screen.getByTestId("nota-transferencias-acima").textContent).toMatch(
      /ano ainda está em andamento/,
    );
    parcial.unmount();

    render(<SaudeMinimoDestaque minimoSaude={base} />);
    fireEvent.click(screen.getByTestId("saude-minimo-ver-detalhes"));
    expect(screen.queryByTestId("nota-transferencias-acima")).toBeNull();
  });

  it("dados do ano incompletos: aviso neutro, sem percentual, sem barra e sem a nota de mais de 100%", () => {
    render(
      <SaudeMinimoDestaque
        minimoSaude={{
          ...base,
          ano: 2026,
          atual: {
            ...anoBase,
            ano: 2026,
            periodo: 4,
            situacao: "parcial",
            anoEmTransmissaoIncompleta: true,
            percentualAplicadoSaude: null,
            despesaSaudePorHabitante: null,
            percentualTransferenciasSaude: null,
            transferenciasSaudeAcimaDaDespesaTotal: false,
          },
          minimo: {
            ...base.minimo,
            percentualAplicado: null,
            resultado: "dados_incompletos",
            comparavel: false,
            mesesCobertos: null,
          },
          serie: [],
        }}
        isCurrentYear
      />,
    );

    expect(screen.getByText("Dados de 2026 ainda incompletos")).toBeTruthy();
    const aviso = screen.getByText(/ainda não tem os dados completos de 2026/);
    expect(aviso.textContent).toMatch(
      /Isso não quer dizer que a Prefeitura deixou de gastar com saúde/,
    );
    expect(aviso.textContent).not.toMatch(
      /Aguardando envio|ainda está enviando/,
    );
    expect(screen.queryByRole("meter", { hidden: true })).toBeNull();
    expect(screen.queryByText(/Exigido por lei/)).toBeNull();
    expect(screen.queryByText(/Valor parcial de 2026/)).toBeNull();
    expect(screen.queryByText(/%/, { selector: ".stat-value-lg" })).toBeNull();
    fireEvent.click(screen.getByTestId("saude-minimo-ver-detalhes"));
    expect(screen.queryByTestId("nota-transferencias-acima")).toBeNull();
  });

  it("nota de divergência do SIOPS só aparece acima do limiar, com as duas consultas", () => {
    const divergente = {
      ...base,
      atual: {
        ...anoBase,
        percentualTransferenciasSaude: 73.92,
        percentualTransferenciasSaudeTabnet: 50.78,
        divergenciaTransferenciasAcimaDoLimiar: true,
      },
    };
    const { unmount } = render(
      <SaudeMinimoDestaque minimoSaude={divergente} />,
    );
    fireEvent.click(screen.getByTestId("saude-minimo-ver-detalhes"));
    const nota = screen.getByTestId("nota-divergencia-siops").textContent;
    expect(nota).toMatch(/50,78%/);
    expect(nota).toMatch(/73,92%/);
    expect(nota).toMatch(/Ainda não sabemos o motivo/);
    unmount();

    render(<SaudeMinimoDestaque minimoSaude={base} />);
    fireEvent.click(screen.getByTestId("saude-minimo-ver-detalhes"));
    expect(screen.queryByTestId("nota-divergencia-siops")).toBeNull();
  });

  it("indicador 3.1 de ano anterior ao recente some, com o motivo, e os outros indicadores ficam", () => {
    const oculto = {
      ...base,
      atual: {
        ...anoBase,
        percentualTransferenciasSaude: 211.27,
        percentualTransferenciasSaudeTabnet: 18.44,
        divergenciaTransferenciasAcimaDoLimiar: true,
        transferenciasSaudeAcimaDaDespesaTotal: true,
        ocultoPorAnoAnterior: true,
        motivoOcultacao: "valores_inconsistentes_entre_si" as const,
      },
    };
    const { container } = render(<SaudeMinimoDestaque minimoSaude={oculto} />);
    fireEvent.click(screen.getByTestId("saude-minimo-ver-detalhes"));

    expect(screen.getByTestId("nota-indicador-oculto").textContent).toMatch(
      /^Não mostramos este indicador neste ano/,
    );
    expect(screen.getByText("não mostrado")).toBeTruthy();
    expect(container.textContent).not.toMatch(/211,27|18,44/);
    expect(screen.queryByTestId("nota-divergencia-siops")).toBeNull();
    expect(screen.queryByTestId("nota-transferencias-acima")).toBeNull();
    expect(screen.getByText(/Despesa total com saúde/)).toBeTruthy();
  });

  it("detalhes mostram a memória de cálculo e o intervalo dos anos fechados", () => {
    render(<SaudeMinimoDestaque minimoSaude={base} />);

    fireEvent.click(screen.getByTestId("saude-minimo-ver-detalhes"));

    expect(screen.getByText(/Despesa total com saúde/)).toBeTruthy();
    expect(
      screen.getByText(/restos a pagar sem dinheiro em caixa/),
    ).toBeTruthy();
    expect(screen.getByText(/Anos fechados, 2017–2024/)).toBeTruthy();
    expect(screen.getByText(/Dados consultados no SIOPS em/)).toBeTruthy();
    screen
      .getAllByRole("link", { name: /Lei Complementar 141/ })
      .forEach((lei) => {
        expect(lei.getAttribute("target")).toBe("_blank");
        expect(lei.getAttribute("rel")).toBe("noopener noreferrer");
      });
    const art24 = screen.getByRole("link", {
      name: /art\. 24 da Lei Complementar 141/,
    });
    expect(art24.getAttribute("href")).toBe(
      `${base.minimo.urlBaseLegal}#art24`,
    );
  });
});
