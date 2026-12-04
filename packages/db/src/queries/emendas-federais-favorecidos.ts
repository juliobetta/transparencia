import { sql } from "kysely";
import { db } from "../client";

export type CategoriaFavorecidoEmenda =
  | "ente_municipal"
  | "empresario_individual"
  | "fornecedor";

/** Quem recebeu, somando os meses de uma emenda; só pessoa jurídica (pessoa física não entra no mart). */
export interface FavorecidoEmendaDTO {
  codigoEmenda: string;
  documentoFavorecido: string;
  /** Nulo quando o nome seria dado de pessoa natural: a tela mostra só a categoria e o CNPJ. */
  nomeFavorecido: string | null;
  categoria: CategoriaFavorecidoEmenda;
  naturezaJuridicaCodigo: string;
  recebidoFavorecido: number;
  primeiroMesPagamento: string;
  ultimoMesPagamento: string;
}

/** Prefeitura, fundos e demais entes municipais, somando todas as emendas. */
export interface EnteMunicipalEmendaDTO {
  documentoFavorecido: string;
  nomeFavorecido: string | null;
  recebidoFavorecido: number;
  quantidadeEmendas: number;
}

export interface EmendasFederaisFavorecidosDTO {
  /** Data do arquivo da União de onde vêm os valores; nulo sem nenhum pagamento. */
  dataArquivo: string | null;
  entesMunicipais: EnteMunicipalEmendaDTO[];
  /** Empresas e entidades da cidade, uma linha por emenda e favorecido. */
  fornecedores: FavorecidoEmendaDTO[];
  totais: {
    /** Cada total soma só o recebido: nunca se soma ao pago do arquivo principal. */
    recebidoEntesMunicipais: number;
    recebidoFornecedores: number;
    quantidadeFornecedores: number;
  };
}

export interface GetEmendasFederaisFavorecidosParams {
  portalSlug: string;
  /** Ano do pagamento: só os pagamentos do ano. */
  ano?: number;
  /** Só pagamentos de emendas desta função orçamentária (ex.: "10" Saúde); emenda sem função fica de fora. */
  codigoFuncao?: string;
}

const semPagamentos: EmendasFederaisFavorecidosDTO = {
  dataArquivo: null,
  entesMunicipais: [],
  fornecedores: [],
  totais: {
    recebidoEntesMunicipais: 0,
    recebidoFornecedores: 0,
    quantidadeFornecedores: 0,
  },
};

const somar = (valores: number[]): number =>
  valores.reduce((total, valor) => total + valor, 0);

const agruparPor = <T>(
  itens: T[],
  chave: (item: T) => string,
): Map<string, T[]> =>
  itens.reduce((grupos, item) => {
    const grupo = grupos.get(chave(item)) ?? [];
    return grupos.set(chave(item), [...grupo, item]);
  }, new Map<string, T[]>());

/** Quem recebeu o dinheiro das emendas federais na cidade: entes municipais em destaque e fornecedores à parte. */
export async function getEmendasFederaisFavorecidos({
  portalSlug,
  ano,
  codigoFuncao,
}: GetEmendasFederaisFavorecidosParams): Promise<EmendasFederaisFavorecidosDTO> {
  if (typeof portalSlug !== "string" || portalSlug.trim() === "") {
    return semPagamentos;
  }

  const linhas = await db
    .selectFrom("fct_emendas_federais_favorecido")
    .select([
      "codigo_emenda",
      "documento_favorecido",
      "nome_favorecido",
      "categoria_favorecido",
      "natureza_juridica_codigo",
      "recebido_favorecido",
      sql<string>`mes_pagamento::text`.as("mes_pagamento"),
      sql<string | null>`data_arquivo::text`.as("data_arquivo"),
    ])
    .where("portal_slug", "=", portalSlug)
    .$if(ano !== undefined, (qb) =>
      qb.where("ano_pagamento", "=", ano as number),
    )
    .$if(codigoFuncao !== undefined, (qb) =>
      qb.where(
        "codigo_emenda",
        "in",
        db
          .selectFrom("fct_emendas_federais")
          .select("codigo_emenda")
          .where("portal_slug", "=", portalSlug)
          .where("codigo_funcao", "=", codigoFuncao as string),
      ),
    )
    .orderBy("codigo_emenda")
    .orderBy("documento_favorecido")
    .orderBy("mes_pagamento")
    .execute();

  const pagamentos = linhas.map((linha) => ({
    codigoEmenda: String(linha.codigo_emenda),
    documentoFavorecido: String(linha.documento_favorecido),
    nomeFavorecido: (linha.nome_favorecido as string | null) ?? null,
    categoria: linha.categoria_favorecido as CategoriaFavorecidoEmenda,
    naturezaJuridicaCodigo: String(linha.natureza_juridica_codigo),
    recebidoFavorecido: Number(linha.recebido_favorecido),
    mesPagamento: String(linha.mes_pagamento),
  }));

  const entesPorDocumento = agruparPor(
    pagamentos.filter((pagamento) => pagamento.categoria === "ente_municipal"),
    (pagamento) => pagamento.documentoFavorecido,
  );
  const entesMunicipais: EnteMunicipalEmendaDTO[] = [
    ...entesPorDocumento.values(),
  ]
    .map((grupo) => ({
      documentoFavorecido: grupo[0].documentoFavorecido,
      nomeFavorecido: grupo[0].nomeFavorecido,
      recebidoFavorecido: somar(grupo.map((g) => g.recebidoFavorecido)),
      quantidadeEmendas: new Set(grupo.map((g) => g.codigoEmenda)).size,
    }))
    .sort((a, b) => b.recebidoFavorecido - a.recebidoFavorecido);

  const fornecedoresPorEmenda = agruparPor(
    pagamentos.filter((pagamento) => pagamento.categoria !== "ente_municipal"),
    (pagamento) => `${pagamento.codigoEmenda}|${pagamento.documentoFavorecido}`,
  );
  const fornecedores: FavorecidoEmendaDTO[] = [
    ...fornecedoresPorEmenda.values(),
  ]
    .map((grupo) => {
      const meses = grupo.map((g) => g.mesPagamento).sort();
      return {
        codigoEmenda: grupo[0].codigoEmenda,
        documentoFavorecido: grupo[0].documentoFavorecido,
        nomeFavorecido: grupo[0].nomeFavorecido,
        categoria: grupo[0].categoria,
        naturezaJuridicaCodigo: grupo[0].naturezaJuridicaCodigo,
        recebidoFavorecido: somar(grupo.map((g) => g.recebidoFavorecido)),
        primeiroMesPagamento: meses[0],
        ultimoMesPagamento: meses[meses.length - 1],
      };
    })
    .sort((a, b) => b.recebidoFavorecido - a.recebidoFavorecido);

  return {
    dataArquivo:
      linhas
        .map((linha) => linha.data_arquivo)
        .filter((data): data is string => data !== null)
        .sort()
        .at(-1) ?? null,
    entesMunicipais,
    fornecedores,
    totais: {
      recebidoEntesMunicipais: somar(
        entesMunicipais.map((ente) => ente.recebidoFavorecido),
      ),
      recebidoFornecedores: somar(
        fornecedores.map((fornecedor) => fornecedor.recebidoFavorecido),
      ),
      quantidadeFornecedores: fornecedores.length,
    },
  };
}
