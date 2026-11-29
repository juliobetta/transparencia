import { db } from "../client";
import {
  getAnoRecenteInicial,
  type OcultacaoPorAnoAnteriorDTO,
  ocultacaoPorAnoAnterior,
} from "./ano-recente";
import { ultimoPeriodoDoAno } from "./rgf-periodo";

export type StatusLrfPessoal = "normal" | "alerta" | "prudencial" | "excedido";

/**
 * Número oficial do RGF Anexo 01 (SICONFI): despesa de 12 meses, RCL ajustada e percentual
 * saem todos do mesmo período publicado. Só este bloco recebe veredito.
 */
export interface PessoalRgfDTO extends OcultacaoPorAnoAnteriorDTO {
  periodicidade: "quadrimestral" | "semestral";
  periodo: number;
  despesaPessoal12Meses: number;
  receitaCorrenteLiquidaAjustada: number;
  percentualDespesaPessoal: number;
  /** Comparação com os limites do seed; `null` quando o ano não tem os três limites cadastrados ou quando o dado é a conferir. */
  statusLrf: StatusLrfPessoal | null;
  /** A RCL ajustada foge dos períodos vizinhos ou o gasto passa do teto de plausibilidade da receita (indício de erro do ente na fonte): sem veredito e sem barra. */
  dadoAConferir: boolean;
}

export interface FolhaVsServicosMetricsDTO {
  ano: number;
  /** Estimativa do portal (folha acumulada no ano); nunca recebe veredito. */
  totalFolha: number;
  totalPago: number;
  despesaPessoalLrf: number;
  receitaCorrenteLiquida: number;
  /** Percentual estimado do portal (`despesaPessoalLrf` / RCL estimada do portal), sem veredito. */
  percentualFolha: number;
  /** Último período do RGF publicado no ano; `null` quando o ente não publicou. */
  rgf: PessoalRgfDTO | null;
  /** RGF do mesmo período (e periodicidade) do ano anterior, para comparação; `null` sem par. */
  rgfAnoAnteriorMesmoPeriodo: PessoalRgfDTO | null;
  /** Limites vigentes no ano (seed_constantes_fiscais); `null` quando não cadastrados. */
  limitesLrf: LimitesLrfPessoal | null;
}

/** Compara com os limites da lei: igual ao limite não é excesso (LRF art. 20 III b, art. 22 p. único, art. 59 §1º II). */
export function classificarStatusLrfPessoal(
  percentual: number,
  limites: LimitesLrfPessoal | null,
): StatusLrfPessoal | null {
  if (!limites) return null;
  if (percentual > limites.maximo) return "excedido";
  if (percentual > limites.prudencial) return "prudencial";
  if (percentual > limites.alerta) return "alerta";
  return "normal";
}

/** Códigos dos grupos do 13º (Regra 10); o rótulo ao cidadão fica na UI. */
export type DecimoTerceiroGrupoCodigo = "ativos" | "inativos_pensionistas";

const DECIMO_TERCEIRO_GRUPOS: readonly DecimoTerceiroGrupoCodigo[] = [
  "ativos",
  "inativos_pensionistas",
];

export interface DecimoTerceiroGrupoDTO {
  grupo: DecimoTerceiroGrupoCodigo;
  pago: number;
  /** Total pago no ano anterior; `null` quando o ano anterior não tem dado. */
  pagoAnoAnterior: number | null;
  /** Pago no ano anterior até o mesmo mês de empenho; `null` sem ano anterior ou sem mês. */
  pagoAnoAnteriorAteMesmoMes: number | null;
  /** Pago no ano menor que o do ano anterior até o mesmo mês; `false` sem régua. */
  abaixoDoMesmoPeriodo: boolean;
  /** Há ano anterior e mês de referência para comparar "até o mesmo mês". */
  temRegua: boolean;
  /** Nada pago no ano e nada pago no ano anterior até o mesmo mês (ou sem régua). */
  semPagamentoNosDoisPeriodos: boolean;
}

export interface DecimoTerceiroExecucaoMetricsDTO {
  ano: number;
  /** `ano - 1` quando o mart tem linhas dele (mesmo com pago zero); `null` caso contrário. */
  anoAnterior: number | null;
  /** Último mês (1-12) com despesa registrada no ano; base da comparação com o ano anterior. */
  mesReferencia: number | null;
  pago: number;
  /** Total pago no ano anterior; `null` sem ano anterior. */
  pagoAnoAnterior: number | null;
  /** Pago no ano anterior até o mês de referência; `null` sem ano anterior ou sem mês. */
  pagoAnoAnteriorAteMesmoMes: number | null;
  /** No ano anterior nada tinha sido pago até o mês de referência, mas houve pagamento depois. */
  anoAnteriorPagouSoDepois: boolean;
  grupos: DecimoTerceiroGrupoDTO[];
}

