import { VerDetalhesLink } from "./ver-detalhes-link";

export interface AcaoVerDetalhesProps {
  onClick: () => void;
  /** O que o detalhe abre; vai só para o leitor de tela. */
  context?: string;
}

/** Ação "Ver detalhes" no fim do detalhe de uma linha (padrão `expandable-row`): link sublinhado, como no resto do app. */
export function AcaoVerDetalhes({ onClick, context }: AcaoVerDetalhesProps) {
  return <VerDetalhesLink onClick={onClick} context={context} />;
}
