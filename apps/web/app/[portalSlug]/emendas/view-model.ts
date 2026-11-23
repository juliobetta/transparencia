import type {
  EmendaFederalDTO,
  EmendasFederaisDTO,
  EmendasFederaisFavorecidosDTO,
  EnteMunicipalEmendaDTO,
  FavorecidoEmendaDTO,
  InstrumentoEmendaDTO,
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

/** Convênio ou parceria da emenda com os textos como a tela mostra. */
export interface InstrumentoEmendaLinha extends InstrumentoEmendaDTO {
  tipoRotulo: string;
  objetoExibicao: string | null;
  /** Período em que o instrumento vale: publicação do convênio, ou início e fim da execução da parceria. */
  dataInicio: string | null;
}

/** Linha da lista de emendas: só rótulos e agrupamentos de exibição; nenhuma conta nova. */
export interface EmendaFederalLinha extends EmendaFederalDTO {
  instrumentos: InstrumentoEmendaLinha[];
  tipoRotulo: string;
  /** Autor da emenda como a tela mostra; nulo quando a fonte não informa (a tela explica a ausência conforme o tipo da emenda). */
  autorExibicao: string | null;
  /** Finalidade que a União registra (ação, programa e subfunção), em texto legível; nulo quando a fonte não traz. */
  finalidadeExibicao: string | null;
  programaExibicao: string | null;
  subfuncaoExibicao: string | null;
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

/** Nome de parlamentar em maiúsculas e minúsculas (cada autor, se houver mais de um); bancada e comissão aparecem como a fonte traz. */
const autorDaEmenda = (nome: string | null): string | null => {
  if (!nome) return null;
  return nome
    .split("; ")
    .map((parte) =>
      /^(bancada|comiss)/i.test(parte) ? parte : toTitleCase(parte),
    )
    .join("; ");
};

/** A fonte traz a finalidade em MAIÚSCULAS: vira frase (primeira letra maiúscula); texto que já vem misto fica como está. */
const textoLegivel = (texto: string | null): string | null => {
  if (!texto) return null;
  if (texto !== texto.toUpperCase()) return texto;
  // Siglas entre parênteses, como "(SUS)", ficam em maiúsculas.
  const minusculo = texto.replace(/\([^)]*\)|[^(]+/g, (parte) =>
    parte.startsWith("(") ? parte : parte.toLowerCase(),
  );
  return minusculo.charAt(0).toUpperCase() + minusculo.slice(1);
};

const ROTULO_INSTRUMENTO: Record<InstrumentoEmendaDTO["tipo"], string> = {
  convenio: "Convênio",
  parceria: "Parceria",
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
      finalidadeExibicao: textoLegivel(emenda.nomeAcao),
      programaExibicao: textoLegivel(emenda.nomePrograma),
      subfuncaoExibicao: textoLegivel(emenda.nomeSubfuncao),
      instrumentos: emenda.instrumentos.map((instrumento) => ({
        ...instrumento,
        tipoRotulo: ROTULO_INSTRUMENTO[instrumento.tipo],
        objetoExibicao: textoLegivel(instrumento.objeto),
      })),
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
