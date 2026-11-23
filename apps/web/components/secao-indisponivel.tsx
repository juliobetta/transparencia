import {
  type CoberturaSecaoDTO,
  getCoberturaPorSecao,
  getPortalConfig,
  portalSemProvedorMunicipal,
} from "@transparencia/db";
import Link from "next/link";
import { TEXTOS_SEM_DADO_NO_ANO } from "@/lib/ano-padrao-secao";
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

export interface SecaoSemDadoNoAnoProps {
  portalSlug: string;
  titulo: string;
  /** O que a Prefeitura não enviou, em linguagem comum (ex.: "o relatório de gasto com pessoal"). */
  oQue: string;
  ano: number;
  ultimoAno: number;
  /** Caminho da seção na cidade, sem barra inicial (ex.: "pessoal"). */
  caminho: string;
}

/** Cidade incluída cuja Prefeitura ainda não enviou o dado do ano pedido, mas tem de outros anos. */
export function SecaoSemDadoNoAno({
  portalSlug,
  titulo,
  oQue,
  ano,
  ultimoAno,
  caminho,
}: SecaoSemDadoNoAnoProps) {
  return (
    <div className="space-y-2 pb-10">
      <PageEyebrow>Dados desta cidade</PageEyebrow>
      <h1>{titulo}</h1>
      <p>{TEXTOS_SEM_DADO_NO_ANO.mensagem(oQue, ano)}</p>
      <p>
        <Link href={`/${portalSlug}/${caminho}?ano=${ultimoAno}`}>
          {TEXTOS_SEM_DADO_NO_ANO.verUltimoAno(ultimoAno)}
        </Link>
      </p>
      <p>
        <Link href={`/${portalSlug}`}>{TEXTOS_SEM_DADO_NO_ANO.voltar}</Link>
      </p>
    </div>
  );
}

export interface AvisoDadosCidadeProps {
  portalSlug: string;
  titulo: string;
  /** O que a página mostraria, em linguagem comum (ex.: "o dinheiro que entra nos cofres da Prefeitura"). */
  oQueMostra: string;
  /** Páginas da cidade que têm dado de verdade; vazio não mostra a linha, para nunca prometer o que não existe. */
  paginasComDado?: PaginaComDado[];
}

export interface PaginaComDado {
  nome: string;
  caminho: string;
}

const PAGINAS_POR_SECAO: Record<string, PaginaComDado> = {
  saude: { nome: "Saúde", caminho: "saude" },
  educacao: { nome: "Educação", caminho: "educacao" },
  emendas: { nome: "Emendas", caminho: "emendas" },
  contratos_licitacoes: { nome: "Licitações", caminho: "licitacoes" },
};

const NIVEIS_COM_DADO: readonly CoberturaSecaoDTO["nivel"][] = [
  "completa",
  "parcial",
  "defasada",
];

/** Páginas cuja seção de cobertura entrega dado (ao menos parte dele). */
export const paginasComDadoDaCobertura = (
  cobertura: CoberturaSecaoDTO[],
): PaginaComDado[] =>
  cobertura
    .filter((secao) => NIVEIS_COM_DADO.includes(secao.nivel))
    .flatMap((secao) => PAGINAS_POR_SECAO[secao.secao] ?? []);

/** Seção cujo dado só vem do portal da Prefeitura: avisa que estamos trabalhando e oferece ser avisado. */
export function AvisoDadosCidade({
  portalSlug,
  titulo,
  oQueMostra,
  paginasComDado = [],
}: AvisoDadosCidadeProps) {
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
      {paginasComDado.length > 0 ? (
        <p>
          O que já há desta cidade:{" "}
          {paginasComDado.map((pagina, indice) => (
            <span key={pagina.caminho}>
              {indice > 0 ? ", " : ""}
              <Link href={`/${portalSlug}/${pagina.caminho}`}>
                {pagina.nome}
              </Link>
            </span>
          ))}
          .
        </p>
      ) : null}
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
  const cobertura = await getCoberturaPorSecao(portalSlug.trim()).catch(
    (): CoberturaSecaoDTO[] => [],
  );
  return (
    <AvisoDadosCidade
      portalSlug={portalSlug}
      titulo={titulo}
      oQueMostra={oQueMostra}
      paginasComDado={paginasComDadoDaCobertura(cobertura)}
    />
  );
}
