import { cn } from "../utils/cn";
import { fmtNumber } from "../utils/formatters";
import { getPageNumbers } from "../utils/page-numbers";

export interface PaginationFooterProps {
  /** Começa em 1. */
  page: number;
  pageSize: number;
  /** Total de itens que passam nos filtros, não só os da página. */
  totalItems: number;
  onPageChange: (page: number) => void;
  /** Troca de página em andamento: os botões ficam desativados. */
  isPending?: boolean;
  className?: string;
}

const ARROW_CLASS =
  "border-line text-ink hover:bg-line2 flex h-9 w-9 items-center justify-center rounded-md border transition-colors disabled:cursor-not-allowed disabled:opacity-40 sm:h-7 sm:w-7";

/** Rodapé de página igual ao do `DenseTable`: "Mostrando 1–25 de N" e setas com números de página; some quando não há itens. */
export function PaginationFooter({
  page,
  pageSize,
  totalItems,
  onPageChange,
  isPending = false,
  className,
}: PaginationFooterProps) {
  if (totalItems <= 0) return null;
  const pageCount = Math.ceil(totalItems / pageSize);
  const firstItem = (page - 1) * pageSize + 1;
  const lastItem = Math.min(page * pageSize, totalItems);
  return (
    <nav
      aria-label="Paginação"
      className={cn(
        "border-line text-mute2 flex flex-col items-center justify-between gap-3 border-t py-3 text-xs sm:flex-row",
        className,
      )}
    >
      <p aria-live="polite">
        Mostrando{" "}
        <span className="text-ink font-semibold">
          {fmtNumber(firstItem)}–{fmtNumber(lastItem)}
        </span>{" "}
        de{" "}
        <span className="text-ink font-semibold">{fmtNumber(totalItems)}</span>
      </p>
      {pageCount > 1 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            aria-label="Página anterior"
            disabled={isPending || page <= 1}
            onClick={() => onPageChange(page - 1)}
            className={ARROW_CLASS}
          >
            &larr;
          </button>
          {getPageNumbers(pageCount, page).map((pageNumber) =>
            typeof pageNumber === "string" ? (
              <span key={pageNumber} className="text-mute3 px-1 font-semibold">
                ...
              </span>
            ) : (
              <button
                key={pageNumber}
                type="button"
                aria-label={`Página ${pageNumber}`}
                aria-current={pageNumber === page ? "page" : undefined}
                disabled={isPending}
                onClick={() => onPageChange(pageNumber)}
                className={cn(
                  "flex h-9 w-9 items-center justify-center rounded-md text-xs font-semibold transition-colors sm:h-7 sm:w-7",
                  pageNumber === page
                    ? "bg-ink text-onink"
                    : "border-line text-ink hover:bg-line2 border",
                )}
              >
                {pageNumber}
              </button>
            ),
          )}
          <button
            type="button"
            aria-label="Próxima página"
            disabled={isPending || page >= pageCount}
            onClick={() => onPageChange(page + 1)}
            className={ARROW_CLASS}
          >
            &rarr;
          </button>
        </div>
      )}
    </nav>
  );
}
