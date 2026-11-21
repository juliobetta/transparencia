import type {
  EmendaFederalDTO,
  EmendasFederaisDTO,
  EmendasFederaisFavorecidosDTO,
  EnteMunicipalEmendaDTO,
  FavorecidoEmendaDTO,
} from "@transparencia/db";
import { toTitleCase } from "@transparencia/ui";
import {
  nomeExibicaoFavorecido,
  rotuloCategoriaFavorecido,
  rotuloTipoEmendaFederal,
} from "@/lib/rotulos-emendas-federais";
import type { RawEmendasFederaisData } from "./loader";

export interface FornecedorEmendaLinha extends FavorecidoEmendaDTO {
  nomeExibicao: string;
  categoriaRotulo: string;
}

export interface EnteMunicipalLinha extends EnteMunicipalEmendaDTO {
  nomeExibicao: string;
}

/** Linha da lista de emendas: só rótulos e agrupamentos de exibição; nenhuma conta nova. */
export interface EmendaFederalLinha extends EmendaFederalDTO {
  tipoRotulo: string;
  /** Autor da emenda como a tela mostra; nulo quando a fonte não informa (a tela diz "Autor não informado"). */
  autorExibicao: string | null;
  fornecedores: FornecedorEmendaLinha[];
}

export interface EmendasFederaisViewModel {
  portalSlug: string;
  selectedYear?: number;
  emendas: EmendasFederaisDTO;
  linhas: EmendaFederalLinha[];
  entesMunicipais: EnteMunicipalLinha[];
  favorecidos: EmendasFederaisFavorecidosDTO | null;
  /** Nenhum valor recebido por ente municipal: a tela mostra "—" com a causa, nunca "R$ 0". */
  semRecebido: boolean;
  semEmendas: boolean;
}

/** Nome de parlamentar em maiúsculas e minúsculas; bancada e comissão aparecem como a fonte traz. */
const autorDaEmenda = (nome: string | null): string | null => {
  if (!nome) return null;
  return /^(bancada|comiss)/i.test(nome) ? nome : toTitleCase(nome);
};

const linhaFornecedor = (
  fornecedor: FavorecidoEmendaDTO,
): FornecedorEmendaLinha => ({
  ...fornecedor,
  nomeExibicao: nomeExibicaoFavorecido(
    fornecedor.nomeFavorecido,
    fornecedor.categoria,
  ),
  categoriaRotulo: rotuloCategoriaFavorecido(fornecedor.categoria),
});

export function buildEmendasFederaisViewModel({
  portalSlug,
  selectedYear,
  emendas,
  favorecidos,
}: RawEmendasFederaisData & {
  emendas: EmendasFederaisDTO;
}): EmendasFederaisViewModel {
  const fornecedoresPorEmenda = (favorecidos?.fornecedores ?? []).reduce(
    (grupos, fornecedor) =>
      grupos.set(fornecedor.codigoEmenda, [
        ...(grupos.get(fornecedor.codigoEmenda) ?? []),
        linhaFornecedor(fornecedor),
      ]),
    new Map<string, FornecedorEmendaLinha[]>(),
  );
  return {
    portalSlug,
    selectedYear,
    emendas,
    favorecidos,
    linhas: emendas.emendas.map((emenda) => ({
      ...emenda,
      tipoRotulo: rotuloTipoEmendaFederal(emenda.tipoEmenda),
      autorExibicao: autorDaEmenda(emenda.nomeAutorEmenda),
      fornecedores: fornecedoresPorEmenda.get(emenda.codigoEmenda) ?? [],
    })),
    entesMunicipais: (favorecidos?.entesMunicipais ?? []).map((ente) => ({
      ...ente,
      nomeExibicao: nomeExibicaoFavorecido(
        ente.nomeFavorecido,
        "ente_municipal",
      ),
    })),
    semRecebido: emendas.totais.quantidadeChegou === 0,
    semEmendas: emendas.totais.quantidadeEmendas === 0,
  };
}