interface DecimoTerceiroMensalRow {
  ano: number;
  grupo_beneficiario: string;
  mes_empenho: number | null;
  mes_ultimo_registro: number | null;
  pago_13: string;
}

export interface SalaryBinMetricsDTO {
  faixa: string;
  min: number;
  max: number;
  count: number;
}

export interface DepartmentalPayrollMetricsDTO {
  descricao: string;
  pago: number;
}

const CHAVES_LIMITES_LRF_PESSOAL = {
  lrf_limite_maximo_executivo: "maximo",
  lrf_limite_prudencial_executivo: "prudencial",
  lrf_limite_alerta_executivo: "alerta",
} as const;

export interface LimitesLrfPessoal {
  maximo: number;
  prudencial: number;
  alerta: number;
}

/**
 * Lê do seed `seed_constantes_fiscais` os limites máximo, prudencial e de alerta
 * da LRF para pessoal do Executivo vigentes em cada ano. Anos sem os três
 * limites cadastrados ficam fora do mapa.
 */
async function getLimitesLrfPessoalPorAno(
  years: number[],
): Promise<Map<number, LimitesLrfPessoal>> {
  const rows = await db
    .selectFrom("seed_constantes_fiscais")
    .select(["chave", "valor_num", "ano_inicio", "ano_fim"])
    .where("dominio", "=", "pessoal")
    .where("chave", "in", Object.keys(CHAVES_LIMITES_LRF_PESSOAL))
    .execute();

  return new Map(
    years.flatMap((year) => {
      const limites = Object.fromEntries(
        rows
          .filter(
            (r) => Number(r.ano_inicio) <= year && Number(r.ano_fim) >= year,
          )
          .map((r) => [
            CHAVES_LIMITES_LRF_PESSOAL[
              r.chave as keyof typeof CHAVES_LIMITES_LRF_PESSOAL
            ],
            parseFloat(String(r.valor_num ?? "")),
          ]),
      );
      const { maximo, prudencial, alerta } = limites;
      return [maximo, prudencial, alerta].every(Number.isFinite)
        ? [[year, { maximo, prudencial, alerta }] as const]
        : [];
    }),
  );
}

/** Anos (do mais recente ao mais antigo) em que o portal tem RGF de despesa com pessoal publicado. */
export async function getAnosComRgfPessoal(
  portalSlug: string,
): Promise<number[]> {
  if (!portalSlug) return [];
  const rows = await db
    .selectFrom("fct_pessoal_rgf_metricas")
    .select("ano")
    .distinct()
    .where("portal_slug", "=", portalSlug)
    .orderBy("ano", "desc")
    .execute();
  return rows.map((r) => Number(r.ano));
}

/** Ano mais recente com RGF de pessoal do portal; `null` quando a cidade não tem nenhum. */
export async function anoMaisRecenteComRgf(
  portalSlug: string,
): Promise<number | null> {
  return (await getAnosComRgfPessoal(portalSlug))[0] ?? null;
}

export interface RgfPessoalAnoDTO {
  ano: number;
  rgf: PessoalRgfDTO | null;
  rgfAnoAnteriorMesmoPeriodo: PessoalRgfDTO | null;
  limitesLrf: LimitesLrfPessoal | null;
}

/**
 * Retorna, por ano, o último RGF de despesa com pessoal e o do mesmo período do ano anterior,
 * a partir do mart `fct_pessoal_rgf_metricas`. Não depende de folha nem de portal municipal.
 */
