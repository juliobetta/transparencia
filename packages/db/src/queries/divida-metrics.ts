import { db } from "../client";
import {
  getAnoRecenteInicial,
  type OcultacaoPorAnoAnteriorDTO,
  ocultacaoPorAnoAnterior,
} from "./ano-recente";
import { ultimoPeriodoDoAno } from "./rgf-periodo";

/** Códigos do mart `fct_divida_rgf_metricas` (Regra 10); o rótulo ao cidadão fica na UI. */
export type StatusDivida =
  | "abaixo_do_alerta"
  | "perto_do_limite"
  | "acima_do_limite"
  | "divida_liquida_negativa"
  | "dado_a_conferir"
  | "sem_limite_cadastrado";

export type MotivoDadoAConferir =
  | "receita_ausente"
  | "receita_destoa_dos_vizinhos"
  | "despesa_pessoal_acima_do_plausivel"
  | "limite_siconfi_destoa";

/**
 * Dívida consolidada líquida de um período do RGF (Anexo 02, ou Anexo 06 no demonstrativo simplificado).
 * O percentual do limite é cálculo do portal (dívida líquida ÷ limite legal sobre a RCL ajustada), não o percentual do RGF.
 */
export interface DividaRgfDTO extends OcultacaoPorAnoAnteriorDTO {
  periodicidade: "quadrimestral" | "semestral";
  periodo: number;
  origemAnexo: "divida_consolidada" | "simplificado";
  /** Só no Anexo 02; `null` no demonstrativo simplificado. */
  dividaConsolidada: number | null;
  /** Só no Anexo 02; `null` no demonstrativo simplificado. */
  deducoesDividaConsolidada: number | null;
  /** Negativa quando as deduções superam a dívida. */
  dividaConsolidadaLiquida: number;
  receitaCorrenteLiquidaAjustada: number | null;
  /** Dívida líquida ÷ RCL ajustada, em %; é o percentual da lei, só para "Ver detalhes". */
  percentualDividaLiquidaReceita: number | null;
  limitePercentualReceita: number | null;
  alertaPercentualDoLimite: number | null;
  limiteDividaReais: number | null;
  /** `null` com dívida líquida negativa ou sem limite. */
  percentualDoLimite: number | null;
  motivoDadoAConferir: MotivoDadoAConferir | null;
  /** Sem veredito e sem barra quando `dado_a_conferir`. */
  statusDivida: StatusDivida;
}

export interface BaseLegalDTO {
  baseLegal: string | null;
  urlBaseLegal: string | null;
}

export interface RgfDividaAnoDTO {
  ano: number;
  rgf: DividaRgfDTO | null;
  /** Base legal do limite (Resolução do Senado) vigente no ano, do seed; `null` sem cadastro. */
  baseLegalLimite: BaseLegalDTO | null;
  /** Base legal do alerta de 90% (LRF art. 59 §1º III) vigente no ano, do seed; `null` sem cadastro. */
  baseLegalAlerta: BaseLegalDTO | null;
}

const CHAVE_LIMITE = "lrf_limite_divida_consolidada_liquida_municipio";
const CHAVE_ALERTA = "lrf_alerta_divida_percentual_do_limite";

const numeroOuNulo = (valor: string | number | null | undefined) => {
  const numero = parseFloat(String(valor ?? ""));
  return Number.isFinite(numero) ? numero : null;
};

/**
 * Retorna, por ano, o último RGF com a dívida consolidada líquida, a partir do mart `fct_divida_rgf_metricas`.
 * Ano sem linha devolve `rgf: null`: a tela nunca presume "dentro do limite" sem dado.
 */
export async function getRgfDividaPorAno({
  years,
  portalSlug,
}: {
  years: number[];
  portalSlug: string;
}): Promise<Map<number, RgfDividaAnoDTO>> {
  const validYears = years.filter(
    (y) => typeof y === "number" && !Number.isNaN(y) && y > 1900,
  );
  if (!portalSlug || validYears.length === 0) return new Map();

  const [rows, bases, anoRecenteInicial] = await Promise.all([
    db
      .selectFrom("fct_divida_rgf_metricas")
      .select([
        "ano",
        "periodicidade",
        "periodo",
        "origem_anexo",
        "divida_consolidada",
        "deducoes_divida_consolidada",
        "divida_consolidada_liquida",
        "receita_corrente_liquida_ajustada",
        "percentual_divida_liquida_receita",
        "limite_percentual_receita",
        "alerta_percentual_do_limite",
        "limite_divida_reais",
        "percentual_do_limite",
        "motivo_dado_a_conferir",
        "status_divida",
      ])
      .where("portal_slug", "=", portalSlug)
      .where("ano", "in", validYears)
      .execute(),
    db
      .selectFrom("seed_constantes_fiscais")
      .select([
        "chave",
        "base_legal",
        "url_base_legal",
        "ano_inicio",
        "ano_fim",
      ])
      .where("dominio", "=", "divida")
      .where("chave", "in", [CHAVE_LIMITE, CHAVE_ALERTA])
      .execute(),
    getAnoRecenteInicial(portalSlug),
  ]);

  const baseLegalVigente = (
    chave: string,
    ano: number,
  ): BaseLegalDTO | null => {
    const vigente = bases.find(
      (b) =>
        b.chave === chave &&
        (b.ano_inicio === null || Number(b.ano_inicio) <= ano) &&
        Number(b.ano_fim) >= ano,
    );
    return vigente
      ? { baseLegal: vigente.base_legal, urlBaseLegal: vigente.url_base_legal }
      : null;
  };

  return new Map(
    validYears.map((ano) => {
      const r = ultimoPeriodoDoAno(rows, ano);
      const rgf: DividaRgfDTO | null = r && {
        periodicidade: r.periodicidade as DividaRgfDTO["periodicidade"],
        periodo: Number(r.periodo),
        origemAnexo: r.origem_anexo as DividaRgfDTO["origemAnexo"],
        dividaConsolidada: numeroOuNulo(r.divida_consolidada),
        deducoesDividaConsolidada: numeroOuNulo(r.deducoes_divida_consolidada),
        dividaConsolidadaLiquida: parseFloat(r.divida_consolidada_liquida),
        receitaCorrenteLiquidaAjustada: numeroOuNulo(
          r.receita_corrente_liquida_ajustada,
        ),
        percentualDividaLiquidaReceita: numeroOuNulo(
          r.percentual_divida_liquida_receita,
        ),
        limitePercentualReceita: numeroOuNulo(r.limite_percentual_receita),
        alertaPercentualDoLimite: numeroOuNulo(r.alerta_percentual_do_limite),
        limiteDividaReais: numeroOuNulo(r.limite_divida_reais),
        percentualDoLimite: numeroOuNulo(r.percentual_do_limite),
        motivoDadoAConferir:
          (r.motivo_dado_a_conferir as MotivoDadoAConferir | null) ?? null,
        statusDivida: r.status_divida as StatusDivida,
        ...ocultacaoPorAnoAnterior({
          ano,
          marcado: r.status_divida === "dado_a_conferir",
          anoRecenteInicial,
        }),
      };
      return [
        ano,
        {
          ano,
          rgf,
          baseLegalLimite: baseLegalVigente(CHAVE_LIMITE, ano),
          baseLegalAlerta: baseLegalVigente(CHAVE_ALERTA, ano),
        },
      ] as const;
    }),
  );
}
