import type { LacunaCoberturaDTO, NivelCobertura } from "@transparencia/db";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { SectionWithHeader } from "./section-with-header";

const ROTULO_SECAO = {
  saude: "Saúde",
  educacao: "Educação",
  obras: "Obras",
  receitas: "Receitas",
  despesas: "Despesas",
  farmacia: "Farmácia",
  contratos_licitacoes: "Contratos e licitações",
  emendas: "Emendas",
} as const;

type SecaoConhecida = keyof typeof ROTULO_SECAO;

const ROTULO_NIVEL: Record<NivelCobertura, string> = {
  completa: "Completa",
  parcial: "Só parte dos dados",
  defasada: "Verificada há mais tempo que o previsto",
  sem_dado_na_fonte: "A fonte não traz dados desta cidade",
  sem_envio_base_federal: "Fora da base nacional",
  fonte_indisponivel: "Não conseguimos verificar a fonte agora",
  fonte_nao_configurada: "Ainda não incluída",
};

const NOTA_SEM_PORTAL_MUNICIPAL =
  "O portal da Prefeitura ainda não está incluído neste site.";

const isSecaoConhecida = (secao: string): secao is SecaoConhecida =>
  secao in ROTULO_SECAO;

/** Seção sem rótulo cadastrado vira o código em palavras, com a inicial maiúscula. */
const rotuloDaSecao = (secao: string): string => {
  if (isSecaoConhecida(secao)) return ROTULO_SECAO[secao];
  const palavras = secao.replaceAll("_", " ");
  return palavras.charAt(0).toUpperCase() + palavras.slice(1);
};

const hrefDaLinha = (
  secao: string,
  destinos: { hrefContratosLicitacoes?: string; hrefEmendas?: string },
): string | undefined => {
  if (secao === "contratos_licitacoes") return destinos.hrefContratosLicitacoes;
  if (secao === "emendas") return destinos.hrefEmendas;
  return undefined;
};

export interface BlocoCoberturaProps {
  lacunas: LacunaCoberturaDTO[];
  /** Destino do link da linha de contratos e licitações; sem ele a linha não linka. */
  hrefContratosLicitacoes?: string;
  /** Destino do link da linha de emendas; sem ele a linha não linka. */
  hrefEmendas?: string;
}

/** Fora da dobra: o que o portal ainda não mostra para esta cidade, uma linha por área. */
export function BlocoCobertura({
  lacunas,
  hrefContratosLicitacoes,
  hrefEmendas,
}: BlocoCoberturaProps) {
  if (lacunas.length === 0) return null;
  const linhas = lacunas
    .map((lacuna) => ({ lacuna, rotulo: rotuloDaSecao(lacuna.secao) }))
    .sort((a, b) => a.rotulo.localeCompare(b.rotulo, "pt-BR"));
  return (
    <SectionWithHeader
      id="cobertura"
      title="O que este portal cobre"
      description="O que ainda não aparece para esta cidade, área por área."
    >
      <ul className="grid grid-cols-1">
        {linhas.map(({ lacuna, rotulo }) => {
          const href = hrefDaLinha(lacuna.secao, {
            hrefContratosLicitacoes,
            hrefEmendas,
          });
          const conteudo = (
            <>
              <span className="flex min-w-0 flex-col">
                <span
                  className={
                    href
                      ? "group-hover:text-brand font-semibold group-hover:underline"
                      : "font-semibold"
                  }
                >
                  {rotulo}
                </span>
                <span className="caption">{ROTULO_NIVEL[lacuna.nivel]}</span>
                <span className="caption">{lacuna.descricao}</span>
                {lacuna.semPortalMunicipal && (
                  <span className="caption">{NOTA_SEM_PORTAL_MUNICIPAL}</span>
                )}
              </span>
              {href && (
                <ChevronRight
                  className="text-mute h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
              )}
            </>
          );
          return (
            <li
              key={lacuna.secao}
              className="border-line border-b first:border-t"
            >
              {href ? (
                <Link
                  href={href}
                  className="group text-ink flex min-h-16 items-center justify-between gap-3 py-3 no-underline"
                >
                  {conteudo}
                </Link>
              ) : (
                <div className="text-mute flex min-h-16 items-center justify-between gap-3 py-3">
                  {conteudo}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </SectionWithHeader>
  );
}