export async function getRgfPessoalPorAno({
  years,
  portalSlug,
}: {
  years: number[];
  portalSlug: string;
}): Promise<Map<number, RgfPessoalAnoDTO>> {
  const validYears = years.filter(
    (y) => typeof y === "number" && !Number.isNaN(y) && y > 1900,
  );
  if (!portalSlug || validYears.length === 0) return new Map();

  const anosRgf = [...new Set(validYears.flatMap((y) => [y, y - 1]))];

  const [limitesPorAno, rgfRows, anoRecenteInicial] = await Promise.all([
    getLimitesLrfPessoalPorAno(anosRgf),
    db
      .selectFrom("fct_pessoal_rgf_metricas")
      .select([
        "ano",
        "periodicidade",
        "periodo",
        "despesa_pessoal_12_meses",
        "receita_corrente_liquida_ajustada",
        "percentual_despesa_pessoal",
        "qualidade_dado",
      ])
      .where("portal_slug", "=", portalSlug)
      .where("ano", "in", anosRgf)
      .execute(),
    getAnoRecenteInicial(portalSlug),
  ]);

  const paraRgfDto = (
    r: (typeof rgfRows)[number],
    limites: LimitesLrfPessoal | null,
  ): PessoalRgfDTO => {
    const percentualDespesaPessoal = parseFloat(r.percentual_despesa_pessoal);
    const dadoAConferir = r.qualidade_dado === "dado_a_conferir";
    return {
      periodicidade: r.periodicidade as PessoalRgfDTO["periodicidade"],
      periodo: Number(r.periodo),
      despesaPessoal12Meses: parseFloat(r.despesa_pessoal_12_meses),
      receitaCorrenteLiquidaAjustada: parseFloat(
        r.receita_corrente_liquida_ajustada,
      ),
      percentualDespesaPessoal,
      statusLrf: dadoAConferir
        ? null
        : classificarStatusLrfPessoal(percentualDespesaPessoal, limites),
      dadoAConferir,
      ...ocultacaoPorAnoAnterior({
        ano: Number(r.ano),
        marcado: dadoAConferir,
        anoRecenteInicial,
      }),
    };
  };

  return new Map(
    validYears.map((year) => {
      const limites = limitesPorAno.get(year) ?? null;
      const rgfDoAno = ultimoPeriodoDoAno(rgfRows, year);
      const rgfAnterior = rgfDoAno
        ? rgfRows.find(
            (r) =>
              Number(r.ano) === year - 1 &&
              r.periodicidade === rgfDoAno.periodicidade &&
              Number(r.periodo) === Number(rgfDoAno.periodo),
          )
        : undefined;
      return [
        year,
        {
          ano: year,
          rgf: rgfDoAno ? paraRgfDto(rgfDoAno, limites) : null,
          rgfAnoAnteriorMesmoPeriodo: rgfAnterior
            ? paraRgfDto(rgfAnterior, limitesPorAno.get(year - 1) ?? null)
            : null,
          limitesLrf: limites,
        },
      ] as const;
    }),
  );
}

/**
 * Retorna folha vs serviços (comprometimento da LRF) a partir do mart atômico `fct_pessoal_folha_metricas`.
 */
export async function getFolhaVsServicosMetrics({
  years,
  empresaIds,
  portalSlug,
}: {
  years: number[];
  empresaIds?: string[] | null;
  portalSlug: string;
}): Promise<FolhaVsServicosMetricsDTO[]> {
  if (!portalSlug || !years || years.length === 0) return [];
  if (Array.isArray(empresaIds) && empresaIds.length === 0) return [];

  const validYears = years.filter(
    (y) => typeof y === "number" && !Number.isNaN(y) && y > 1900,
  );
  if (validYears.length === 0) return [];

  let query = db
    .selectFrom("fct_pessoal_folha_metricas")
    .select([
      "ano",
      (eb) => eb.fn.sum<string>("total_folha").as("total_folha"),
      (eb) =>
        eb.fn
          .sum<string>("despesa_total_pessoal_lrf")
          .as("despesa_total_pessoal_lrf"),
      (eb) => eb.fn.sum<string>("total_pago").as("total_pago"),
    ])
    .where("portal_slug", "=", portalSlug)
    .where("ano", "in", validYears);

  if (empresaIds && empresaIds.length > 0) {
    query = query.where("empresa_id", "in", empresaIds);
  }

  const [rows, rclRows, rgfPorAno] = await Promise.all([
    query.groupBy("ano").execute(),
    db
      .selectFrom("fct_fontes_receita_metricas")
      .select([
        "ano",
        (eb) =>
          eb.fn
            .sum<string>("receita_corrente_liquida")
            .as("receita_corrente_liquida"),
      ])
      .where("portal_slug", "=", portalSlug)
      .where("ano", "in", validYears)
      .groupBy("ano")
      .execute(),
    getRgfPessoalPorAno({ years: validYears, portalSlug }),
  ]);

  const folhaMap = new Map(
    rows.map((r) => [
      Number(r.ano),
      {
        totalFolha: parseFloat(r.total_folha ?? "0") || 0,
        despesaPessoalLrf: parseFloat(r.despesa_total_pessoal_lrf ?? "0") || 0,
        totalPago: parseFloat(r.total_pago ?? "0") || 0,
      },
    ]),
  );

  const rclMap = new Map(
    rclRows.map((r) => [
      Number(r.ano),
      parseFloat(r.receita_corrente_liquida ?? "0") || 0,
    ]),
  );

  return validYears.map((year) => {
    const data = folhaMap.get(year) ?? {
      totalFolha: 0,
      despesaPessoalLrf: 0,
      totalPago: 0,
    };
    const receitaCorrenteLiquida = rclMap.get(year) ?? 0;
    const percentualFolha =
      receitaCorrenteLiquida > 0
        ? Number(
            ((data.despesaPessoalLrf / receitaCorrenteLiquida) * 100).toFixed(
              2,
            ),
          )
        : 0;

    const rgfDoAno = rgfPorAno.get(year);

    return {
      ano: year,
      totalFolha: data.totalFolha,
      totalPago: data.totalPago,
      despesaPessoalLrf: data.despesaPessoalLrf,
      receitaCorrenteLiquida,
      percentualFolha,
      rgf: rgfDoAno?.rgf ?? null,
      rgfAnoAnteriorMesmoPeriodo: rgfDoAno?.rgfAnoAnteriorMesmoPeriodo ?? null,
      limitesLrf: rgfDoAno?.limitesLrf ?? null,
    };
  });
}

