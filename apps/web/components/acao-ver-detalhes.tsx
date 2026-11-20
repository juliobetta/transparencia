import { Button } from "@transparencia/ui";

export interface AcaoVerDetalhesProps {
  onClick: () => void;
}

/** Ação "Ver detalhes" no fim do detalhe de uma linha (padrão `expandable-row`). */
export function AcaoVerDetalhes({ onClick }: AcaoVerDetalhesProps) {
  return <Button onClick={onClick}>Ver detalhes</Button>;
}
