import type {
  CategoriaFavorecidoEmenda,
  TipoEmendaFederal,
} from "@transparencia/db";

const TIPO_EMENDA: Record<TipoEmendaFederal, string> = {
  individual_finalidade_definida: "Individual, finalidade definida",
  transferencia_especial: "Individual, transferência especial",
  comissao: "De comissão",
  relator: "De relator",
  bancada: "De bancada",
  nao_informado: "Tipo não informado",
};

const CATEGORIA_FAVORECIDO: Record<CategoriaFavorecidoEmenda, string> = {
  ente_municipal: "Prefeitura ou fundo municipal",
  empresario_individual: "Empresário individual",
  fornecedor: "Empresa ou entidade",
};

export const ROTULO_FAVORECIDO_SEM_NOME = "Favorecido sem nome divulgado";

export const rotuloTipoEmendaFederal = (tipo: TipoEmendaFederal): string =>
  TIPO_EMENDA[tipo] ?? TIPO_EMENDA.nao_informado;

export const rotuloCategoriaFavorecido = (
  categoria: CategoriaFavorecidoEmenda,
): string => CATEGORIA_FAVORECIDO[categoria] ?? CATEGORIA_FAVORECIDO.fornecedor;

/** Nome como a fonte publica; nulo vira o rótulo da categoria, nunca o nome de uma pessoa. */
export const nomeExibicaoFavorecido = (
  nome: string | null,
  categoria: CategoriaFavorecidoEmenda,
): string => {
  if (nome) return nome;
  return categoria === "empresario_individual"
    ? CATEGORIA_FAVORECIDO.empresario_individual
    : ROTULO_FAVORECIDO_SEM_NOME;
};
