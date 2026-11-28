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
  type ComprasPncpFiltros,
  countActiveFilters,
  PURCHASES_PER_PAGE,
} from "@/lib/compras-pncp-filtros";
import {
  rotuloModalidade,
  rotuloSituacaoCompra,
} from "@/lib/rotulos-contratacao";
import {
  CompraPncpModal,
  currency,
  NO_VALUE,
  PNCP_SEARCH_URL,
  purchaseDate,
} from "./compra-pncp-modal";

const FIELD_CLASS =
  "border-line bg-page text-ink focus-visible:outline-focus-ring min-h-11 w-full rounded-md border px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2";

export interface ComprasPncpListaProps {
  compras: CompraPncpLinha[];
  totals: { quantidadeCompras: number; valorEstimado: number };
  filters: ComprasPncpFiltros;
  options: { modalidades: string[]; situacoes: string[] };
  /** Compra do deep link `?compra=` que pode não estar na página atual. */
  compraEmDestaque: CompraPncpLinha | null;
  /** `?compra=` sem compra correspondente: avisa e limpa o parâmetro da URL. */
  compraNaoEncontrada: boolean;
}

interface Draft {
  busca: string;
  modalidade: string;
  situacao: string;
  valorMinimo: string;
  valorMaximo: string;
}

const draftFromFilters = (filters: ComprasPncpFiltros): Draft => ({
  busca: filters.busca ?? "",
  modalidade: filters.modalidade ?? "",
  situacao: filters.situacao ?? "",
  valorMinimo: filters.valorMinimo?.toString() ?? "",
  valorMaximo: filters.valorMaximo?.toString() ?? "",
});

interface FilterFieldsProps {
  idPrefix: string;
  draft: Draft;
  options: ComprasPncpListaProps["options"];
  onChange: (partial: Partial<Draft>) => void;
  withSearch: boolean;
}

