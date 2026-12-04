import { db } from "../client";

/** Por que o período não aparece na tela (código, Regra 10); o texto ao cidadão fica na UI. */
export type MotivoOcultacaoPorAnoAnterior = "valores_inconsistentes_entre_si";

export interface OcultacaoPorAnoAnteriorDTO {
  /** Período marcado de ano anterior ao recente da cidade: a tela não mostra o número e explica o motivo. */
  ocultoPorAnoAnterior: boolean;
  motivoOcultacao: MotivoOcultacaoPorAnoAnterior | null;
}

/**
 * Primeiro exercício considerado recente da cidade: o último ano com RGF dela e os anteriores até
 * `anos_recentes_que_bloqueiam` (seed de constantes), calculado em `fct_qualidade_por_cidade`.
 * `null` quando a cidade não tem RGF: nada é anterior ao recente. Falha aberta: se a leitura falhar, devolve `null`
 * (nada fica oculto e a tela segue com "dado a conferir") em vez de derrubar a seção que só pede o ocultamento.
 */
export async function getAnoRecenteInicial(
  portalSlug: string,
): Promise<number | null> {
  try {
    const linha = await db
      .selectFrom("fct_qualidade_por_cidade")
      .select("ano_recente_inicial")
      .where("portal_slug", "=", portalSlug)
      .executeTakeFirst();
    const anoRecenteInicial = linha?.ano_recente_inicial;
    return anoRecenteInicial === null || anoRecenteInicial === undefined
      ? null
      : Number(anoRecenteInicial);
  } catch {
    return null;
  }
}

/** Só período marcado (dado a conferir ou divergência acima do limiar) de ano anterior ao recente fica oculto. */
export function ocultacaoPorAnoAnterior({
  ano,
  marcado,
  anoRecenteInicial,
}: {
  ano: number;
  marcado: boolean;
  anoRecenteInicial: number | null;
}): OcultacaoPorAnoAnteriorDTO {
  const oculto =
    marcado && anoRecenteInicial !== null && Number(ano) < anoRecenteInicial;
  return {
    ocultoPorAnoAnterior: oculto,
    motivoOcultacao: oculto ? "valores_inconsistentes_entre_si" : null,
  };
}
