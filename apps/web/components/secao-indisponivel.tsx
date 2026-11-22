import { getPortalConfig, portalSemProvedorMunicipal } from "@transparencia/db";
import Link from "next/link";
import { AvisoDadosCidadeForm } from "./aviso-dados-cidade-form";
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

export interface AvisoDadosCidadeProps {
  portalSlug: string;
  titulo: string;
  /** O que a página mostraria, em linguagem comum (ex.: "o dinheiro que entra nos cofres da Prefeitura"). */
  oQueMostra: string;
}

/** Seção cujo dado só vem do portal da Prefeitura: avisa que estamos trabalhando e oferece ser avisado. */
export function AvisoDadosCidade({
  portalSlug,
  titulo,
  oQueMostra,
}: AvisoDadosCidadeProps) {
  const paginasComDado = [
    { nome: "Saúde", caminho: "saude" },
    { nome: "Educação", caminho: "educacao" },
    { nome: "Emendas", caminho: "emendas" },
    { nome: "Licitações", caminho: "licitacoes" },
  ];
  return (
    <div className="space-y-6 pb-10">
      <div className="space-y-2">
        <PageEyebrow>Dados desta cidade</PageEyebrow>
        <h1>{titulo}</h1>
        <p>
          Estamos trabalhando para trazer {oQueMostra} desta cidade. Esses dados
          vêm do portal da Prefeitura, que ainda não está neste site.
        </p>
      </div>
      <section className="space-y-3">
        <h2>Quer ser avisado quando chegar?</h2>
        <AvisoDadosCidadeForm portalSlug={portalSlug} />
      </section>
      <p>
        O que já há desta cidade:{" "}
        {paginasComDado.map((pagina, indice) => (
          <span key={pagina.caminho}>
            {indice > 0 ? ", " : ""}
            <Link href={`/${portalSlug}/${pagina.caminho}`}>{pagina.nome}</Link>
          </span>
        ))}
        .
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
  oQueMostra: string,
) {
  if (!(await cidadeSemProvedorMunicipal(portalSlug))) return null;
  return (
    <AvisoDadosCidade
      portalSlug={portalSlug}
      titulo={titulo}
      oQueMostra={oQueMostra}
    />
  );
}
