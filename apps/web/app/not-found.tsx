import { getAllPortais } from "@transparencia/db";
import type { Metadata } from "next";
import { unstable_cache } from "next/cache";
import Link from "next/link";
import { PaginaNaoEncontradaCidades } from "@/components/pagina-nao-encontrada-cidades";
import { version } from "../package.json";

export const metadata: Metadata = {
  title: "Página não encontrada",
  robots: { index: false, follow: false },
};

const getCachedAllPortais = unstable_cache(
  () => getAllPortais(),
  [`all-portais-v${version}`],
  { revalidate: 86400, tags: ["all-portais", "portal-data"] },
);

// Serve a cidade ou a página inexistente. A navegação da cidade (sidebar e barra
// do celular) fica oculta aqui: ela não tem contexto para um endereço que não existe.
export default async function NotFound() {
  const portais = await getCachedAllPortais();

  return (
    <div
      data-pagina-nao-encontrada
      className="mx-auto flex w-full max-w-4xl flex-col gap-8 py-8 sm:py-14"
    >
      <header className="flex flex-col gap-2">
        <p className="eyebrow">Erro 404</p>
        <h1>Não encontramos esta página</h1>
        <p className="text-mute">
          O endereço pode ter sido digitado errado ou a página mudou de lugar.
          Escolha sua cidade para ver as contas públicas dela.
        </p>
      </header>

      {portais.length > 0 && (
        <section aria-labelledby="nao-encontrada-cidade" className="w-full">
          <h2 id="nao-encontrada-cidade" className="mb-4">
            Qual é a sua cidade?
          </h2>
          <PaginaNaoEncontradaCidades portais={portais} />
        </section>
      )}

      <p>
        <Link href="/?mudar=true">Ir para o início</Link>
      </p>
    </div>
  );
}
