"use client";

import {
  Button,
  fmtCurrency,
  fmtNumber,
  ModalDialog,
  PaginationFooter,
} from "@transparencia/ui";
import { ExternalLink, Search, SlidersHorizontal } from "lucide-react";
import {
  parseAsInteger,
  parseAsString,
  useQueryState,
  useQueryStates,
} from "nuqs";
import { type FormEvent, useEffect, useState, useTransition } from "react";
import type { CompraPncpLinha } from "@/app/[portalSlug]/licitacoes/view-model-tce";
import {
  COMPRAS_POR_PAGINA,
  type ComprasPncpFiltros,
  contarFiltrosAtivos,
} from "@/lib/compras-pncp-filtros";
import {
  rotuloModalidade,
  rotuloSituacaoCompra,
} from "@/lib/rotulos-contratacao";
import {
  CompraPncpModal,
  dataDaCompra,
  LINK_GERAL_PNCP,
  moeda,
  SEM_VALOR,
} from "./compra-pncp-modal";

const CAMPO =
  "border-line bg-page text-ink focus-visible:outline-focus-ring min-h-11 w-full rounded-md border px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2";

export interface ComprasPncpListaProps {
  compras: CompraPncpLinha[];
  totais: { quantidadeCompras: number; valorEstimado: number };
  filtros: ComprasPncpFiltros;
  opcoes: { modalidades: string[]; situacoes: string[] };
  /** Compra do deep link `?compra=` que pode não estar na página atual. */
  compraEmDestaque: CompraPncpLinha | null;
  /** `?compra=` sem compra correspondente: avisa e limpa o parâmetro da URL. */
  compraNaoEncontrada: boolean;
}

interface Rascunho {
  busca: string;
  modalidade: string;
  situacao: string;
  valorMinimo: string;
  valorMaximo: string;
}

const rascunhoDosFiltros = (filtros: ComprasPncpFiltros): Rascunho => ({
  busca: filtros.busca ?? "",
  modalidade: filtros.modalidade ?? "",
  situacao: filtros.situacao ?? "",
  valorMinimo: filtros.valorMinimo?.toString() ?? "",
  valorMaximo: filtros.valorMaximo?.toString() ?? "",
});

interface CamposDeFiltroProps {
  prefixo: string;
  rascunho: Rascunho;
  opcoes: ComprasPncpListaProps["opcoes"];
  aoMudar: (parcial: Partial<Rascunho>) => void;
  comBusca: boolean;
}