const somaPago = (
  linhas: DecimoTerceiroMensalRow[],
  filtro: (linha: DecimoTerceiroMensalRow) => boolean,
): number =>
  linhas
    .filter(filtro)
    .reduce((total, linha) => total + (parseFloat(linha.pago_13) || 0), 0);

/**
 * Retorna o 13º pago no ano e a régua do ano anterior (total e até o mesmo mês
 * de empenho), dividido em ativos e inativos/pensionistas, a partir do mart
 * `fct_pessoal_decimo_terceiro_mensal`.
 */
export async function getExecucaoDecimoTerceiroMetrics(
  portalSlug: string,
  year: number,
  empresaIds?: string[] | null,
): Promise<DecimoTerceiroExecucaoMetricsDTO | null> {
  if (!portalSlug || Number.isNaN(year)) return null;
  if (Array.isArray(empresaIds) && empresaIds.length === 0) return null;

  let query = db
    .selectFrom("fct_pessoal_decimo_terceiro_mensal")
    .select((eb) => [
      "ano",
      "grupo_beneficiario",
      "mes_empenho",
      "mes_ultimo_registro",
      eb.fn.sum<string>("pago_13").as("pago_13"),
    ])
    .where("portal_slug", "=", portalSlug)
    .where("ano", "in", [year, year - 1])
    .groupBy([
      "ano",
      "grupo_beneficiario",
      "mes_empenho",
      "mes_ultimo_registro",
    ]);

  if (empresaIds && empresaIds.length > 0) {
    query = query.where("empresa_id", "in", empresaIds);
  }

  const linhas = (await query.execute()) as DecimoTerceiroMensalRow[];
  const linhasAno = linhas.filter((linha) => linha.ano === year);
  const linhasAnoAnterior = linhas.filter((linha) => linha.ano === year - 1);

  if (linhasAno.length === 0 && linhasAnoAnterior.length === 0) return null;
  const pago = somaPago(linhasAno, () => true);

  const meses = linhasAno
    .flatMap((linha) => [linha.mes_empenho, linha.mes_ultimo_registro])
    .filter((mes): mes is number => mes !== null);
  const mesReferencia = meses.length > 0 ? Math.max(...meses) : null;
  const temAnoAnterior = linhasAnoAnterior.length > 0;

  // Linhas do ano anterior sem mês de empenho (nem data nem coluna mes) entram no total
  // do ano, mas não na régua "até o mesmo mês": sem mês não dá para saber se cabem na janela.
  const reguaDoAnoAnterior = (
    filtro: (linha: DecimoTerceiroMensalRow) => boolean,
  ) => ({
    pagoAnoAnterior: temAnoAnterior
      ? somaPago(linhasAnoAnterior, filtro)
      : null,
    pagoAnoAnteriorAteMesmoMes:
      temAnoAnterior && mesReferencia !== null
        ? somaPago(
            linhasAnoAnterior,
            (linha) =>
              filtro(linha) &&
              linha.mes_empenho !== null &&
              linha.mes_empenho <= mesReferencia,
          )
        : null,
  });

  const grupos = DECIMO_TERCEIRO_GRUPOS.map((grupo): DecimoTerceiroGrupoDTO => {
    const doGrupo = (linha: DecimoTerceiroMensalRow) =>
      linha.grupo_beneficiario === grupo;
    const pagoDoGrupo = somaPago(linhasAno, doGrupo);
    const regua = reguaDoAnoAnterior(doGrupo);
    return {
      grupo,
      pago: pagoDoGrupo,
      ...regua,
      abaixoDoMesmoPeriodo:
        regua.pagoAnoAnteriorAteMesmoMes !== null &&
        pagoDoGrupo < regua.pagoAnoAnteriorAteMesmoMes,
      temRegua: regua.pagoAnoAnteriorAteMesmoMes !== null,
      semPagamentoNosDoisPeriodos:
        pagoDoGrupo === 0 && !regua.pagoAnoAnteriorAteMesmoMes,
    };
  });

  const reguaTotal = reguaDoAnoAnterior(() => true);

  return {
    ano: year,
    anoAnterior: temAnoAnterior ? year - 1 : null,
    mesReferencia,
    pago,
    ...reguaTotal,
    anoAnteriorPagouSoDepois:
      reguaTotal.pagoAnoAnteriorAteMesmoMes === 0 &&
      (reguaTotal.pagoAnoAnterior ?? 0) > 0,
    grupos,
  };
}

