import { readFileSync } from "node:fs";
import path from "node:path";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { cityGrouper } from "@transparencia/db/src/portais-agrupamento";
import { CitySelector, type CitySelectorVariant } from "@transparencia/ui";
import { describe, expect, it, vi } from "vitest";

type Portal = {
  portalSlug: string;
  displayName: string;
  uf?: string;
  regiao?: string;
  populacaoResidente?: number;
};

const portal = (nome: string, uf?: string, regiao?: string): Portal => ({
  portalSlug: nome.toLowerCase().replace(/\W+/g, "-"),
  displayName: `Prefeitura de ${nome}`,
  uf,
  regiao,
});

const tamanhos = [3, 2, 1, 1];
const umaUf = tamanhos.flatMap((n, r) =>
  Array.from({ length: n }, (_, i) =>
    portal(`Cidade ${r}${i}`, "UF-A", `Região ${r + 1}`),
  ),
);
const duasUfs = [...umaUf, portal("Cidade Outra", "UF-B", "Região Z")];

const abrir = (variant: CitySelectorVariant) => {
  if (variant !== "page") {
    fireEvent.click(
      screen.getByRole("button", { name: /selecionar município/i }),
    );
  }
};

const montar = (
  variant: CitySelectorVariant,
  portais: Portal[],
  extra: Partial<React.ComponentProps<typeof CitySelector<Portal>>> = {},
) => {
  const onSelect = vi.fn();
  const utils = render(
    <CitySelector
      variant={variant}
      portais={portais}
      grouper={cityGrouper}
      selectedSlug={portais[0]?.portalSlug}
      onSelect={onSelect}
      {...extra}
    />,
  );
  abrir(variant);
  return { onSelect, ...utils };
};

