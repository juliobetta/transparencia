/** Compras por página na lista única do PNCP. */
export const COMPRAS_POR_PAGINA = 25;

/** Parâmetros da URL (`?q`, `?modalidade`, `?situacao`, `?valorMin`, `?valorMax`, `?pagina`), como chegam do Next. */
export interface ComprasPncpSearchParams {
  q?: string | string[];
  modalidade?: string | string[];
  situacao?: string | string[];
  valorMin?: string | string[];
  valorMax?: string | string[];
  pagina?: string | string[];
}

type ValorDaUrl = string | string[] | undefined;

/** Parâmetro repetido na URL: vale o primeiro. */
const primeiroValor = (valor: ValorDaUrl): string | undefined =>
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

const LIMITE_BUSCA = 100;
const CODIGO_VALIDO = /^[a-z0-9_]{1,80}$/;

const textoOuNada = (valor: string | undefined): string | undefined =>
  valor?.trim().slice(0, LIMITE_BUSCA) || undefined;

const codigoOuNada = (valor: string | undefined): string | undefined =>
  valor && CODIGO_VALIDO.test(valor) ? valor : undefined;

const valorEmReais = (valor: string | undefined): number | undefined => {
  if (valor === undefined || valor.trim() === "") return undefined;
  const numero = Number(valor);
  return Number.isFinite(numero) && numero >= 0 ? numero : undefined;
};

const numeroDaPagina = (valor: string | undefined): number => {
  const numero = Number(valor);
  return Number.isInteger(numero) && numero >= 1 ? numero : 1;
};

/** URL é entrada do usuário: valor fora do formato é ignorado, nunca vira erro. */
export function parseComprasPncpFiltros(
  searchParams: ComprasPncpSearchParams,
): ComprasPncpFiltros {
  return {
    busca: textoOuNada(primeiroValor(searchParams.q)),
    modalidade: codigoOuNada(primeiroValor(searchParams.modalidade)),
    situacao: codigoOuNada(primeiroValor(searchParams.situacao)),
    valorMinimo: valorEmReais(primeiroValor(searchParams.valorMin)),
    valorMaximo: valorEmReais(primeiroValor(searchParams.valorMax)),
    pagina: numeroDaPagina(primeiroValor(searchParams.pagina)),
  };
}

/** Quantos filtros o cidadão aplicou (a página não conta); alimenta o contador do botão "Filtrar". */
export const contarFiltrosAtivos = (filtros: ComprasPncpFiltros): number =>
  [
    filtros.busca,
    filtros.modalidade,
    filtros.situacao,
    filtros.valorMinimo,
    filtros.valorMaximo,
  ].filter((valor) => valor !== undefined).length;
