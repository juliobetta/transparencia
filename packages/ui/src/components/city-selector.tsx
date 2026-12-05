"use client";

import { ChevronDown, ChevronRight, Search, X } from "lucide-react";
import {
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { cn } from "../utils/cn";
import { fmtPopulationLabel } from "../utils/formatters";
import { Button } from "./button";

/** Contrato estrutural do agrupamento de `@transparencia/db` (a UI não importa a camada de dados). */
export interface CitySelectorPortal {
  portalSlug: string;
  displayName: string;
  uf?: string;
  regiao?: string;
  populacaoResidente?: number;
}

export interface CitySelectorCity<T extends CitySelectorPortal> {
  portal: T;
  nome: string;
  uf: string;
  searchText: string;
}

export interface CitySelectorRegionGroup<T extends CitySelectorPortal> {
  key: string;
  nome: string;
  withoutRegion: boolean;
  withoutHeader: boolean;
  cidades: CitySelectorCity<T>[];
  populacaoResidenteTotal?: number;
}

export interface CitySelectorUfGroup<T extends CitySelectorPortal> {
  uf: string;
  totalCities: number;
  regions: CitySelectorRegionGroup<T>[];
}

export interface CitySelectorGrouper<T extends CitySelectorPortal> {
  group: (portais: T[]) => CitySelectorUfGroup<T>[];
  normalizeSearch: (text: string) => string;
}

export type CitySelectorVariant = "page" | "popover" | "sheet";

export interface CitySelectorProps<T extends CitySelectorPortal> {
  variant: CitySelectorVariant;
  portais: T[];
  grouper: CitySelectorGrouper<T>;
  selectedSlug?: string;
  /** Escolha por botão (sidebar/topbar). */
  onSelect?: (slug: string) => void;
  /** Escolha por link (home): quando presente, cada cidade é um `<a>`. */
  hrefFor?: (slug: string) => string;
  /** Destino do pedido de cidade nova, mostrado quando a busca não acha nada. */
  requestCityHref?: string;
  /** Nome do botão que abre o seletor (popover e sheet). */
  triggerLabel?: string;
  /** Aparência compacta do botão de abertura (barra do celular). */
  compactTrigger?: boolean;
  className?: string;
}

/** Cidades a partir das quais a busca e as regiões aparecem; abaixo disso, lista simples. */
export const CITY_SELECTOR_MIN_FOR_SEARCH = 5;

/** Largura máxima do popover do sidebar, em px (maior que o sidebar). */
const POPOVER_MAX_WIDTH = 416;

const WITHOUT_REGION_LABEL = "Outras cidades";

function plural(n: number, singular: string, pluralForm: string) {
  return `${n} ${n === 1 ? singular : pluralForm}`;
}

function Highlight({
  text,
  query,
  normalize,
}: {
  text: string;
  query: string;
  normalize: (s: string) => string;
}) {
  const normalized = normalize(text);
  const start = query ? normalized.indexOf(query) : -1;
  if (start < 0 || normalized.length !== text.length) return <>{text}</>;
  const end = start + query.length;
  return (
    <>
      {text.slice(0, start)}
      <mark className="bg-transparent font-bold text-inherit underline decoration-2 underline-offset-[3px]">
        {text.slice(start, end)}
      </mark>
      {text.slice(end)}
    </>
  );
}

function CitySelectorPanel<T extends CitySelectorPortal>({
  variant,
  portais,
  grouper,
  selectedSlug,
  onSelect,
  hrefFor,
  requestCityHref,
  searchRef,
  onEscape,
}: Pick<
  CitySelectorProps<T>,
  | "variant"
  | "portais"
  | "grouper"
  | "selectedSlug"
  | "onSelect"
  | "hrefFor"
  | "requestCityHref"
> & {
  searchRef?: React.RefObject<HTMLInputElement | null>;
  onEscape?: () => void;
}) {
  const baseId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const groups = useMemo(() => grouper.group(portais), [grouper, portais]);
  const hasSearch = portais.length >= CITY_SELECTOR_MIN_FOR_SEARCH;
  const multiUf = groups.length > 1;

  const currentRegion = useMemo(
    () =>
      groups
        .flatMap((g) => g.regions.map((r) => ({ uf: g.uf, regiao: r })))
        .find(({ regiao }) =>
          regiao.cidades.some((c) => c.portal.portalSlug === selectedSlug),
        ),
    [groups, selectedSlug],
  );
  const [activeUf, setActiveUf] = useState(
    () => currentRegion?.uf ?? groups[0]?.uf ?? "",
  );
  const [openRegions, setOpenRegions] = useState<string[]>(() =>
    currentRegion ? [`${currentRegion.uf}|${currentRegion.regiao.key}`] : [],
  );
  const [text, setText] = useState("");
  const query = grouper.normalizeSearch(text);
  const searching = hasSearch && query !== "";

  const activeUfGroup = groups.find((g) => g.uf === activeUf) ?? groups[0];

  const results = useMemo(
    () =>
      searching
        ? groups.flatMap((g) =>
            g.regions.flatMap((r) =>
              r.cidades
                .filter((c) => c.searchText.includes(query))
                .map((c) => ({ cidade: c, regiao: r })),
            ),
          )
        : [],
    [searching, query, groups],
  );

  const toggle = (key: string) =>
    // Accordion: abrir uma região fecha as outras.
    setOpenRegions((current) => (current.includes(key) ? [] : [key]));

  const navigableItems = () =>
    Array.from(
      panelRef.current?.querySelectorAll<HTMLElement>("[data-city-nav]") ?? [],
    );

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      onEscape?.();
      return;
    }
    const items = navigableItems();
    const index = items.indexOf(document.activeElement as HTMLElement);
    const inField = document.activeElement === searchRef?.current;
    const focusOn = (target?: HTMLElement) => {
      if (!target) return;
      event.preventDefault();
      target.focus();
    };
    if (event.key === "ArrowDown") {
      focusOn(items[inField ? 0 : Math.min(index + 1, items.length - 1)]);
    } else if (event.key === "ArrowUp") {
      if (index === 0) focusOn(searchRef?.current ?? undefined);
      else if (index > 0) focusOn(items[index - 1]);
    } else if (event.key === "Home" && !inField) {
      focusOn(items[0]);
    } else if (event.key === "End" && !inField) {
      focusOn(items[items.length - 1]);
    }
  };

  const cityButton = (
    cidade: CitySelectorCity<T>,
    extra?: { regiao?: string; highlight?: boolean },
  ) => {
    const current = cidade.portal.portalSlug === selectedSlug;
    const classes = cn(
      "focus-visible:outline-focus-ring hover:bg-line2 text-ink flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 px-2 py-2 text-left text-sm break-words focus-visible:outline-2 focus-visible:outline-offset-2",
      current && "font-semibold",
    );
    const populationLabel = fmtPopulationLabel(
      cidade.portal.populacaoResidente,
    );
    const content = (
      <>
        <span className="min-w-0">
          {extra?.highlight ? (
            <Highlight
              text={cidade.nome}
              query={query}
              normalize={grouper.normalizeSearch}
            />
          ) : (
            cidade.nome
          )}
          {(multiUf && (searching || cidade.uf)) || extra?.regiao ? (
            <span className="text-mute block text-xs font-normal">
              {[extra?.regiao, multiUf && searching ? cidade.uf : ""]
                .filter(Boolean)
                .join(" · ")}
            </span>
          ) : null}
          {populationLabel ? (
            <span className="text-mute block text-xs font-normal">
              {populationLabel}
            </span>
          ) : null}
        </span>
        {current ? (
          <span className="text-ok-text shrink-0 text-xs font-medium">
            Cidade atual
          </span>
        ) : null}
      </>
    );
    const slug = cidade.portal.portalSlug;
    return hrefFor ? (
      <a
        data-city-nav
        href={hrefFor(slug)}
        onClick={(event) => {
          if (!onSelect) return;
          // Ctrl/Cmd+clique, clique do meio e afins seguem o link normal (nova aba).
          const modified =
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey ||
            event.button !== 0;
          if (modified) return;
          event.preventDefault();
          onSelect(slug);
        }}
        aria-current={current ? "true" : undefined}
        className={classes}
      >
        {content}
      </a>
    ) : (
      <button
        type="button"
        data-city-nav
        aria-current={current ? "true" : undefined}
        onClick={() => onSelect?.(slug)}
        className={classes}
      >
        {content}
      </button>
    );
  };

  const announcement = (() => {
    if (!searching) return "";
    if (results.length === 0) return "Nenhuma cidade encontrada";
    return plural(results.length, "cidade encontrada", "cidades encontradas");
  })();

  const list = (cidades: CitySelectorCity<T>[], extra?: boolean) => (
    <ul
      className={cn(
        "list-none pb-2",
        variant === "page" &&
          "grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-x-3",
      )}
    >
      {cidades.map((c) => (
        <li key={c.portal.portalSlug}>
          {cityButton(c, extra ? { highlight: true } : undefined)}
        </li>
      ))}
    </ul>
  );

  const content = (() => {
    if (groups.length === 0) {
      return (
        <div className="border-line space-y-1 border p-4">
          <h3>Municípios Integrados</h3>
          <p className="text-mute text-sm">
            Nenhuma cidade cadastrada ainda. Assim que houver, ela aparece aqui.
          </p>
        </div>
      );
    }
    if (!hasSearch) {
      return list(groups.flatMap((g) => g.regions.flatMap((r) => r.cidades)));
    }
    if (searching && results.length === 0) {
      return (
        <div className="border-line space-y-2 border border-dashed p-4 text-sm">
          <p>
            Não encontramos nenhuma cidade com “{text.trim()}”. Confira a grafia
            ou peça a sua cidade.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={() => setText("")}>Ver todas as cidades</Button>
            {requestCityHref ? (
              <a href={requestCityHref} className="underline">
                Pedir a minha cidade
              </a>
            ) : null}
          </div>
        </div>
      );
    }
    if (searching) {
      return (
        <ul className="list-none">
          {results.map(({ cidade, regiao }) => (
            <li key={cidade.portal.portalSlug}>
              {cityButton(cidade, {
                highlight: true,
                regiao: regiao.withoutRegion
                  ? WITHOUT_REGION_LABEL
                  : regiao.nome,
              })}
            </li>
          ))}
        </ul>
      );
    }
    return (
      <div>
        {activeUfGroup?.regions.map((regiao) => {
          const key = `${activeUfGroup.uf}|${regiao.key}`;
          if (regiao.withoutHeader) {
            return <div key={key}>{list(regiao.cidades)}</div>;
          }
          const label = regiao.withoutRegion
            ? WITHOUT_REGION_LABEL
            : regiao.nome;
          const populationTotal = fmtPopulationLabel(
            regiao.populacaoResidenteTotal,
            true,
          );
          const total = `${plural(regiao.cidades.length, "cidade", "cidades")}${populationTotal ? ` (${populationTotal})` : ""}`;
          const isOpen = variant === "page" || openRegions.includes(key);
          const listId = `${baseId}-${key.replace(/\W+/g, "-")}`;
          return (
            <section key={key}>
              {variant === "page" ? (
                <h3 className="border-line flex items-baseline justify-between gap-3 border-t px-1 pt-2 pb-1">
                  {label}
                  <span className="text-mute text-xs font-normal">{total}</span>
                </h3>
              ) : (
                <button
                  type="button"
                  data-city-nav
                  aria-expanded={isOpen}
                  aria-controls={listId}
                  aria-label={`${label}, ${total}`}
                  onClick={() => toggle(key)}
                  className="border-line focus-visible:outline-focus-ring hover:bg-line2 flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 border-t px-1 py-2 text-left text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <ChevronRight
                      aria-hidden="true"
                      strokeWidth={1.6}
                      className={cn(
                        "text-mute h-4 w-4 shrink-0 transition-transform",
                        isOpen && "rotate-90",
                      )}
                    />
                    {label}
                  </span>
                  <span className="text-mute text-xs font-normal whitespace-nowrap">
                    {total}
                  </span>
                </button>
              )}
              <div id={listId} hidden={!isOpen}>
                {isOpen ? list(regiao.cidades) : null}
              </div>
            </section>
          );
        })}
      </div>
    );
  })();

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: delegação de teclado (setas, Home, End, Esc) para os botões filhos
    <div ref={panelRef} onKeyDown={onKeyDown} className="space-y-3">
      {hasSearch ? (
        <div>
          <label
            htmlFor={`${baseId}-busca`}
            className="text-ink mb-1 block text-sm font-medium"
          >
            Buscar cidade
          </label>
          <div className="relative">
            <Search
              aria-hidden="true"
              strokeWidth={1.6}
              className="text-mute2 pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2"
            />
            <input
              ref={searchRef}
              id={`${baseId}-busca`}
              type="search"
              value={text}
              placeholder="Digite o nome da cidade"
              autoComplete="off"
              onChange={(e) => setText(e.target.value)}
              className="border-line bg-page text-ink focus-visible:outline-focus-ring min-h-11 w-full rounded-md border py-2 pr-3 pl-9 text-sm focus-visible:outline-2 focus-visible:outline-offset-2"
            />
          </div>
        </div>
      ) : null}
      <p aria-live="polite" className="text-mute text-xs">
        {announcement}
      </p>

      {hasSearch && groups.length > 0 ? (
        // biome-ignore lint/a11y/useSemanticElements: fieldset traria borda e recuos próprios; o grupo só rotula os botões de estado
        <div className="flex flex-wrap gap-2" role="group" aria-label="Estado">
          {groups.map((g) => (
            <Button
              key={g.uf}
              aria-pressed={g.uf === activeUfGroup?.uf}
              onClick={() => setActiveUf(g.uf)}
              className={cn(
                "min-w-11 px-3",
                g.uf === activeUfGroup?.uf && "bg-ink text-onink hover:bg-ink",
              )}
            >
              {g.uf}
              <span className="font-normal opacity-75">{g.totalCities}</span>
            </Button>
          ))}
        </div>
      ) : null}

      {content}
    </div>
  );
}

