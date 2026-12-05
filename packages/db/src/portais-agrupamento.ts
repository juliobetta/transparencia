/**
 * Agrupamento puro do cadastro de cidades por UF e região, e normalização da busca por nome.
 * Sem acesso a banco nem a `pg`: pode ser importado por componentes de cliente via
 * `@transparencia/db/src/portais-agrupamento`.
 */

export interface GroupablePortal {
  portalSlug: string;
  displayName: string;
  uf?: string;
  regiao?: string;
  populacaoResidente?: number;
}

export interface GroupedCity<T extends GroupablePortal = GroupablePortal> {
  portal: T;
  /** Nome da cidade sem o prefixo "Prefeitura de". */
  nome: string;
  uf: string;
  /** Nome normalizado (sem acento, minúsculo) para a busca. */
  searchText: string;
}

export interface RegionGroup<T extends GroupablePortal = GroupablePortal> {
  /** Chave estável do grupo dentro da UF. */
  key: string;
  /** Nome da região do cadastro; vazio quando `semRegiao`. */
  nome: string;
  /** Cidades sem região; a tela escolhe o rótulo. */
  withoutRegion: boolean;
  /** UF com uma única cidade: a cidade aparece direto, sem cabeçalho de região. */
  withoutHeader: boolean;
  cidades: GroupedCity<T>[];
  /** Soma da população das cidades do grupo; ausente quando nenhuma tem população. */
  populacaoResidenteTotal?: number;
}

export interface UfGroup<T extends GroupablePortal = GroupablePortal> {
  uf: string;
  totalCities: number;
  regions: RegionGroup<T>[];
}

/** Contrato que a tela recebe: o agrupamento e a normalização vêm da camada de dados. */
export interface CityGrouper<T extends GroupablePortal = GroupablePortal> {
  group: (portais: T[]) => UfGroup<T>[];
  normalizeSearch: (text: string) => string;
}

const collator = new Intl.Collator("pt-BR", { sensitivity: "base" });
const compareText = (a: string, b: string): number => {
  const byCollation = collator.compare(a, b);
  if (byCollation !== 0) return byCollation;
  if (a === b) return 0;
  return a < b ? -1 : 1;
};

/** Região vazia (sem região) vem por último. */
const compareRegion = (a: string, b: string): number => {
  if (a === b) return 0;
  if (a === "") return 1;
  if (b === "") return -1;
  return compareText(a, b);
};

const prefixoPrefeitura = /^Prefeitura( Municipal)? (de|do|da|dos|das)\s+/i;

export const cityName = (displayName: string): string =>
  displayName.replace(prefixoPrefeitura, "").trim();

/** Sem acento, sem diferenciar maiúsculas e sem espaços nas pontas. */
export const normalizeSearchText = (text: string): string =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

const sumPopulation = (cidades: GroupedCity[]): number | undefined => {
  const total = cidades.reduce(
    (sum, cidade) => sum + (cidade.portal.populacaoResidente ?? 0),
    0,
  );
  return total > 0 ? total : undefined;
};

export function groupPortaisByUfAndRegiao<T extends GroupablePortal>(
  portais: T[],
): UfGroup<T>[] {
  const cidades: GroupedCity<T>[] = portais.map((portal) => {
    const nome = cityName(portal.displayName);
    return {
      portal,
      nome,
      uf: (portal.uf ?? "").trim(),
      searchText: normalizeSearchText(nome),
    };
  });

  const byUf = cidades.reduce<Map<string, GroupedCity<T>[]>>(
    (acc, cidade) =>
      acc.set(cidade.uf, [...(acc.get(cidade.uf) ?? []), cidade]),
    new Map(),
  );

  return [...byUf.entries()]
    .sort(([a], [b]) => compareText(a, b))
    .map(([uf, inUf]) => {
      const byRegion = inUf.reduce<Map<string, GroupedCity<T>[]>>(
        (acc, cidade) => {
          const regiao = (cidade.portal.regiao ?? "").trim();
          return acc.set(regiao, [...(acc.get(regiao) ?? []), cidade]);
        },
        new Map(),
      );
      const regions: RegionGroup<T>[] = [...byRegion.entries()]
        .sort(([a], [b]) => compareRegion(a, b))
        .map(([regiao, inGroup]) => ({
          key: regiao === "" ? "sem-regiao" : `regiao:${regiao}`,
          nome: regiao,
          withoutRegion: regiao === "",
          withoutHeader: inUf.length === 1,
          cidades: [...inGroup].sort((a, b) => compareText(a.nome, b.nome)),
          populacaoResidenteTotal: sumPopulation(inGroup),
        }));
      return { uf, totalCities: inUf.length, regions };
    });
}

export const cityGrouper: CityGrouper = {
  group: groupPortaisByUfAndRegiao,
  normalizeSearch: normalizeSearchText,
};
