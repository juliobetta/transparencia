import type {
  CompraPncpDTO,
  ComprasPncpDTO,
  ContratosLicitacoesTceDTO,
  ContratoTceDTO,
  LicitacaoTceDTO,
  OpcoesFiltroComprasPncpDTO,
} from "@transparencia/db";
import type { ContratoDetalhesData } from "@/components/contrato-detalhes-modal";
import {
  type ComprasPncpFiltros,
  parseComprasPncpFiltros,
} from "@/lib/compras-pncp-filtros";
import {
  rotuloModalidade,
  rotuloSituacaoCompra,
  rotuloTipoContrato,
} from "@/lib/rotulos-contratacao";
import type { RawContratosTceData } from "./loader-tce";

const SEM_VALOR = "—";
const ROTULO_PESSOA_FISICA = "Pessoa física";
const ROTULO_VALOR_EM_CONFERENCIA = "Valor em conferência";

/** Linha da lista de contratos: só rótulos traduzidos e campos de exibição; nenhum cálculo. */
export interface ContratoTceLinha extends ContratoTceDTO {
  numeroExibicao: string;
  fornecedorExibicao: string;
  modalidadeRotulo: string;
  tipoRotulo: string;
  situacaoValorRotulo: string;
  /** Mesmo formato do modal das cidades com portal municipal; o que a fonte não traz fica ausente. */
  detalhes: ContratoDetalhesData;
}

export interface LicitacaoTceLinha extends LicitacaoTceDTO {
  processoExibicao: string;
  modalidadeRotulo: string;
}

export interface CompraPncpLinha extends CompraPncpDTO {
  numeroExibicao: string;
  modalidadeRotulo: string;
  situacaoRotulo: string;
  /** "Abertura das propostas" ou "Publicado em", conforme o código de `dataPrincipal`; nunca uma data sob o rótulo errado. */
  dataRotulo: string;
  /** Data principal em ISO para exibir e ordenar; vazia quando a compra não tem nenhuma das duas. */
  dataExibicao: string;
}

export interface ContratosTceViewModel {
  selectedYear: number;
  portalSlug: string;
  /** Com contratos marcados "a conferir" a tela mostra o pago com e sem eles; sem marcados, um só. */
  doisTotais: boolean;
  tce: ContratosLicitacoesTceDTO;
  contratos: ContratoTceLinha[];
  licitacoes: LicitacaoTceLinha[];
  /** Contratos com selo, com valor do contrato e pago lado a lado (só os da lista mostrada). */
  contratosEmConferencia: ContratoTceLinha[];
  /** Sem contratos no ano: a tela mostra "—" com a causa, nunca "R$ 0". */
  semContratos: boolean;
  semLicitacoes: boolean;
  completudeParcial: boolean;
  pncp: ComprasPncpDTO | null;
  comprasPncp: CompraPncpLinha[];
  semComprasPncp: boolean;
  /** Último ano com compras do município; usado quando o ano pedido vem vazio. */
  ultimoAnoComComprasPncp: number | null;
  /** Filtros e página lidos da URL; a lista do PNCP já veio filtrada por eles. */
  filtrosPncp: ComprasPncpFiltros;
  /** Primeiro ano com compras no PNCP; base do aviso de cobertura. */
  primeiroAnoPncp: number | null;
  opcoesFiltroPncp: OpcoesFiltroComprasPncpDTO;
  /** Compra do deep link `?compra=`; abre o modal mesmo fora da página atual. */
  compraEmDestaque: CompraPncpLinha | null;
  /** `?compra=` sem compra correspondente: a tela avisa. */
  compraNaoEncontrada: boolean;
}

const detalhesDoContrato = (
  contrato: ContratoTceDTO,
  portalSlug: string,
  fornecedorExibicao: string,
): ContratoDetalhesData => ({
  contratoServicoId: contrato.idRegistro,
  portalSlug,
  ano: contrato.ano,
  contratoNumero: contrato.contratoNumero ?? undefined,
  fornecedorNome: fornecedorExibicao,
  fornecedorCnpj: contrato.fornecedorDocumento ?? "",
  objetoDescricao: contrato.objeto ?? "",
  dataInicio: null,
  vencimentoAtual: contrato.dataVencimento,
  valorContrato: contrato.valorContrato,
  totalEmpenhado: contrato.empenhadoContrato,
  totalLiquidado: contrato.liquidadoContrato,
  totalPago: contrato.pagoContrato,
  valorEmConferencia: contrato.valorAConferir,
  fornecedorOculto: contrato.tipoFornecedor === "pessoa_fisica",
});