function CamposDeFiltro({
  prefixo,
  rascunho,
  opcoes,
  aoMudar,
  comBusca,
}: CamposDeFiltroProps) {
  return (
    <>
      {comBusca && (
        <div className="space-y-1 md:col-span-2">
          <label htmlFor={`${prefixo}-busca`} className="eyebrow">
            Buscar
          </label>
          <div className="relative">
            <Search
              className="text-mute2 pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              id={`${prefixo}-busca`}
              type="search"
              value={rascunho.busca}
              onChange={(e) => aoMudar({ busca: e.target.value })}
              placeholder="Buscar por objeto, número ou fornecedor"
              aria-describedby={`${prefixo}-busca-ajuda`}
              className={`${CAMPO} pl-9`}
            />
          </div>
          <p id={`${prefixo}-busca-ajuda`} className="caption">
            A busca por fornecedor só encontra compras já homologadas, que são
            as que têm vencedor registrado.
          </p>
        </div>
      )}
      <div className="space-y-1">
        <label htmlFor={`${prefixo}-modalidade`} className="eyebrow">
          Modalidade
        </label>
        <select
          id={`${prefixo}-modalidade`}
          value={rascunho.modalidade}
          onChange={(e) => aoMudar({ modalidade: e.target.value })}
          className={CAMPO}
        >
          <option value="">Todas</option>
          {opcoes.modalidades.map((codigo) => (
            <option key={codigo} value={codigo}>
              {rotuloModalidade(codigo)}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1">
        <label htmlFor={`${prefixo}-situacao`} className="eyebrow">
          Situação
        </label>
        <select
          id={`${prefixo}-situacao`}
          value={rascunho.situacao}
          onChange={(e) => aoMudar({ situacao: e.target.value })}
          className={CAMPO}
        >
          <option value="">Todas</option>
          {opcoes.situacoes.map((codigo) => (
            <option key={codigo} value={codigo}>
              {rotuloSituacaoCompra(codigo)}
            </option>
          ))}
        </select>
      </div>
      <fieldset className="grid grid-cols-2 gap-2 md:col-span-2">
        <legend className="eyebrow mb-1">Valor estimado (R$)</legend>
        <input
          aria-label="Valor estimado a partir de"
          inputMode="decimal"
          placeholder="De"
          value={rascunho.valorMinimo}
          onChange={(e) => aoMudar({ valorMinimo: e.target.value })}
          className={CAMPO}
        />
        <input
          aria-label="Valor estimado até"
          inputMode="decimal"
          placeholder="Até"
          value={rascunho.valorMaximo}
          onChange={(e) => aoMudar({ valorMaximo: e.target.value })}
          className={CAMPO}
        />
      </fieldset>
    </>
  );
}

const LINHAS_DO_ESQUELETO = ["a", "b", "c", "d", "e"];
const COLUNAS_DO_ESQUELETO = ["a", "b", "c", "d", "e", "f"];

/** Anuncia o carregamento para leitor de tela; a região fica sempre na página para o aviso ser lido. */
export function AnuncioDeCarregamento({ carregando }: { carregando: boolean }) {
  return (
    <p role="status" className="sr-only">
      {carregando ? "Carregando compras..." : ""}
    </p>
  );
}

/** Linhas de esqueleto com o mesmo número de colunas da tabela. */
export function LinhasEmEsqueleto() {
  return (
    <>
      {LINHAS_DO_ESQUELETO.map((linha) => (
        <tr key={linha}>
          {COLUNAS_DO_ESQUELETO.map((coluna) => (
            <td key={coluna}>
              <div className="bg-line2 h-4 animate-pulse rounded" />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

/** Lista única de compras do PNCP: filtros, página e compra aberta vivem na URL; a consulta é feita no servidor. */
export function ComprasPncpLista({
  compras,
  totais,
  filtros,
  opcoes,
  compraEmDestaque,
  compraNaoEncontrada,
}: ComprasPncpListaProps) {
  const [emTransicao, iniciarTransicao] = useTransition();
  const [, definirUrl] = useQueryStates(
    {
      q: parseAsString,
      modalidade: parseAsString,
      situacao: parseAsString,
      valorMin: parseAsString,
      valorMax: parseAsString,
      pagina: parseAsInteger,
    },
    { shallow: false, startTransition: iniciarTransicao },
  );
  const [compraAberta, definirCompraAberta] = useQueryState(
    "compra",
    parseAsString.withOptions({ shallow: true, history: "push" }),
  );
  const [rascunho, definirRascunho] = useState(() =>
    rascunhoDosFiltros(filtros),
  );
  const [filtroAberto, definirFiltroAberto] = useState(false);
  const filtrosAtivos = contarFiltrosAtivos(filtros);

  useEffect(() => {
    if (compraNaoEncontrada && compraAberta !== null) {
      definirCompraAberta(null, { history: "replace" });
    }
  }, [compraNaoEncontrada, compraAberta, definirCompraAberta]);

  const aplicar = (valores: Rascunho) => {
    definirUrl({
      q: valores.busca.trim() || null,
      modalidade: valores.modalidade || null,
      situacao: valores.situacao || null,
      valorMin: valores.valorMinimo.trim() || null,
      valorMax: valores.valorMaximo.trim() || null,
      pagina: null,
    });
  };

  const limpar = () => {
    const vazio = rascunhoDosFiltros({ pagina: 1 });
    definirRascunho(vazio);
    aplicar(vazio);
    definirFiltroAberto(false);
  };

  const aoEnviar = (evento: FormEvent) => {
    evento.preventDefault();
    aplicar(rascunho);
    definirFiltroAberto(false);
  };

  const mudarRascunho = (parcial: Partial<Rascunho>) =>
    definirRascunho((atual) => ({ ...atual, ...parcial }));

  const aberta =
    compraAberta === null
      ? null
      : (compras.find((compra) => compra.numeroControlePncp === compraAberta) ??
        (compraEmDestaque?.numeroControlePncp === compraAberta
          ? compraEmDestaque
          : null));

  return (
    <div className="space-y-4">
      <form
        onSubmit={aoEnviar}
        className="space-y-3"
        aria-label="Filtrar compras"
      >
        <div className="hidden gap-3 md:grid md:grid-cols-2">
          <CamposDeFiltro
            prefixo="desktop"
            rascunho={rascunho}
            opcoes={opcoes}
            aoMudar={mudarRascunho}
            comBusca
          />
        </div>
        <div className="flex gap-2 md:hidden">
          <div className="relative flex-1">
            <Search
              className="text-mute2 pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Buscar por objeto, número ou fornecedor"
              placeholder="Buscar por objeto, número ou fornecedor"
              value={rascunho.busca}
              onChange={(e) => mudarRascunho({ busca: e.target.value })}
              className={`${CAMPO} pl-9`}
            />
          </div>
          <Button
            aria-haspopup="dialog"
            onClick={() => definirFiltroAberto(true)}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            Filtrar{filtrosAtivos > 0 ? ` (${filtrosAtivos})` : ""}
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="primary">
            Filtrar
          </Button>
          {filtrosAtivos > 0 && (
            <Button onClick={limpar}>Limpar filtros</Button>
          )}
        </div>
      </form>

      {filtroAberto && (
        <ModalDialog
          isOpen
          onClose={() => definirFiltroAberto(false)}
          title="Filtrar compras"
          maxWidth="md"
        >
          <form onSubmit={aoEnviar} className="space-y-4">
            <div className="grid gap-3">
              <CamposDeFiltro
                prefixo="modal"
                rascunho={rascunho}
                opcoes={opcoes}
                aoMudar={mudarRascunho}
                comBusca={false}
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant="primary">
                Aplicar
              </Button>
              <Button onClick={limpar}>Limpar filtros</Button>
            </div>
          </form>
        </ModalDialog>
      )}

      {compraNaoEncontrada && (
        <p role="status" className="caption">
          Compra não encontrada. O link pode estar desatualizado.
        </p>
      )}

      <p className="caption" aria-live="polite">
        {fmtNumber(totais.quantidadeCompras)} compras · valor estimado somado:{" "}
        {fmtCurrency(totais.valorEstimado)}
      </p>

      <AnuncioDeCarregamento carregando={emTransicao} />
      <div aria-busy={emTransicao} className="overflow-x-auto">
        <table>
          <caption className="sr-only">Compras publicadas no PNCP</caption>
          <thead>
            <tr>
              <th scope="col">Compra</th>
              <th scope="col">Objeto</th>
              <th scope="col">Modalidade</th>
              <th scope="col">Data</th>
              <th scope="col" className="text-right">
                Valor estimado
              </th>
              <th scope="col">
                <span className="sr-only">Ver no PNCP</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {emTransicao ? (
              <LinhasEmEsqueleto />
            ) : (
              compras.map((compra) => (
                <tr key={compra.numeroControlePncp}>
                  <td>
                    <button
                      type="button"
                      aria-haspopup="dialog"
                      onClick={() =>
                        definirCompraAberta(compra.numeroControlePncp)
                      }
                      className="text-brand-text min-h-11 cursor-pointer text-left font-medium underline underline-offset-2"
                    >
                      {compra.numeroExibicao}
                    </button>
                  </td>
                  <td className="max-w-[360px]">
                    <p className="line-clamp-2">{compra.objeto ?? SEM_VALOR}</p>
                  </td>
                  <td>{compra.modalidadeRotulo}</td>
                  <td className="whitespace-nowrap">
                    <span className="caption block">{compra.dataRotulo}</span>
                    {dataDaCompra(compra)}
                  </td>
                  <td className="numeric text-right">
                    {moeda(compra.valorEstimado)}
                  </td>
                  <td>
                    <a
                      href={compra.linkPncp ?? LINK_GERAL_PNCP}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Ver compra ${compra.numeroExibicao} no PNCP`}
                    >
                      <ExternalLink className="h-4 w-4" aria-hidden="true" />
                    </a>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {compras.length === 0 && !emTransicao && (
        <div className="space-y-2">
          <p>Nenhuma compra encontrada com esses filtros.</p>
          {filtrosAtivos > 0 && (
            <Button onClick={limpar}>Limpar filtros</Button>
          )}
        </div>
      )}

      <PaginationFooter
        page={filtros.pagina}
        pageSize={COMPRAS_POR_PAGINA}
        totalItems={totais.quantidadeCompras}
        isPending={emTransicao}
        onPageChange={(pagina) =>
          definirUrl({ pagina: pagina === 1 ? null : pagina })
        }
      />

      {aberta && (
        <CompraPncpModal
          compra={aberta}
          onClose={() => definirCompraAberta(null, { history: "replace" })}
        />
      )}
    </div>
  );
}
