const PERIODOS_POR_PERIODICIDADE = { quadrimestral: 3, semestral: 2 } as const;

/** Fração do exercício que o período do RGF cobre; Q3 e S2 empatam em 1, o que só importa se o ente trocar de periodicidade no meio do ano. */
export function andamentoDoPeriodo(r: {
  periodicidade: string;
  periodo: number | string;
}): number {
  return (
    Number(r.periodo) /
    (PERIODOS_POR_PERIODICIDADE[
      r.periodicidade as keyof typeof PERIODOS_POR_PERIODICIDADE
    ] ?? Number.POSITIVE_INFINITY)
  );
}

/** Último período publicado no ano, ou `null` quando o ente não publicou. */
export function ultimoPeriodoDoAno<
  T extends {
    ano: number | string;
    periodicidade: string;
    periodo: number | string;
  },
>(rows: T[], ano: number): T | null {
  return rows
    .filter((r) => Number(r.ano) === ano)
    .reduce<T | null>(
      (maisRecente, r) =>
        !maisRecente || andamentoDoPeriodo(r) > andamentoDoPeriodo(maisRecente)
          ? r
          : maisRecente,
      null,
    );
}
