import type { LacunaCoberturaDTO, NivelCobertura } from "@transparencia/db";
import { Badge } from "@transparencia/ui";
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
      <ul>
        {linhas.map(({ lacuna, rotulo }) => (
          <li
            key={lacuna.secao}
            className="border-line flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b py-3 first:border-t"
          >
            <span className="flex min-w-0 flex-col">
              <span className="font-semibold">{rotulo}</span>
              <span className="caption">{lacuna.descricao}</span>
              {lacuna.semPortalMunicipal && (
                <span className="caption">{NOTA_SEM_PORTAL_MUNICIPAL}</span>
              )}
              {lacuna.secao === "contratos_licitacoes" &&
                hrefContratosLicitacoes && (
                  <Link href={hrefContratosLicitacoes}>
                    Ver os contratos e licitações
                  </Link>
                )}
              {lacuna.secao === "emendas" && hrefEmendas && (
                <Link href={hrefEmendas}>Ver as emendas federais</Link>
              )}
            </span>
            <Badge>{ROTULO_NIVEL[lacuna.nivel]}</Badge>
          </li>
        ))}
      </ul>
    </SectionWithHeader>
  );
}
