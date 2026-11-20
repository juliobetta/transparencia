import type { LacunaCoberturaDTO, NivelCobertura } from "@transparencia/db";
import { Badge } from "@transparencia/ui";
import { SectionWithHeader } from "./section-with-header";

const ROTULO_SECAO: Record<string, string> = {
  saude: "Saúde",
  educacao: "Educação",
  obras: "Obras",
  receitas: "Receitas",
  despesas: "Despesas",
  farmacia: "Farmácia",
  contratos_licitacoes: "Contratos e licitações",
  emendas: "Emendas",
};

const ROTULO_NIVEL: Record<NivelCobertura, string> = {
  completa: "Completa",
  parcial: "Só parte dos dados",
  defasada: "Verificada há mais tempo que o previsto",
  sem_dado_na_fonte: "A fonte não traz dados desta cidade",
  sem_envio_base_federal: "Fora da base nacional",
  fonte_indisponivel: "Não conseguimos verificar a fonte agora",
  fonte_nao_configurada: "Ainda não incluída",
};

export interface BlocoCoberturaProps {
  lacunas: LacunaCoberturaDTO[];
}

/** Fora da dobra: o que o portal ainda não mostra para esta cidade, uma linha por área. */
export function BlocoCobertura({ lacunas }: BlocoCoberturaProps) {
  if (lacunas.length === 0) return null;
  return (
    <SectionWithHeader
      id="cobertura"
      title="O que este portal cobre"
      description="O que ainda não aparece para esta cidade, área por área."
    >
      <ul>
        {lacunas.map((lacuna) => (
          <li
            key={lacuna.secao}
            className="border-line flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b py-3 first:border-t"
          >
            <span className="flex min-w-0 flex-col">
              <span className="font-semibold">
                {ROTULO_SECAO[lacuna.secao] ?? lacuna.secao}
              </span>
              <span className="caption">{lacuna.descricao}</span>
            </span>
            <Badge>{ROTULO_NIVEL[lacuna.nivel]}</Badge>
          </li>
        ))}
      </ul>
    </SectionWithHeader>
  );
}