const linhaContrato =
  (portalSlug: string) =>
  (contrato: ContratoTceDTO): ContratoTceLinha => {
    const fornecedorExibicao =
      contrato.tipoFornecedor === "pessoa_fisica"
        ? ROTULO_PESSOA_FISICA
        : (contrato.fornecedorNome ?? SEM_VALOR);
    return {
      ...contrato,
      numeroExibicao: contrato.contratoNumero ?? SEM_VALOR,
      fornecedorExibicao,
      modalidadeRotulo: rotuloModalidade(contrato.modalidade),
      tipoRotulo: rotuloTipoContrato(contrato.tipoContrato),
      situacaoValorRotulo: contrato.valorAConferir
        ? ROTULO_VALOR_EM_CONFERENCIA
        : "",
      detalhes: detalhesDoContrato(contrato, portalSlug, fornecedorExibicao),
    };
  };

export const linhaLicitacao = (
  licitacao: LicitacaoTceDTO,
): LicitacaoTceLinha => ({
  ...licitacao,
  processoExibicao:
    licitacao.processoLicitatorio ?? licitacao.numeroEdital ?? SEM_VALOR,
  modalidadeRotulo: rotuloModalidade(licitacao.modalidade),
});

const ROTULO_DATA_PRINCIPAL = {
  abertura_propostas: "Abertura das propostas",
  publicacao: "Publicado em",
} as const;

const linhaCompra = (compra: CompraPncpDTO): CompraPncpLinha => ({
  ...compra,
  numeroExibicao:
    compra.processo ?? compra.numeroCompra ?? compra.numeroControlePncp,
  dataRotulo: compra.dataPrincipal
    ? ROTULO_DATA_PRINCIPAL[compra.dataPrincipal.tipo]
    : "",
  dataExibicao: compra.dataPrincipal?.data ?? "",
  modalidadeRotulo: rotuloModalidade(compra.modalidade),
  situacaoRotulo: rotuloSituacaoCompra(compra.situacaoCompra),
});

/** Só organiza o que o `@transparencia/db` entrega: nenhuma conta nova. */
export function buildContratosTceViewModel({
  portalSlug,
  selectedYear,
  tce,
  pncp,
  filtrosPncp = parseComprasPncpFiltros({}),
  primeiroAnoPncp = null,
  opcoesFiltroPncp = { modalidades: [], situacoes: [] },
  compraEmDestaque = null,
  compraNaoEncontrada = false,
}: Pick<RawContratosTceData, "portalSlug" | "selectedYear" | "pncp"> &
  Partial<
    Pick<
      RawContratosTceData,
      | "filtrosPncp"
      | "primeiroAnoPncp"
      | "opcoesFiltroPncp"
      | "compraEmDestaque"
      | "compraNaoEncontrada"
    >
  > & {
    tce: ContratosLicitacoesTceDTO;
  }): ContratosTceViewModel {
  return {
    portalSlug,
    selectedYear,
    doisTotais: tce.totais.quantidadeValorAConferir > 0,
    tce,
    contratos: tce.contratos.map(linhaContrato(portalSlug)),
    licitacoes: tce.licitacoes.map(linhaLicitacao),
    contratosEmConferencia: tce.contratos
      .filter((contrato) => contrato.valorAConferir)
      .map(linhaContrato(portalSlug)),
    semContratos: tce.totais.quantidadeContratos === 0,
    semLicitacoes: tce.totais.quantidadeLicitacoes === 0,
    completudeParcial: tce.completude.parcial,
    pncp,
    comprasPncp: pncp?.compras.map(linhaCompra) ?? [],
    semComprasPncp: pncp !== null && pncp.totais.quantidadeCompras === 0,
    ultimoAnoComComprasPncp: pncp?.ultimoAnoComCompras ?? null,
    filtrosPncp,
    primeiroAnoPncp,
    opcoesFiltroPncp,
    compraEmDestaque: compraEmDestaque ? linhaCompra(compraEmDestaque) : null,
    compraNaoEncontrada,
  };
}
