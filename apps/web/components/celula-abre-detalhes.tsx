import type { ReactNode } from "react";

export interface CelulaAbreDetalhesProps {
  onClick: () => void;
  children: ReactNode;
}

/** Primeira coluna de uma lista: o texto da célula é o botão que abre "Detalhes" da linha. */
export function CelulaAbreDetalhes({
  onClick,
  children,
}: CelulaAbreDetalhesProps) {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={onClick}
      className="text-brand-text cursor-pointer text-left underline underline-offset-2"
    >
      {children}
    </button>
  );
}