/** Primeiro mês (1-12) em que a home passa a mostrar o 13º; vai até dezembro. */
const DECIMO_TERCEIRO_WINDOW_START_MONTH = 11;

/**
 * Janela sazonal do 13º na home: novembro e dezembro do ano corrente.
 * Regra única do portal; o prazo legal de cada município não entra aqui.
 */
export function isDecimoTerceiroWindowOpen(
  hoje: Date,
  anoAtivo: number,
): boolean {
  return (
    hoje.getFullYear() === anoAtivo &&
    hoje.getMonth() + 1 >= DECIMO_TERCEIRO_WINDOW_START_MONTH
  );
}

/**
 * 13º para a home: só dentro da janela sazonal; fora dela (ou sem dado) devolve `null`.
 */
export async function getDecimoTerceiroHome(
  portalSlug: string,
  year: number,
  options: { empresaIds?: string[] | null; hoje?: Date } = {},
): Promise<DecimoTerceiroExecucaoMetricsDTO | null> {
  const { empresaIds, hoje = new Date() } = options;
  if (!isDecimoTerceiroWindowOpen(hoje, year)) return null;
  return getExecucaoDecimoTerceiroMetrics(portalSlug, year, empresaIds);
}

/**
 * Retorna o percentual de chefias ocupadas por servidores efetivos a partir de `fct_pessoal_folha_metricas`.
 */
export async function getPercentualChefiasEfetivasMetrics(
  portalSlug: string,
  year: number,
  empresaIds?: string[] | null,
): Promise<number | null> {
  if (!portalSlug || Number.isNaN(year)) return null;
  if (Array.isArray(empresaIds) && empresaIds.length === 0) return null;

  let query = db
    .selectFrom("fct_pessoal_folha_metricas")
    .select((eb) => [
      eb.fn.sum<string>("efetivos_confianca").as("efetivos_confianca"),
      eb.fn.sum<string>("comissionados_externos").as("comissionados_externos"),
    ])
    .where("portal_slug", "=", portalSlug)
    .where("ano", "=", year);

  if (empresaIds && empresaIds.length > 0) {
    query = query.where("empresa_id", "in", empresaIds);
  }

  const row = await query.executeTakeFirst();
  const efetivos = parseFloat(row?.efetivos_confianca ?? "0") || 0;
  const comissionados = parseFloat(row?.comissionados_externos ?? "0") || 0;
  const total = efetivos + comissionados;

  return total > 0 ? Number(((efetivos / total) * 100).toFixed(1)) : null;
}

/**
 * Retorna a distribuição por faixas salariais (bins de proventos) a partir de `fct_pessoal_folha_metricas`.
 */
