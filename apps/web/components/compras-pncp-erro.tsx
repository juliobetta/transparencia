"use client";

import { Button } from "@transparencia/ui";
import { useRouter } from "next/navigation";

/** Falha ao carregar as compras: diz o que houve e deixa tentar de novo sem sair da página. */
export function ComprasPncpErro() {
  const router = useRouter();
  return (
    <div className="panel panel-danger space-y-3" role="alert">
      <p>Não conseguimos carregar as compras agora.</p>
      <Button onClick={() => router.refresh()}>Tentar novamente</Button>
    </div>
  );
}
