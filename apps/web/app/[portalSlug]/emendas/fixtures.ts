import type {
  EmendaFederalDTO,
  EmendasFederaisDTO,
  EmendasFederaisFavorecidosDTO,
} from "@transparencia/db";

export const emendaComRecebido: EmendaFederalDTO = {
  codigoEmenda: "203100000001",
  ano: 2031,
  origem: "federal",
  tipoEmenda: "transferencia_especial",
  nomeAutorEmenda: "MARCOS SOARES",
  nomeAcao: "APOIO A MANUTENCAO DE UNIDADES DE SAUDE",
  nomePrograma: "FORTALECIMENTO DO SISTEMA UNICO DE SAUDE (SUS)",
  nomeSubfuncao: "Atenção básica",
  instrumentos: [],
  codigoFuncao: "10",
  nomeFuncao: "Saúde",
  valorInformadoPorMunicipio: true,
  empenhadoEmenda: 100,
  liquidadoEmenda: 80,
  pagoEmenda: 50,
  recebidoFavorecido: 200,
  recebidoOutrosFavorecidos: 40,
  chegouComBaseNoRecebido: true,
  ultimoMesRecebimento: "2031-03-01",
  quantidadePlanos: 0,
  objetoPlano: null,
};

export const emendaMultipla: EmendaFederalDTO = {
  ...emendaComRecebido,
  codigoEmenda: "203100000002",
  nomeAutorEmenda: null,
  nomeAcao: null,
  nomePrograma: null,
  nomeSubfuncao: null,
  codigoFuncao: null,
  nomeFuncao: null,
  valorInformadoPorMunicipio: false,
  empenhadoEmenda: null,
  liquidadoEmenda: null,
  pagoEmenda: null,
  recebidoFavorecido: null,
  recebidoOutrosFavorecidos: null,
  chegouComBaseNoRecebido: false,
};

export const makeEmendas = (
  emendas: EmendaFederalDTO[] = [emendaComRecebido, emendaMultipla],
): EmendasFederaisDTO => ({
  fonte: "emendas_federais",
  origem: "federal",
  conferenciaMunicipal: "nao_disponivel",
  dataArquivo: "2031-04-01",
  periodo: { anoMin: 2030, anoMax: 2031 },
  avisoConferencia:
    "O portal não conseguiu comparar estes valores com os da Prefeitura. Fonte: Portal da Transparência (CGU), arquivo de 01/04/2031.",
  rotulos: {
    pagoEmenda: "Pago segundo a União",
    recebidoFavorecido: "Recebido pela Prefeitura e pelos fundos municipais",
    recebidoOutrosFavorecidos: "Pago a empresas e entidades da cidade",
    naoInformadoPorMunicipio:
      "Não informado por município: a União não separa quanto cabe a cada cidade",
  },
  emendas,
  totais: {
    quantidadeEmendas: emendas.length,
    quantidadeChegou: emendas.filter((e) => e.chegouComBaseNoRecebido).length,
    pagoEmenda: emendas.reduce((t, e) => t + (e.pagoEmenda ?? 0), 0),
    recebidoFavorecido: emendas.reduce(
      (t, e) => t + (e.recebidoFavorecido ?? 0),
      0,
    ),
    recebidoOutrosFavorecidos: emendas.reduce(
      (t, e) => t + (e.recebidoOutrosFavorecidos ?? 0),
      0,
    ),
  },
  notaConciliacao: "Receber o dinheiro não é o mesmo que gastá-lo.",
});

export const makeFavorecidos = (): EmendasFederaisFavorecidosDTO => ({
  dataArquivo: "2031-04-01",
  entesMunicipais: [
    {
      documentoFavorecido: "11111111000111",
      nomeFavorecido: "FUNDO MUNICIPAL DE TESTE",
      recebidoFavorecido: 200,
      quantidadeEmendas: 1,
    },
  ],
  fornecedores: [
    {
      codigoEmenda: "203100000001",
      documentoFavorecido: "22222222000122",
      nomeFavorecido: "EMPRESA X LTDA",
      categoria: "fornecedor",
      naturezaJuridicaCodigo: "sociedade_empresaria_limitada",
      recebidoFavorecido: 30,
      primeiroMesPagamento: "2031-03-01",
      ultimoMesPagamento: "2031-03-01",
    },
    {
      codigoEmenda: "203100000001",
      documentoFavorecido: "33333333000133",
      nomeFavorecido: null,
      categoria: "empresario_individual",
      naturezaJuridicaCodigo: "empresario_individual",
      recebidoFavorecido: 10,
      primeiroMesPagamento: "2031-03-01",
      ultimoMesPagamento: "2031-03-01",
    },
  ],
  totais: {
    recebidoEntesMunicipais: 200,
    recebidoFornecedores: 40,
    quantidadeFornecedores: 2,
  },
});