function FilterFields({
  idPrefix,
  draft,
  options,
  onChange,
  withSearch,
}: FilterFieldsProps) {
  return (
    <>
      {withSearch && (
        <div className="space-y-1 md:col-span-2">
          <label htmlFor={`${idPrefix}-busca`} className="eyebrow">
            Buscar
          </label>
          <div className="relative">
            <Search
              className="text-mute2 pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              id={`${idPrefix}-busca`}
              type="search"
              value={draft.busca}
              onChange={(e) => onChange({ busca: e.target.value })}
              placeholder="Buscar por objeto, número ou fornecedor"
              aria-describedby={`${idPrefix}-busca-ajuda`}
              className={`${FIELD_CLASS} pl-9`}
            />
          </div>
          <p id={`${idPrefix}-busca-ajuda`} className="caption">
            A busca por fornecedor só encontra compras já homologadas, que são
            as que têm vencedor registrado.
          </p>
        </div>
      )}
      <div className="space-y-1">
        <label htmlFor={`${idPrefix}-modalidade`} className="eyebrow">
          Modalidade
        </label>
        <select
          id={`${idPrefix}-modalidade`}
          value={draft.modalidade}
          onChange={(e) => onChange({ modalidade: e.target.value })}
          className={FIELD_CLASS}
        >
          <option value="">Todas</option>
          {options.modalidades.map((codigo) => (
            <option key={codigo} value={codigo}>
              {rotuloModalidade(codigo)}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1">
        <label htmlFor={`${idPrefix}-situacao`} className="eyebrow">
          Situação
        </label>
        <select
          id={`${idPrefix}-situacao`}
          value={draft.situacao}
          onChange={(e) => onChange({ situacao: e.target.value })}
          className={FIELD_CLASS}
        >
          <option value="">Todas</option>
          {options.situacoes.map((codigo) => (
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
          value={draft.valorMinimo}
          onChange={(e) => onChange({ valorMinimo: e.target.value })}
          className={FIELD_CLASS}
        />
        <input
          aria-label="Valor estimado até"
          inputMode="decimal"
          placeholder="Até"
          value={draft.valorMaximo}
          onChange={(e) => onChange({ valorMaximo: e.target.value })}
          className={FIELD_CLASS}
        />
      </fieldset>
    </>
  );
}

const SKELETON_ROWS = ["a", "b", "c", "d", "e"];
const SKELETON_COLUMNS = ["a", "b", "c", "d", "e", "f"];

/** Anuncia o carregamento para leitor de tela; a região fica sempre na página para o aviso ser lido. */
export function LoadingAnnouncement({ isLoading }: { isLoading: boolean }) {
  return (
    <p role="status" className="sr-only">
      {isLoading ? "Carregando compras..." : ""}
    </p>
  );
}

/** Linhas de esqueleto com o mesmo número de colunas da tabela. */
export function LoadingRows() {
  return (
    <>
      {SKELETON_ROWS.map((row) => (
        <tr key={row}>
          {SKELETON_COLUMNS.map((column) => (
            <td key={column}>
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
  totals,
  filters,
  options,
  compraEmDestaque,
  compraNaoEncontrada,
}: ComprasPncpListaProps) {
  const [isPending, startTransition] = useTransition();
  const [, setUrl] = useQueryStates(
    {
      q: parseAsString,
      modalidade: parseAsString,
      situacao: parseAsString,
      valorMin: parseAsString,
      valorMax: parseAsString,
      pagina: parseAsInteger,
    },
    { shallow: false, startTransition: startTransition },
  );
  const [openPurchaseId, setOpenPurchase] = useQueryState(
    "compra",
    parseAsString.withOptions({ shallow: true, history: "push" }),
  );
  const [draft, setDraft] = useState(() => draftFromFilters(filters));
  const [filterOpen, setFilterOpen] = useState(false);
  const activeFilterCount = countActiveFilters(filters);

  const openPurchase =
    openPurchaseId === null
      ? null
      : (compras.find(
          (compra) => compra.numeroControlePncp === openPurchaseId,
        ) ??
        (compraEmDestaque?.numeroControlePncp === openPurchaseId
          ? compraEmDestaque
          : null));

  // Limpa só um `?compra=` que não corresponde a nenhuma compra conhecida; uma compra válida aberta depois do aviso fica.
  useEffect(() => {
    if (
      compraNaoEncontrada &&
      openPurchaseId !== null &&
      openPurchase === null
    ) {
      setOpenPurchase(null, { history: "replace" });
    }
  }, [compraNaoEncontrada, openPurchaseId, openPurchase, setOpenPurchase]);

  const apply = (values: Draft) => {
    setUrl({
      q: values.busca.trim() || null,
      modalidade: values.modalidade || null,
      situacao: values.situacao || null,
      valorMin: values.valorMinimo.trim() || null,
      valorMax: values.valorMaximo.trim() || null,
      pagina: null,
    });
  };

  const clear = () => {
    const emptyDraft = draftFromFilters({ pagina: 1 });
    setDraft(emptyDraft);
    apply(emptyDraft);
    setFilterOpen(false);
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    apply(draft);
    setFilterOpen(false);
  };

  const updateDraft = (partial: Partial<Draft>) =>
    setDraft((atual) => ({ ...atual, ...partial }));

  return (
    <div className="space-y-4">
      <form
        onSubmit={onSubmit}
        className="space-y-3"
        aria-label="Filtrar compras"
      >
        <div className="hidden gap-3 md:grid md:grid-cols-2">
          <FilterFields
            idPrefix="desktop"
            draft={draft}
            options={options}
            onChange={updateDraft}
            withSearch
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
              value={draft.busca}
              onChange={(e) => updateDraft({ busca: e.target.value })}
              className={`${FIELD_CLASS} pl-9`}
            />
          </div>
          <Button aria-haspopup="dialog" onClick={() => setFilterOpen(true)}>
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            Filtrar{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="primary">
            Filtrar
          </Button>
          {activeFilterCount > 0 && (
            <Button onClick={clear}>Limpar filtros</Button>
          )}
        </div>
      </form>

      {filterOpen && (
        <ModalDialog
          isOpen
          onClose={() => setFilterOpen(false)}
          title="Filtrar compras"
          maxWidth="md"
        >
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="grid gap-3">
              <FilterFields
                idPrefix="modal"
                draft={draft}
                options={options}
                onChange={updateDraft}
                withSearch={false}
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant="primary">
                Aplicar
              </Button>
              <Button onClick={clear}>Limpar filtros</Button>
            </div>
          </form>
        </ModalDialog>
      )}

      {compraNaoEncontrada && openPurchase === null && (
        <p role="status" className="caption">
          Compra não encontrada. O link pode estar desatualizado.
        </p>
      )}

      <p className="caption" aria-live="polite">
        {fmtNumber(totals.quantidadeCompras)} compras · valor estimado somado:{" "}
        {fmtCurrency(totals.valorEstimado)}
      </p>

      <LoadingAnnouncement isLoading={isPending} />
      <div aria-busy={isPending} className="overflow-x-auto">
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
            {isPending ? (
              <LoadingRows />
            ) : (
              compras.map((compra) => (
                <tr key={compra.numeroControlePncp}>
                  <td>
                    <button
                      type="button"
                      aria-haspopup="dialog"
                      onClick={() => setOpenPurchase(compra.numeroControlePncp)}
                      className="text-brand-text min-h-11 cursor-pointer text-left font-medium underline underline-offset-2"
                    >
                      {compra.numeroExibicao}
                    </button>
                  </td>
                  <td className="max-w-[360px]">
                    <p className="line-clamp-2">{compra.objeto ?? NO_VALUE}</p>
                  </td>
                  <td>{compra.modalidadeRotulo}</td>
                  <td className="whitespace-nowrap">
                    <span className="caption block">{compra.dataRotulo}</span>
                    {purchaseDate(compra)}
                  </td>
                  <td className="numeric text-right">
                    {currency(compra.valorEstimado)}
                  </td>
                  <td>
                    <a
                      href={compra.linkPncp ?? PNCP_SEARCH_URL}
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

      {compras.length === 0 && !isPending && (
        <div className="space-y-2">
          <p>Nenhuma compra encontrada com esses filtros.</p>
          {activeFilterCount > 0 && (
            <Button onClick={clear}>Limpar filtros</Button>
          )}
        </div>
      )}

      <PaginationFooter
        page={filters.pagina}
        pageSize={PURCHASES_PER_PAGE}
        totalItems={totals.quantidadeCompras}
        isPending={isPending}
        onPageChange={(pagina) =>
          setUrl({ pagina: pagina === 1 ? null : pagina })
        }
      />

      {openPurchase && (
        <CompraPncpModal
          compra={openPurchase}
          onClose={() => setOpenPurchase(null, { history: "replace" })}
        />
      )}
    </div>
  );
}
