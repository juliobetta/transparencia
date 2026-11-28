/** Compras por página na lista única do PNCP. */
export const PURCHASES_PER_PAGE = 25;

/** Parâmetros da URL (`?q`, `?modalidade`, `?situacao`, `?valorMin`, `?valorMax`, `?pagina`), como chegam do Next. */
export interface ComprasPncpSearchParams {
  q?: string | string[];
  modalidade?: string | string[];
  situacao?: string | string[];
  valorMin?: string | string[];
  valorMax?: string | string[];
  pagina?: string | string[];
}

type UrlValue = string | string[] | undefined;

/** Parâmetro repetido na URL: vale o primeiro. */
const firstValue = (valor: UrlValue): string | undefined =>
  Array.isArray(valor) ? valor[0] : valor;

export interface ComprasPncpFiltros {
  busca?: string;
  modalidade?: string;
  situacao?: string;
  valorMinimo?: number;
  valorMaximo?: number;
  /** Começa em 1; valor inválido vira 1. */
  pagina: number;
}

const SEARCH_LIMIT = 100;
const CODE_PATTERN = /^[a-z0-9_]{1,80}$/;

const textOrUndefined = (valor: string | undefined): string | undefined =>
  valor?.trim().slice(0, SEARCH_LIMIT) || undefined;

const codeOrUndefined = (valor: string | undefined): string | undefined =>
  valor && CODE_PATTERN.test(valor) ? valor : undefined;

const reaisOrUndefined = (valor: string | undefined): number | undefined => {
  if (valor === undefined || valor.trim() === "") return undefined;
  const numero = Number(valor);
  return Number.isFinite(numero) && numero >= 0 ? numero : undefined;
};

const pageNumber = (valor: string | undefined): number => {
  const numero = Number(valor);
  return Number.isInteger(numero) && numero >= 1 ? numero : 1;
};

/** URL é entrada do usuário: valor fora do formato é ignorado, nunca vira erro. */
export function parseComprasPncpFiltros(
  searchParams: ComprasPncpSearchParams,
): ComprasPncpFiltros {
  return {
    busca: textOrUndefined(firstValue(searchParams.q)),
    modalidade: codeOrUndefined(firstValue(searchParams.modalidade)),
    situacao: codeOrUndefined(firstValue(searchParams.situacao)),
    valorMinimo: reaisOrUndefined(firstValue(searchParams.valorMin)),
    valorMaximo: reaisOrUndefined(firstValue(searchParams.valorMax)),
    pagina: pageNumber(firstValue(searchParams.pagina)),
  };
}

/** Quantos filtros o cidadão aplicou (a página não conta); alimenta o contador do botão "Filtrar". */
export const countActiveFilters = (filtros: ComprasPncpFiltros): number =>
  [
    filtros.busca,
    filtros.modalidade,
    filtros.situacao,
    filtros.valorMinimo,
    filtros.valorMaximo,
  ].filter((valor) => valor !== undefined).length;
