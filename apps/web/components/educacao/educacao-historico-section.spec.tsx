import { fireEvent, render, screen } from "@testing-library/react";
import { cloneElement, type ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";
import type {
  AprendizadoEtapa,
  IdebEtapaHistorico,
} from "@/app/[portalSlug]/educacao/view-model";
import { EducacaoHistoricoSection } from "./educacao-historico-section";

// O Recharts é o real; só o contêiner responsivo é fixado, porque o jsdom mede 0×0 e o gráfico não desenharia nada.
vi.mock("recharts", async (importOriginal) => {
  const original = await importOriginal<typeof import("recharts")>();
  return {
    ...original,
    ResponsiveContainer: ({ children }: { children: ReactElement }) =>
      cloneElement(children, { width: 600, height: 300 } as object),
  };
});

const ponto = (ano: number, notaIdeb: number | null) => ({
  ano,
  notaIdeb,
  mediaEstadual: 5.1,
  mediaNacional: 5.3,
  saebMatematica: 220.5,
  saebLinguaPortuguesa: 210.2,
  taxaAprovacao: 96.4,
  crescimentoPontos: null,
});

const etapaHistorico = (
  etapaEnsino: "anosIniciais" | "anosFinais",
  label: string,
  pontos: ReturnType<typeof ponto>[],
): IdebEtapaHistorico => ({
  etapaEnsino,
  label,
  pontos,
  pontoMaisRecente: pontos[pontos.length - 1] ?? null,
  periodoLabel: "2019–2023",
  mediaEstadualLabel: "Média estadual",
  mediaNacionalLabel: "Média nacional",
});

const etapaAprendizado = (
  etapaEnsino: "anosIniciais" | "anosFinais",
): AprendizadoEtapa =>
  ({
    etapaEnsino,
    classificacao: null,
    anoAnterior: null,
  }) as unknown as AprendizadoEtapa;

const historico = {
  anosIniciais: etapaHistorico("anosIniciais", "Anos Iniciais", [
    ponto(2019, 5.8),
    ponto(2021, 6.1),
    ponto(2023, 6.4),
  ]),
  anosFinais: etapaHistorico("anosFinais", "Anos Finais", [
    ponto(2021, 4.9),
    ponto(2023, 5.2),
  ]),
};

const aprendizado = {
  anosIniciais: etapaAprendizado("anosIniciais"),
  anosFinais: etapaAprendizado("anosFinais"),
};

describe("EducacaoHistoricoSection", () => {
  it("desenha as três linhas do IDEB (rede, estado e país), com um ponto por ciclo", () => {
    const { container } = render(
      <EducacaoHistoricoSection
        historico={historico}
        aprendizado={aprendizado}
      />,
    );

    expect(container.querySelectorAll(".recharts-line")).toHaveLength(3);
    expect(
      container.querySelectorAll(".recharts-line-dots circle"),
    ).toHaveLength(3 * 3);
    expect(screen.getByText("Rede municipal")).toBeTruthy();
    expect(screen.getByText("Média estadual")).toBeTruthy();
  });

  it("troca a linha ao escolher a outra etapa", () => {
    const { container } = render(
      <EducacaoHistoricoSection
        historico={historico}
        aprendizado={aprendizado}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Anos Finais" }));

    expect(
      container.querySelectorAll(".recharts-line-dots circle"),
    ).toHaveLength(3 * 2);
  });
});
