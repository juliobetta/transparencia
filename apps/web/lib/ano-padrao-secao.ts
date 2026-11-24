/** Textos de uma seção de cidade sem portal municipal quando o ano pedido não tem dado, num lugar só para a revisão de linguagem. */
export const TEXTOS_SEM_DADO_NO_ANO = {
  /** Frase de cada seção quando o Tesouro ainda não tem o dado do ano. */
  pessoal: (ano: number) =>
    `O relatório de gasto com pessoal de ${ano} ainda não está disponível no Tesouro.`,
  saude: (ano: number) =>
    `Os dados de saúde de ${ano} ainda não estão disponíveis no sistema do Ministério da Saúde (SIOPS). Isso não quer dizer que a cidade não aplicou em saúde.`,
  educacao: (ano: number) =>
    `Os dados de educação de ${ano} ainda não estão disponíveis no sistema do FNDE (SIOPE). Isso não quer dizer que a cidade não aplicou em educação.`,
  caixa: (ano: number) =>
    `O saldo em caixa e nos bancos de ${ano} ainda não está disponível no Tesouro.`,
  caixaPrevidencia: (ano: number) =>
    `O saldo em caixa do fundo de aposentadoria de ${ano} ainda não está disponível no Tesouro.`,
  verUltimoAno: (ano: number) => `Ver o último ano com dado (${ano})`,
  voltar: "Voltar à página da cidade",
} as const;

export type AnoDaSecao =
  | { tipo: "ok"; ano: number }
  | { tipo: "redirecionar"; ano: number }
  | { tipo: "sem_dado_no_ano"; ano: number; ultimoAno: number }
  | { tipo: "sem_dado" };

/**
 * Decide o ano de uma seção que só existe onde há dado. Sem `?ano=`, abre no ano mais recente que tem dado
 * (redireciona quando ele não é o corrente, para o seletor de ano mostrar o mesmo ano); com `?ano=` explícito, respeita
 * o pedido, e avisa quando ele não tem dado mas a cidade tem em outros anos. `anos` vem do `@transparencia/db`.
 */
export function resolverAnoDaSecao({
  anoPedido,
  anos,
  anoCorrente,
}: {
  anoPedido?: string;
  anos: number[];
  anoCorrente: number;
}): AnoDaSecao {
  if (anos.length === 0) return { tipo: "sem_dado" };
  const ultimoAno = Math.max(...anos);
  const pedido = anoPedido ? Number(anoPedido) : Number.NaN;
  if (Number.isInteger(pedido) && pedido > 1900) {
    return anos.includes(pedido)
      ? { tipo: "ok", ano: pedido }
      : { tipo: "sem_dado_no_ano", ano: pedido, ultimoAno };
  }
  if (anos.includes(anoCorrente)) return { tipo: "ok", ano: anoCorrente };
  return { tipo: "redirecionar", ano: ultimoAno };
}

/** Endereço da seção no ano escolhido, mantendo os demais parâmetros da URL (ex.: `entidades`). */
export function urlDaSecaoNoAno({
  portalSlug,
  caminho,
  ano,
  searchParams = {},
}: {
  portalSlug: string;
  caminho: string;
  ano: number;
  searchParams?: Record<string, string | string[] | undefined>;
}): string {
  const parametros = new URLSearchParams();
  for (const [chave, valor] of Object.entries(searchParams)) {
    if (chave === "ano" || valor === undefined) continue;
    for (const item of [valor].flat()) parametros.append(chave, item);
  }
  parametros.set("ano", String(ano));
  return `/${portalSlug}/${caminho}?${parametros.toString()}`;
}