export async function getDistribuicaoProventosMetrics(
  portalSlug: string,
  year: number,
  empresaIds?: string[] | null,
): Promise<SalaryBinMetricsDTO[]> {
  if (!portalSlug || Number.isNaN(year)) return [];
  if (Array.isArray(empresaIds) && empresaIds.length === 0) return [];

  let query = db
    .selectFrom("fct_pessoal_folha_metricas")
    .select((eb) => [
      eb.fn.sum<string>("bin_0_25k").as("bin_0_25k"),
      eb.fn.sum<string>("bin_25k_5k").as("bin_25k_5k"),
      eb.fn.sum<string>("bin_5k_75k").as("bin_5k_75k"),
      eb.fn.sum<string>("bin_75k_10k").as("bin_75k_10k"),
      eb.fn.sum<string>("bin_10k_125k").as("bin_10k_125k"),
      eb.fn.sum<string>("bin_125k_15k").as("bin_125k_15k"),
      eb.fn.sum<string>("bin_15k_175k").as("bin_15k_175k"),
      eb.fn.sum<string>("bin_175k_20k").as("bin_175k_20k"),
      eb.fn.sum<string>("bin_acima_20k").as("bin_acima_20k"),
    ])
    .where("portal_slug", "=", portalSlug)
    .where("ano", "=", year);

  if (empresaIds && empresaIds.length > 0) {
    query = query.where("empresa_id", "in", empresaIds);
  }

  const row = await query.executeTakeFirst();

  const BINS = [
    { faixa: "R$ 0 - 2,5k", min: 0, max: 2500, key: "bin_0_25k" as const },
    { faixa: "R$ 2,5k - 5k", min: 2500, max: 5000, key: "bin_25k_5k" as const },
    { faixa: "R$ 5k - 7,5k", min: 5000, max: 7500, key: "bin_5k_75k" as const },
    {
      faixa: "R$ 7,5k - 10k",
      min: 7500,
      max: 10000,
      key: "bin_75k_10k" as const,
    },
    {
      faixa: "R$ 10k - 12,5k",
      min: 10000,
      max: 12500,
      key: "bin_10k_125k" as const,
    },
    {
      faixa: "R$ 12,5k - 15k",
      min: 12500,
      max: 15000,
      key: "bin_125k_15k" as const,
    },
    {
      faixa: "R$ 15k - 17,5k",
      min: 15000,
      max: 17500,
      key: "bin_15k_175k" as const,
    },
    {
      faixa: "R$ 17,5k - 20k",
      min: 17500,
      max: 20000,
      key: "bin_175k_20k" as const,
    },
    {
      faixa: "> R$ 20k",
      min: 20000,
      max: Infinity,
      key: "bin_acima_20k" as const,
    },
  ];

  return BINS.map((bin) => ({
    faixa: bin.faixa,
    min: bin.min,
    max: bin.max,
    count: Number(row?.[bin.key] ?? 0),
  }));
}

/**
 * Retorna a folha por agrupamento departamental a partir de `fct_pessoal_departamento_metricas`.
 */
export async function getDepartmentalPayrollMetrics(
  portalSlug: string,
  year: number,
  empresaIds?: string[] | null,
): Promise<DepartmentalPayrollMetricsDTO[]> {
  if (!portalSlug || Number.isNaN(year)) return [];
  if (Array.isArray(empresaIds) && empresaIds.length === 0) return [];

  let query = db
    .selectFrom("fct_pessoal_departamento_metricas")
    .select((eb) => [
      "descricao",
      eb.fn.sum<string>("total_pago").as("total_pago"),
    ])
    .where("portal_slug", "=", portalSlug)
    .where("ano", "=", year);

  if (empresaIds && empresaIds.length > 0) {
    query = query.where("empresa_id", "in", empresaIds);
  }

  const rows = await query
    .groupBy("descricao")
    .orderBy("total_pago", "desc")
    .execute();

  return rows.map((r) => ({
    descricao: String(r.descricao || ""),
    pago: parseFloat(String(r.total_pago ?? "0")) || 0,
  }));
}

/**
 * Retorna o limite máximo da LRF para despesa com pessoal do Poder Executivo para o ano especificado,
 * consultando a constante fiscal cadastrada (`lrf_limite_maximo_executivo`).
 */
export async function getLimiteMaximoLrfPessoal(
  year: number,
): Promise<number | null> {
  if (typeof year !== "number" || Number.isNaN(year)) return null;

  const row = await db
    .selectFrom("seed_constantes_fiscais")
    .select("valor_num")
    .where("dominio", "=", "pessoal")
    .where("chave", "=", "lrf_limite_maximo_executivo")
    .where("ano_inicio", "<=", year)
    .where("ano_fim", ">=", year)
    .executeTakeFirst();

  return row?.valor_num ? parseFloat(String(row.valor_num)) : null;
}
