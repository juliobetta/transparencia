import { cn } from "../utils/cn";
import { fmtNumber } from "../utils/formatters";
import { Button } from "./button";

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

/** "Mostrando 1–25 de N" com Anterior e Próxima; some quando não há itens. */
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
        "flex flex-wrap items-center justify-between gap-3",
        className,
      )}
    >
      <p aria-live="polite" className="caption">
        Mostrando {fmtNumber(firstItem)}–{fmtNumber(lastItem)} de{" "}
        {fmtNumber(totalItems)}
      </p>
      {pageCount > 1 && (
        <div className="flex items-center gap-2">
          <Button
            disabled={isPending || page <= 1}
            onClick={() => onPageChange(page - 1)}
          >
            Anterior
          </Button>
          <span className="caption">
            Página {fmtNumber(page)} de {fmtNumber(pageCount)}
          </span>
          <Button
            disabled={isPending || page >= pageCount}
            onClick={() => onPageChange(page + 1)}
          >
            Próxima
          </Button>
        </div>
      )}
    </nav>
  );
}
