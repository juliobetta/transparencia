import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";

export interface DetalhesRecolhiveisProps {
  children: ReactNode;
}

/** "Ver detalhes" dentro de um bloco: abre o conteúdo técnico logo abaixo, no mesmo padrão dos demais "Ver detalhes" do app. */
export function DetalhesRecolhiveis({ children }: DetalhesRecolhiveisProps) {
  return (
    <details className="group">
      <summary className="text-ink flex cursor-pointer items-center gap-2 text-sm font-semibold select-none">
        <ChevronDown
          aria-hidden="true"
          className="text-mute2 h-4 w-4 shrink-0 transition-transform group-open:rotate-180"
        />
        <span>Ver detalhes</span>
      </summary>
      <div className="mt-3 space-y-2">{children}</div>
    </details>
  );
}
