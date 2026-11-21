"use client";

import { type ReactNode, useId, useState } from "react";

export interface DetalhesRecolhiveisProps {
  children: ReactNode;
}

/** "Ver detalhes" / "Fechar detalhes" dentro de um bloco: link sublinhado que abre o conteúdo técnico logo abaixo. */
export function DetalhesRecolhiveis({ children }: DetalhesRecolhiveisProps) {
  const [aberto, setAberto] = useState(false);
  const idConteudo = useId();
  return (
    <div>
      <button
        type="button"
        aria-expanded={aberto}
        aria-controls={idConteudo}
        onClick={() => setAberto((valor) => !valor)}
        className="text-brand-text cursor-pointer text-sm font-medium underline underline-offset-2"
      >
        {aberto ? "Fechar detalhes" : "Ver detalhes"}
      </button>
      <div id={idConteudo} hidden={!aberto} className="mt-2 space-y-2">
        {children}
      </div>
    </div>
  );
}
