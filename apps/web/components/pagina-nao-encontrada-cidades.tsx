"use client";

import type { PortalConfig } from "@transparencia/db";
import { cityGrouper } from "@transparencia/db/src/portais-agrupamento";
import { CitySelector } from "@transparencia/ui";
import { useEffect } from "react";
import { CHAVE_TEMA } from "@/lib/tema-script";

export function PaginaNaoEncontradaCidades({
  portais,
}: {
  portais: PortalConfig[];
}) {
  // No 404 o React refaz o <html> no cliente e descarta a classe do tema escuro
  // que o script anti-flash já tinha posto; reaplica a escolha salva.
  useEffect(() => {
    try {
      if (localStorage.getItem(CHAVE_TEMA) === "dark") {
        document.documentElement.classList.add("dark");
      }
    } catch {
      // sem acesso ao armazenamento local: fica no tema claro
    }
  }, []);

  return (
    <CitySelector
      variant="page"
      portais={portais}
      grouper={cityGrouper}
      hrefFor={(slug) => `/${slug}`}
      requestCityHref="/?mudar=true"
    />
  );
}