describe.each(["page", "popover", "sheet"] as const)(
  "CitySelector (%s)",
  (variant) => {
    it("mostra o filtro de estados mesmo com uma UF só e marca a cidade atual em texto", () => {
      montar(variant, umaUf);
      const estados = within(screen.getByRole("group", { name: "Estado" }));
      expect(estados.getAllByRole("button")).toHaveLength(1);
      expect(estados.getByRole("button", { name: /^UF-A/ })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      expect(screen.getByText("Cidade atual")).toBeInTheDocument();
      expect(document.querySelector("select")).toBeNull();
    });

    it("com mais de uma UF há um botão por estado e trocar de estado troca os grupos", () => {
      montar(variant, duasUfs);
      const estados = within(screen.getByRole("group", { name: "Estado" }));
      expect(estados.getAllByRole("button")).toHaveLength(2);
      expect(estados.getByRole("button", { name: /^UF-A/ })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      fireEvent.click(estados.getByRole("button", { name: /^UF-B/ }));
      expect(screen.getByText(/Cidade Outra/)).toBeInTheDocument();
    });

    it("busca sem acento acha a cidade e mostra a região ao lado", () => {
      montar(variant, [...umaUf, portal("São João", "UF-A", "Região 9")]);
      fireEvent.change(screen.getByLabelText("Buscar cidade"), {
        target: { value: "sao joao" },
      });
      expect(screen.getByText("Região 9")).toBeInTheDocument();
      expect(screen.getByText("1 cidade encontrada")).toBeInTheDocument();
    });

    it("busca sem resultado mostra estado vazio com 'Ver todas as cidades'", () => {
      montar(variant, umaUf, { requestCityHref: "#pedir" });
      fireEvent.change(screen.getByLabelText("Buscar cidade"), {
        target: { value: "zzzz" },
      });
      expect(screen.getByText(/“zzzz”/)).toBeInTheDocument();
      expect(
        screen.getByRole("link", { name: "Pedir a minha cidade" }),
      ).toHaveAttribute("href", "#pedir");
      fireEvent.click(
        screen.getByRole("button", { name: "Ver todas as cidades" }),
      );
      expect(screen.queryByText(/“zzzz”/)).toBeNull();
    });

    it("cidade sem região vai para 'Outras cidades'", () => {
      montar(variant, [...umaUf, portal("Sem Região", "UF-A")]);
      expect(screen.getByText("Outras cidades")).toBeInTheDocument();
      expect(document.body.textContent).not.toContain("undefined");
    });

    it("menos de 5 cidades: lista simples, sem busca nem região", () => {
      montar(variant, umaUf.slice(0, 3));
      expect(screen.queryByLabelText("Buscar cidade")).toBeNull();
      expect(document.querySelectorAll("[data-city-nav]")).toHaveLength(3);
    });
  },
);

describe("CitySelector regiões e teclado", () => {
  it("fechado desenha uma linha por região; a região da cidade atual abre sozinha", () => {
    montar("popover", umaUf);
    const regioes = screen.getAllByRole("button", { expanded: false });
    expect(regioes.length).toBe(tamanhos.length - 1);
    const aberta = screen.getByRole("button", { name: "Região 1, 3 cidades" });
    expect(aberta).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(
      screen.getByRole("button", { name: "Região 2, 2 cidades" }),
    );
    expect(screen.getByText("Cidade 10")).toBeInTheDocument();
  });

  it("page mantém as regiões sempre abertas como links", () => {
    montar("page", umaUf, { hrefFor: (s) => `/${s}`, onSelect: undefined });
    expect(screen.getAllByRole("link")).toHaveLength(umaUf.length);
  });

  it("setas, Home e End navegam e Esc devolve o foco ao botão de abertura", () => {
    montar("popover", umaUf);
    const campo = screen.getByLabelText("Buscar cidade");
    campo.focus();
    fireEvent.keyDown(campo, { key: "ArrowDown" });
    const itens = Array.from(
      document.querySelectorAll<HTMLElement>("[data-city-nav]"),
    );
    expect(document.activeElement).toBe(itens[0]);
    fireEvent.keyDown(itens[0], { key: "ArrowDown" });
    expect(document.activeElement).toBe(itens[1]);
    fireEvent.keyDown(itens[1], { key: "End" });
    expect(document.activeElement).toBe(itens[itens.length - 1]);
    fireEvent.keyDown(itens[itens.length - 1], { key: "Home" });
    expect(document.activeElement).toBe(itens[0]);
    fireEvent.keyDown(itens[0], { key: "Escape" });
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: /selecionar município/i }),
    );
    expect(
      screen.queryByRole("region", { name: "Escolher cidade" }),
    ).toBeNull();
  });

  it("sheet é um diálogo modal, trava a rolagem e tem botão Fechar", () => {
    montar("sheet", umaUf);
    expect(screen.getByRole("dialog")).toHaveAttribute("aria-modal", "true");
    expect(document.body.style.overflow).toBe("hidden");
    fireEvent.click(screen.getByRole("button", { name: "Fechar" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.body.style.overflow).not.toBe("hidden");
  });

  it("escolher uma cidade chama onSelect e fecha", () => {
    const { onSelect } = montar("popover", umaUf);
    fireEvent.click(screen.getByText("Cidade 01"));
    expect(onSelect).toHaveBeenCalledWith("cidade-01");
    expect(
      screen.queryByRole("region", { name: "Escolher cidade" }),
    ).toBeNull();
  });

  it("cadastro vazio não quebra", () => {
    montar("page", []);
    expect(screen.getByText("Municípios Integrados")).toBeInTheDocument();
    expect(document.body.textContent).not.toContain("undefined");
  });

  it("~500 cidades: fechado uma linha por região e a busca responde rápido", () => {
    const muitas = Array.from({ length: 500 }, (_, i) =>
      portal(`Cidade ${i}`, "UF-A", `Região ${i % 5}`),
    );
    montar("popover", muitas, { selectedSlug: undefined });
    expect(
      document.querySelectorAll("[data-city-nav][aria-expanded]"),
    ).toHaveLength(5);
    expect(document.querySelectorAll("li")).toHaveLength(0);
    const inicio = performance.now();
    fireEvent.change(screen.getByLabelText("Buscar cidade"), {
      target: { value: "cidade 4" },
    });
    expect(performance.now() - inicio).toBeLessThan(1000);
  });

  it("não usa tokens slate/gray", () => {
    const fonte = readFileSync(
      path.resolve(
        __dirname,
        "../../../packages/ui/src/components/city-selector.tsx",
      ),
      "utf8",
    );
    expect(fonte).not.toMatch(/\b(slate|gray)-\d/);
  });

  it("sem campo de busca (poucas cidades) o foco entra na primeira opção", () => {
    montar("sheet", umaUf.slice(0, 3));
    expect(document.activeElement).toBe(
      document.querySelector("[data-city-nav]"),
    );
  });

  it("Esc fecha o sheet mesmo com o foco no botão Fechar", () => {
    montar("sheet", umaUf);
    const fechar = screen.getByRole("button", { name: "Fechar" });
    fechar.focus();
    fireEvent.keyDown(fechar, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("popover fecha quando o foco sai para fora do painel", () => {
    montar("popover", umaUf);
    const campo = screen.getByLabelText("Buscar cidade");
    fireEvent.blur(campo, {
      relatedTarget: document.body.appendChild(
        document.createElement("button"),
      ),
    });
    expect(
      screen.queryByRole("region", { name: "Escolher cidade" }),
    ).toBeNull();
  });

  it("Ctrl+clique no link não é interceptado", () => {
    const { onSelect } = montar("page", umaUf, { hrefFor: (s) => `/${s}` });
    fireEvent.click(screen.getByRole("link", { name: /Cidade 01/ }), {
      ctrlKey: true,
    });
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("abrir uma região fecha as outras (accordion)", () => {
    montar("popover", umaUf);
    const regiao1 = screen.getByRole("button", { name: "Região 1, 3 cidades" });
    const regiao2 = screen.getByRole("button", { name: "Região 2, 2 cidades" });
    expect(regiao1).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(regiao2);
    expect(regiao2).toHaveAttribute("aria-expanded", "true");
    expect(regiao1).toHaveAttribute("aria-expanded", "false");
  });
});

describe("CitySelector: população", () => {
  it("mostra a população abaixo do nome e nada quando a cidade não tem", () => {
    const comDado = {
      ...portal("Cidade Com", "UF-A", "Região 1"),
      populacaoResidente: 179142,
    };
    const semDado = portal("Cidade Sem", "UF-A", "Região 1");
    montar("page", [comDado, semDado]);
    expect(screen.getByText("179.142 habitantes")).toBeInTheDocument();
    expect(screen.getAllByText(/habitantes/)).toHaveLength(1);
  });
});

describe("CitySelector: população por região e no botão", () => {
  const comPopulacao = (nome: string, populacao: number, regiao: string) => ({
    ...portal(nome, "UF-A", regiao),
    populacaoResidente: populacao,
  });
  const cidades = [
    comPopulacao("Cidade A", 1_500_000, "Região 1"),
    comPopulacao("Cidade B", 900_000, "Região 1"),
    portal("Cidade C", "UF-A", "Região 2"),
    ...["D", "E", "F"].map((n) => portal(`Cidade ${n}`, "UF-A", "Região 3")),
  ];

  it("soma a população da região ao lado do número de cidades e omite quando ninguém tem dado", () => {
    montar("page", cidades);
    expect(
      screen.getByText("2 cidades (2,4 mi habitantes)"),
    ).toBeInTheDocument();
    expect(screen.getByText("1 cidade")).toBeInTheDocument();
    expect(screen.getByText("3 cidades")).toBeInTheDocument();
  });

  it("mostra a população da cidade atual abaixo do nome no botão", () => {
    montar("popover", cidades);
    const botao = screen.getByRole("button", { name: /selecionar município/i });
    expect(within(botao).getByText("1.500.000 habitantes")).toBeInTheDocument();
  });

  it.each(["page", "popover", "sheet"] as const)(
    "o botão da cidade tem cor de texto própria, distinta da linha de população (%s)",
    (variant) => {
      montar(variant, cidades);
      const regiao = screen.queryByRole("button", { name: /^Região 1/ });
      if (regiao?.getAttribute("aria-expanded") === "false") {
        fireEvent.click(regiao);
      }
      const botaoCidade = Array.from(
        document.querySelectorAll("[data-city-nav]"),
      ).find((el) => el.textContent?.includes("Cidade A"));
      expect(botaoCidade).toHaveClass("text-ink");
      expect(
        within(botaoCidade as HTMLElement).getByText("1.500.000 habitantes"),
      ).toHaveClass("text-mute");
    },
  );
});