/** Seleção de cidade agrupada por estado e região, com busca. Mesmo núcleo em três apresentações. */
export function CitySelector<T extends CitySelectorPortal>(
  props: CitySelectorProps<T>,
): ReactNode {
  const {
    variant,
    portais,
    selectedSlug,
    onSelect,
    triggerLabel = "Selecionar município",
    compactTrigger = false,
    className,
  } = props;
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<{
    top: number;
    left: number;
    width: number;
    maxHeight: number;
  } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const baseId = useId();

  const close = useCallback((returnFocus = true) => {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  }, []);

  // Popover fora do container do sidebar: posição fixa calculada a partir do botão, em portal no body.
  useEffect(() => {
    if (!open || variant !== "popover") return;
    const measure = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const margin = 16;
      setAnchor({
        top: rect.bottom + 4,
        left: rect.left,
        width: Math.min(
          POPOVER_MAX_WIDTH,
          window.innerWidth - rect.left - margin,
        ),
        maxHeight: window.innerHeight - rect.bottom - 4 - margin,
      });
    };
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
      setAnchor(null);
    };
  }, [open, variant]);

  const panelMounted = variant !== "popover" || anchor !== null;
  useEffect(() => {
    if (!open || !panelMounted) return;
    // Sem campo de busca (poucas cidades), o foco vai para a primeira opção.
    const initialTarget =
      searchInputRef.current ??
      sheetRef.current?.querySelector<HTMLElement>("[data-city-nav]");
    initialTarget?.focus();
  }, [open, panelMounted]);

  useEffect(() => {
    if (!open || variant !== "sheet") return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open, variant]);

  useEffect(() => {
    if (!open || variant !== "popover") return;
    const outside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        !sheetRef.current?.contains(target) &&
        !triggerRef.current?.contains(target)
      )
        setOpen(false);
    };
    document.addEventListener("mousedown", outside);
    return () => document.removeEventListener("mousedown", outside);
  }, [open, variant]);

  if (variant === "page") {
    return (
      <CitySelectorPanel
        variant="page"
        portais={portais}
        grouper={props.grouper}
        selectedSlug={selectedSlug}
        hrefFor={props.hrefFor}
        onSelect={onSelect}
        requestCityHref={props.requestCityHref}
      />
    );
  }

  const current = portais.find((p) => p.portalSlug === selectedSlug);
  const currentName = current
    ? props.grouper
        .group([current])
        .flatMap((g) => g.regions.flatMap((r) => r.cidades))[0]?.nome
    : undefined;
  const currentPopulation = fmtPopulationLabel(current?.populacaoResidente);
  const choose = (slug: string) => {
    onSelect?.(slug);
    close();
  };

  // Foco preso na folha: Tab circula entre os elementos focáveis dela.
  const trapFocus = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      close();
      return;
    }
    if (event.key !== "Tab" || variant !== "sheet") return;
    const focusable = Array.from(
      sheetRef.current?.querySelectorAll<HTMLElement>(
        "button:not([disabled]), a[href], input",
      ) ?? [],
    );
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  };

  const focusableInPanel = () =>
    Array.from(
      sheetRef.current?.querySelectorAll<HTMLElement>(
        "button:not([disabled]), a[href], input",
      ) ?? [],
    );

  // Painel em portal: o Tab sai do botão direto para o painel e volta dele para o botão.
  const popoverPanelKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== "Tab" || !event.shiftKey) return;
    if (document.activeElement !== focusableInPanel()[0]) return;
    event.preventDefault();
    triggerRef.current?.focus();
  };

  const popoverPanelBlur = (event: FocusEvent<HTMLElement>) => {
    const next = event.relatedTarget as Node | null;
    if (!next) return;
    if (sheetRef.current?.contains(next) || triggerRef.current?.contains(next))
      return;
    setOpen(false);
  };

  const panel = (
    <CitySelectorPanel
      variant={variant}
      portais={portais}
      grouper={props.grouper}
      selectedSlug={selectedSlug}
      onSelect={choose}
      hrefFor={props.hrefFor}
      requestCityHref={props.requestCityHref}
      searchRef={searchInputRef}
      onEscape={() => close()}
    />
  );

  return (
    <div className={cn(variant === "popover" && "relative", className)}>
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-controls={`${baseId}-panel`}
        aria-label={`${triggerLabel}${currentName ? `: ${currentName}` : ""}`}
        title={currentName}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(event) => {
          if (event.key !== "Tab" || event.shiftKey) return;
          if (!open || variant !== "popover") return;
          const first = focusableInPanel()[0];
          if (!first) return;
          event.preventDefault();
          first.focus();
        }}
        className={cn(
          "focus-visible:outline-focus-ring text-ink flex w-full cursor-pointer items-center justify-between gap-2 text-left font-serif font-bold focus-visible:outline-2 focus-visible:outline-offset-2",
          compactTrigger
            ? "border-line min-h-6 max-w-[200px] border-b text-xs"
            : "border-line bg-page hover:border-mute3 min-h-11 rounded-md border px-2.5 py-1.5 text-sm",
        )}
      >
        <span className="min-w-0">
          <span className="block truncate">{currentName ?? triggerLabel}</span>
          {currentPopulation ? (
            <span className="text-mute hidden truncate text-xs font-normal md:block">
              {currentPopulation}
            </span>
          ) : null}
        </span>
        <ChevronDown
          aria-hidden="true"
          strokeWidth={1.6}
          className="text-mute2 h-4 w-4 shrink-0"
        />
      </button>

      {open && variant === "popover" && anchor
        ? createPortal(
            <section
              id={`${baseId}-panel`}
              ref={sheetRef}
              aria-label="Escolher cidade"
              onKeyDown={popoverPanelKeyDown}
              onBlur={popoverPanelBlur}
              style={{
                top: anchor.top,
                left: anchor.left,
                width: anchor.width,
                maxHeight: anchor.maxHeight,
              }}
              className="border-ink bg-page fixed z-70 overflow-y-auto rounded-md border p-3"
            >
              {panel}
            </section>,
            document.body,
          )
        : null}

      {open && variant === "sheet"
        ? createPortal(
            <div
              id={`${baseId}-panel`}
              ref={sheetRef}
              role="dialog"
              aria-modal="true"
              aria-label="Escolher cidade"
              onKeyDown={trapFocus}
              className="bg-page border-ink fixed inset-x-0 top-12 bottom-0 z-50 flex flex-col border-t"
            >
              <div className="border-line flex items-center justify-between border-b px-4 py-2">
                <p className="font-serif text-sm font-bold">Escolher cidade</p>
                <Button onClick={() => close()}>
                  <X aria-hidden="true" strokeWidth={1.6} className="h-4 w-4" />
                  Fechar
                </Button>
              </div>
              <div className="overflow-y-auto overscroll-contain p-4">
                {panel}
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
