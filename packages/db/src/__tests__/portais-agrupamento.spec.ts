import { describe, expect, it } from "vitest";
import {
  cityName,
  type GroupablePortal,
  groupPortaisByUfAndRegiao,
  normalizeSearchText,
} from "../portais-agrupamento";

const portal = (
  nome: string,
  uf?: string,
  regiao?: string,
): GroupablePortal => ({
  portalSlug: nome.toLowerCase().replace(/\W+/g, "-"),
  displayName: `Prefeitura de ${nome}`,
  uf,
  regiao,
});

describe("groupPortaisByUfAndRegiao: população", () => {
  const comPopulacao = (
    nome: string,
    regiao: string,
    populacaoResidente?: number,
  ) => ({ ...portal(nome, "UF-A", regiao), populacaoResidente });

  it("soma a população por região e deixa vazio quando nenhuma cidade tem dado", () => {
    const [grupo] = groupPortaisByUfAndRegiao([
      comPopulacao("Cidade A", "Região 1", 1000),
      comPopulacao("Cidade B", "Região 1", 500),
      comPopulacao("Cidade C", "Região 1"),
      comPopulacao("Cidade D", "Região 2"),
    ]);
    expect(grupo.regions.map((r) => r.populacaoResidenteTotal)).toEqual([
      1500,
      undefined,
    ]);
  });

  it("não mistura população de UFs diferentes", () => {
    const groups = groupPortaisByUfAndRegiao([
      { ...portal("Cidade A", "UF-A", "R"), populacaoResidente: 10 },
      { ...portal("Cidade B", "UF-B", "R"), populacaoResidente: 20 },
    ]);
    expect(
      groups.map((g) => [g.uf, g.regions[0].populacaoResidenteTotal]),
    ).toEqual([
      ["UF-A", 10],
      ["UF-B", 20],
    ]);
  });
});

describe("groupPortaisByUfAndRegiao", () => {
  it("lista vazia devolve estrutura vazia", () => {
    expect(groupPortaisByUfAndRegiao([])).toEqual([]);
  });

  it("92 cidades sintéticas de uma UF em 6 regiões somam 92", () => {
    const sizes = [30, 16, 14, 13, 10, 9];
    const portais = sizes.flatMap((n, r) =>
      Array.from({ length: n }, (_, i) =>
        portal(`Cidade ${r}-${i}`, "UF-A", `Região ${r + 1}`),
      ),
    );
    const [grupo, ...resto] = groupPortaisByUfAndRegiao(portais);
    expect(resto).toEqual([]);
    expect(grupo.totalCities).toBe(92);
    expect(grupo.regions.map((r) => r.cidades.length)).toEqual(sizes);
    expect(grupo.regions.every((r) => !r.withoutHeader)).toBe(true);
  });

  it("ordena UFs, regiões e cidades em pt-BR com acento", () => {
    const groups = groupPortaisByUfAndRegiao([
      portal("Zeta", "UF-B", "Região B"),
      portal("Água Branca", "UF-A", "Região Y"),
      portal("Abelha", "UF-A", "Região Y"),
      portal("Ávila", "UF-A", "Região Y"),
      portal("Mar", "UF-A", "Região X"),
    ]);
    expect(groups.map((g) => g.uf)).toEqual(["UF-A", "UF-B"]);
    expect(groups[0].regions.map((r) => r.nome)).toEqual([
      "Região X",
      "Região Y",
    ]);
    expect(groups[0].regions[1].cidades.map((c) => c.nome)).toEqual([
      "Abelha",
      "Água Branca",
      "Ávila",
    ]);
  });

  it("UF com uma cidade não gera cabeçalho de região", () => {
    const [grupo] = groupPortaisByUfAndRegiao([
      portal("Solo", "UF-C", "Região 1"),
    ]);
    expect(grupo.regions[0].withoutHeader).toBe(true);
    expect(grupo.regions[0].cidades[0].uf).toBe("UF-C");
  });

  it("região com uma cidade em UF maior mantém o cabeçalho", () => {
    const [grupo] = groupPortaisByUfAndRegiao([
      portal("Um", "UF-A", "Região 1"),
      portal("Dois", "UF-A", "Região 2"),
    ]);
    expect(grupo.regions.map((r) => r.withoutHeader)).toEqual([false, false]);
  });

  it("cidade sem região vai para o grupo sem região, por último", () => {
    const [grupo] = groupPortaisByUfAndRegiao([
      portal("Sem", "UF-A"),
      portal("Com", "UF-A", "Região 1"),
      portal("Vazia", "UF-A", "  "),
    ]);
    expect(grupo.regions.map((r) => r.withoutRegion)).toEqual([false, true]);
    expect(grupo.regions[1].cidades.map((c) => c.nome)).toEqual([
      "Sem",
      "Vazia",
    ]);
    expect(grupo.regions[1].nome).toBe("");
  });

  it("aceita nomes com 'de', 'da', apóstrofo e longos", () => {
    const longo =
      "Cidade com um nome muito longo que passa de quarenta caracteres";
    const [grupo] = groupPortaisByUfAndRegiao([
      portal("Santa Bárbara d'Oeste", "UF-A", "Região 1"),
      portal(longo, "UF-A", "Região 1"),
    ]);
    expect(grupo.regions[0].cidades.map((c) => c.nome)).toContain(longo);
    expect(cityName("Prefeitura Municipal da Barra")).toBe("Barra");
  });

  it("não muda a lista original", () => {
    const input = [portal("B", "UF-A", "R"), portal("A", "UF-A", "R")];
    const copy = [...input];
    groupPortaisByUfAndRegiao(input);
    expect(input).toEqual(copy);
  });
});

describe("normalizarTextoBusca", () => {
  it("ignora acento, caixa e espaços nas pontas", () => {
    expect(normalizeSearchText("  São João  ")).toBe("sao joao");
    expect(normalizeSearchText("SÃO JOÃO")).toBe(
      normalizeSearchText("sao joao"),
    );
  });
});

describe("desempenho", () => {
  it("agrupa ~500 cidades de uma UF rapidamente", () => {
    const portais = Array.from({ length: 500 }, (_, i) =>
      portal(`Cidade ${i}`, "UF-A", `Região ${i % 5}`),
    );
    const start = performance.now();
    const [grupo] = groupPortaisByUfAndRegiao(portais);
    expect(performance.now() - start).toBeLessThan(100);
    expect(grupo.regions).toHaveLength(5);
  });
});
