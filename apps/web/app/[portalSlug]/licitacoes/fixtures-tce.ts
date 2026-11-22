import type {
  ComprasPncpDTO,
  ContratosLicitacoesTceDTO,
  ContratoTceDTO,
} from "@transparencia/db";

export const contratoPessoaJuridica: ContratoTceDTO = {
  idRegistro: "c1",
  ano: 2031,
  unidadeGestora: "24",
  contratoNumero: "0001/2031",
  tipoFornecedor: "pessoa_juridica",
  fornecedorNome: "Fornecedor Exemplo LTDA",
  fornecedorDocumento: "12345678000190",
  modalidade: "pregao_eletronico",
  tipoContrato: "servicos",
  objeto: null,
  dataAssinatura: "2031-02-01",
  dataVencimento: null,
  valorContrato: 1000,
  empenhadoContrato: 1000,
  liquidadoContrato: 500,
  pagoContrato: 500,
  percentualPagoContrato: 50,
  valorAConferir: false,
  motivoValorAConferir: null,
};

export const contratoPessoaFisicaEmConferencia: ContratoTceDTO = {
  ...contratoPessoaJuridica,
  idRegistro: "c2",
  contratoNumero: "0002/2031",
  tipoFornecedor: "pessoa_fisica",
  fornecedorNome: null,
  fornecedorDocumento: null,
  valorContrato: 100,
  pagoContrato: 5000,
  percentualPagoContrato: null,
  valorAConferir: true,
  motivoValorAConferir: "pago_acima_da_escala",
};

export function makeTce(
  overrides: Partial<ContratosLicitacoesTceDTO> = {},
): ContratosLicitacoesTceDTO {
  return {
    fonte: "tce_estadual",
    declaradoPeloMunicipio: true,
    contratos: [contratoPessoaJuridica],
    licitacoes: [],
    contratosTruncados: false,
    licitacoesTruncadas: false,
    totais: {
      quantidadeContratos: 1,
      valorContrato: 1000,
      empenhadoContrato: 1000,
      liquidadoContrato: 500,
      pagoContrato: 500,
      pagoContratoSemConferir: 500,
      quantidadeValorAConferir: 0,
      quantidadeLicitacoes: 0,
      quantidadeLicitacoesSigilosas: 0,
      valorEstimadoLicitacoes: 0,
    },
    completude: {
      estimativa: true,
      parcial: false,
      anos: [],
      explicacao: "Estimativa: explicação do cálculo.",
    },
    ...overrides,
  };
}

export function makePncp(
  overrides: Partial<ComprasPncpDTO> = {},
): ComprasPncpDTO {
  return {
    fonte: "pncp",
    declaradoPeloMunicipio: true,
    compras: [],
    comprasTruncadas: false,
    totais: { quantidadeCompras: 0, valorEstimado: 0, valorHomologado: 0 },
    ...overrides,
  };
}
