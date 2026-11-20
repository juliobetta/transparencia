import { getPortalConfig, portalSemProvedorMunicipal } from "@transparencia/db";
import Link from "next/link";
import { PageEyebrow } from "./page-eyebrow";

export interface SecaoIndisponivelProps {
  portalSlug: string;
  titulo: string;
}

/** Página neutra de uma seção que depende do portal municipal, para cidade cadastrada sem ele. */
export function SecaoIndisponivel({
  portalSlug,
  titulo,
}: SecaoIndisponivelProps) {
  return (
    <div className="space-y-2 pb-10">
      <PageEyebrow>Dados desta cidade</PageEyebrow>
      <h1>{titulo}</h1>
      <p>Esta seção ainda não está disponível para esta cidade.</p>
      <p>O portal da Prefeitura ainda não está incluído neste site.</p>
      <p>
        <Link href={`/${portalSlug}`}>Voltar à página da cidade</Link>
      </p>
    </div>
  );
}

/** Cidade cadastrada sem provedor municipal; slug desconhecido não conta (segue para o 404 do loader). */
export async function cidadeSemProvedorMunicipal(
  portalSlug: string,
): Promise<boolean> {
  const portalConfig = await getPortalConfig(portalSlug.trim());
  return portalConfig !== null && portalSemProvedorMunicipal(portalConfig);
}

/**
 * Para as páginas que dependem do portal municipal: devolve a página neutra quando a cidade
 * está cadastrada sem provedor municipal e `null` nos demais casos (slug desconhecido segue
 * para o 404 do loader).
 */
export async function secaoIndisponivelSemProvedor(
  portalSlug: string,
  titulo: string,
) {
  if (!(await cidadeSemProvedorMunicipal(portalSlug))) return null;
  return <SecaoIndisponivel portalSlug={portalSlug} titulo={titulo} />;
}
