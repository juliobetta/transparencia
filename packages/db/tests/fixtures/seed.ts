import { randomUUID } from "node:crypto";
import { db } from "../../src/client";

/**
 * Cada arquivo de spec deve criar seu próprio slug via `createFixturePortalSlug()`
 * e usá-lo em todos os seeds/queries/cleanup daquele arquivo. O vitest roda
 * arquivos de teste em paralelo (workers/processos distintos) contra o mesmo
 * Postgres; um slug fixo compartilhado faria o cleanup de um arquivo apagar
 * dados que outro arquivo ainda está usando.
 */
export function createFixturePortalSlug(): string {
  return `fixture_test_${randomUUID()}`;
}

let seq = 0;
function nextId(prefix: string): string {
  seq += 1;
  return `${prefix}_${seq}`;
}

export interface PosicaoFiscalRow {
  portalSlug: string;
  empresaId: string;
  ano: number;
  totalArrecadado?: number;
  despesasPagas?: number;
  restosLiquidadosNoAno?: number;
  restosPagosNoAno?: number;
  restosPendentesAdmAnterior?: number;
  restosPendentesAdmAtual?: number;
  saldoEstimado?: number;
}

export async function seedPosicaoFiscal(row: PosicaoFiscalRow): Promise<void> {
  await db
    .insertInto("fct_posicao_fiscal_metricas")
    .values({
      posicao_fiscal_id: nextId("pf"),
      portal_slug: row.portalSlug,
      empresa_id: row.empresaId,
      ano: row.ano,
      total_arrecadado: row.totalArrecadado ?? 0,
      despesas_pagas: row.despesasPagas ?? 0,
      restos_liquidados_no_ano: row.restosLiquidadosNoAno ?? 0,
      restos_pagos_no_ano: row.restosPagosNoAno ?? 0,
      restos_pendentes_adm_anterior: row.restosPendentesAdmAnterior ?? 0,
      restos_pendentes_adm_atual: row.restosPendentesAdmAtual ?? 0,
      saldo_estimado: row.saldoEstimado ?? 0,
    })
    .execute();
}

export interface RestosMetricaRow {
  portalSlug: string;
  empresaId: string;
  ano: number;
  restosInscritos?: number;
  restosLiquidados?: number;
  restosPagos?: number;
  restosCancelados?: number;
  dividaMaisAntigaAno?: number;
}

export async function seedRestosMetrica(row: RestosMetricaRow): Promise<void> {
  const restosInscritos = row.restosInscritos ?? 0;
  const restosPagos = row.restosPagos ?? 0;
  await db
    .insertInto("fct_despesas_restos_metricas")
    .values({
      restos_metricas_id: nextId("rm"),
      portal_slug: row.portalSlug,
      empresa_id: row.empresaId,
      ano: row.ano,
      restos_inscritos: restosInscritos,
      restos_liquidados: row.restosLiquidados ?? 0,
      restos_pagos: restosPagos,
      restos_cancelados: row.restosCancelados ?? 0,
      saldo_restos: restosInscritos - restosPagos,
      divida_mais_antiga_ano: row.dividaMaisAntigaAno ?? row.ano,
    })
    .execute();
}

export interface OrcamentoFuncionalRow {
  portalSlug: string;
  empresaId: string;
  ano: number;
  funcaoNome: string;
  subfuncaoNome: string;
  dotacaoAtualizada?: number;
  empenhado?: number;
  liquidado?: number;
  pago?: number;
}

export async function seedOrcamentoFuncional(
  row: OrcamentoFuncionalRow,
): Promise<void> {
  await db
    .insertInto("fct_orcamento_funcional_metricas")
    .values({
      orcamento_funcional_id: nextId("of"),
      portal_slug: row.portalSlug,
      empresa_id: row.empresaId,
      ano: row.ano,
      funcao_nome: row.funcaoNome,
      subfuncao_nome: row.subfuncaoNome,
      dotacao_atualizada: row.dotacaoAtualizada ?? 0,
      empenhado: row.empenhado ?? 0,
      liquidado: row.liquidado ?? 0,
      pago: row.pago ?? 0,
    })
    .execute();
}

export interface HistoriaCapremRow {
  portalSlug: string;
  ano: number;
  totalAporteExigido?: number;
  totalAporteQuitado?: number;
  taxaAdimplenciaAporte?: number;
  totalEmpenhadoPatronal?: number;
  totalLiquidadoPatronal?: number;
  totalPagoPatronal?: number;
  romboPatronalNaoRepassado?: number;
  totalAmortizacaoDivida?: number;
  totalCaspPlanoSaude?: number;
  totalEmpenhado?: number;
  totalLiquidado?: number;
  totalPago?: number;
  servidoresEfetivos?: number;
  servidoresTemporarios?: number;
}

export async function seedHistoriaCaprem(
  row: HistoriaCapremRow,
): Promise<void> {
  await db
    .insertInto("fct_previdencia_historia_metricas")
    .values({
      previdencia_historia_id: nextId("hc"),
      portal_slug: row.portalSlug,
      ano: row.ano,
      total_aporte_exigido: row.totalAporteExigido ?? 0,
      total_aporte_quitado: row.totalAporteQuitado ?? 0,
      taxa_adimplencia_aporte: row.taxaAdimplenciaAporte ?? 0,
      total_empenhado_patronal: row.totalEmpenhadoPatronal ?? 0,
      total_liquidado_patronal: row.totalLiquidadoPatronal ?? 0,
      total_pago_patronal: row.totalPagoPatronal ?? 0,
      rombo_patronal_nao_repassado: row.romboPatronalNaoRepassado ?? 0,
      total_amortizacao_divida: row.totalAmortizacaoDivida ?? 0,
      total_casp_plano_saude: row.totalCaspPlanoSaude ?? 0,
      total_empenhado: row.totalEmpenhado ?? 0,
      total_liquidado: row.totalLiquidado ?? 0,
      total_pago: row.totalPago ?? 0,
      servidores_efetivos: row.servidoresEfetivos ?? 0,
      servidores_temporarios: row.servidoresTemporarios ?? 0,
    })
    .execute();
}

export type PrevidenciaHistoriaRow = HistoriaCapremRow;
export const seedPrevidenciaHistoria = seedHistoriaCaprem;

export interface CapremPatrimonioHistoricoRow {
  portalSlug: string;
  ano: number;
  mesReferencia: number;
  saldoCaixa?: number;
  saldoAplicacoes?: number;
  patrimonioTotal?: number;
  inconsistenciaDeclaracaoFlag?: boolean;
  variacaoAbs?: number | null;
  variacaoPct?: number | null;
}

export async function seedCapremPatrimonioHistorico(
  row: CapremPatrimonioHistoricoRow,
): Promise<void> {
  const saldoCaixa = row.saldoCaixa ?? 0;
  const saldoAplicacoes = row.saldoAplicacoes ?? 0;
  const patrimonioTotal = row.patrimonioTotal ?? saldoCaixa + saldoAplicacoes;
  await db
    .insertInto("fct_previdencia_patrimonio_historico_metricas")
    .values({
      previdencia_patrimonio_historico_id: nextId("cph"),
      portal_slug: row.portalSlug,
      ano: row.ano,
      mes_referencia: row.mesReferencia,
      saldo_caixa: saldoCaixa,
      saldo_aplicacoes: saldoAplicacoes,
      patrimonio_total: patrimonioTotal,
      inconsistencia_declaracao_flag: row.inconsistenciaDeclaracaoFlag ?? false,
      variacao_abs: row.variacaoAbs ?? null,
      variacao_pct: row.variacaoPct ?? null,
    })
    .execute();
}

export type PrevidenciaPatrimonioHistoricoRow = CapremPatrimonioHistoricoRow;
export const seedPrevidenciaPatrimonioHistorico = seedCapremPatrimonioHistorico;

export interface CapremTendenciaAtuarialRow {
  portalSlug: string;
  ano: number;
  aporteExigido?: number;
  aporteQuitado?: number;
  taxaAdimplencia?: number;
  amortizacaoDivida?: number;
}

export async function seedCapremTendenciaAtuarial(
  row: CapremTendenciaAtuarialRow,
): Promise<void> {
  await db
    .insertInto("fct_previdencia_tendencia_atuarial_metricas")
    .values({
      previdencia_tendencia_id: nextId("cta"),
      portal_slug: row.portalSlug,
      ano: row.ano,
      aporte_exigido: row.aporteExigido ?? 0,
      aporte_quitado: row.aporteQuitado ?? 0,
      taxa_adimplencia: row.taxaAdimplencia ?? 100,
      amortizacao_divida: row.amortizacaoDivida ?? 0,
    })
    .execute();
}

export type PrevidenciaTendenciaAtuarialRow = CapremTendenciaAtuarialRow;
export const seedPrevidenciaTendenciaAtuarial = seedCapremTendenciaAtuarial;

export interface PrevidenciaCadprevRow {
  portalSlug: string;
  ano: number;
  empenhoId?: string;
  descricao?: string;
  dataEmpenho?: string;
  empenhado?: number;
  pago?: number;
}

export async function seedPrevidenciaCadprev(
  row: PrevidenciaCadprevRow,
): Promise<void> {
  await db
    .insertInto("fct_previdencia_cadprev_metricas")
    .values({
      previdencia_cadprev_id: nextId("pcp"),
      portal_slug: row.portalSlug,
      ano: row.ano,
      empenho_id: row.empenhoId ?? "E-001",
      descricao: row.descricao ?? "Parcelamento CADPREV",
      data_empenho: row.dataEmpenho ?? "2025-01-01",
      empenhado: row.empenhado ?? 0,
      pago: row.pago ?? 0,
    })
    .execute();
}

export interface PrevidenciaEntidadesRow {
  portalSlug: string;
  ano: number;
  entidade: string;
  empenhado?: number;
  liquidado?: number;
  pago?: number;
  taxaExecucao?: number;
}

export async function seedPrevidenciaEntidades(
  row: PrevidenciaEntidadesRow,
): Promise<void> {
  await db
    .insertInto("fct_previdencia_entidades_metricas")
    .values({
      previdencia_entidade_id: nextId("pen"),
      portal_slug: row.portalSlug,
      ano: row.ano,
      entidade: row.entidade,
      empenhado: row.empenhado ?? 0,
      liquidado: row.liquidado ?? 0,
      pago: row.pago ?? 0,
      taxa_execucao: row.taxaExecucao ?? 0,
    })
    .execute();
}

export interface PrevidenciaNaturezaRow {
  portalSlug: string;
  ano: number;
  empenhoId?: string;
  elemento: string;
  naturezaDespesa: string;
  destino: string;
  descricao?: string;
  dataEmpenho?: string;
  empenhado?: number;
  liquidado?: number;
  pago?: number;
}

export async function seedPrevidenciaNatureza(
  row: PrevidenciaNaturezaRow,
): Promise<void> {
  await db
    .insertInto("fct_previdencia_natureza_metricas")
    .values({
      previdencia_natureza_id: nextId("pnt"),
      portal_slug: row.portalSlug,
      ano: row.ano,
      empenho_id: row.empenhoId ?? "E-001",
      elemento: row.elemento,
      natureza_despesa: row.naturezaDespesa,
      destino: row.destino,
      descricao: row.descricao ?? "Despesa previdenciária",
      data_empenho: row.dataEmpenho ?? "2025-01-01",
      empenhado: row.empenhado ?? 0,
      liquidado: row.liquidado ?? 0,
      pago: row.pago ?? 0,
    })
    .execute();
}

export interface OpacidadeMetricasRow {
  portalSlug: string;
  ano: number;
  totalEmpenhos?: number;
  empenhosResidual99?: number;
  empenhosDesvioSensivel99?: number;
  taxaEmpenhosOpacidadePct?: number;
  totalPago?: number;
  pagoResidual99?: number;
  pagoDesvioSensivel99?: number;
  taxaValorOpacidadePct?: number;
  taxaDesvioSensivelPct?: number;
  classificacaoRisco?: string;
}

export async function seedOpacidadeMetricas(
  row: OpacidadeMetricasRow,
): Promise<void> {
  await db
    .insertInto("fct_opacidade_contabil_metricas")
    .values({
      opacidade_metricas_id: nextId("om"),
      portal_slug: row.portalSlug,
      ano: row.ano,
      total_empenhos: row.totalEmpenhos ?? 0,
      empenhos_residual_99: row.empenhosResidual99 ?? 0,
      empenhos_desvio_sensivel_99: row.empenhosDesvioSensivel99 ?? 0,
      taxa_empenhos_opacidade_pct: row.taxaEmpenhosOpacidadePct ?? 0,
      total_pago: row.totalPago ?? 0,
      pago_residual_99: row.pagoResidual99 ?? 0,
      pago_desvio_sensivel_99: row.pagoDesvioSensivel99 ?? 0,
      taxa_valor_opacidade_pct: row.taxaValorOpacidadePct ?? 0,
      taxa_desvio_sensivel_pct: row.taxaDesvioSensivelPct ?? 0,
      classificacao_risco: row.classificacaoRisco ?? "normal",
    })
    .execute();
}

export interface OpacidadeCredorRow {
  portalSlug: string;
  ano: number;
  credorCodigo: string;
  credorNome: string;
  totalEmpenhos?: number;
  totalPago?: number;
  pagoDesvioSensivel?: number;
  categoriaPredominante?: string;
  amostraObjeto?: string;
  ranking?: number;
}

export async function seedOpacidadeCredor(
  row: OpacidadeCredorRow,
): Promise<void> {
  await db
    .insertInto("fct_opacidade_contabil_credores")
    .values({
      opacidade_credor_id: nextId("oc"),
      portal_slug: row.portalSlug,
      ano: row.ano,
      credor_codigo: row.credorCodigo,
      credor_nome: row.credorNome,
      total_empenhos: row.totalEmpenhos ?? 0,
      total_pago: row.totalPago ?? 0,
      pago_desvio_sensivel: row.pagoDesvioSensivel ?? 0,
      categoria_predominante:
        row.categoriaPredominante ?? "sem_classificacao_especifica",
      amostra_objeto: row.amostraObjeto ?? "Despesa em subitem residual",
      ranking: row.ranking ?? 1,
    })
    .execute();
}

export interface OpacidadeElementoRow {
  portalSlug: string;
  ano: number;
  elementoCodigo: string;
  elementoDescricao: string;
  categoriaMacro?: string;
  tipoResidual?: "evitavel" | "estrutural";
  totalEmpenhos?: number;
  totalPago?: number;
  percentualDoResidual99?: number;
  ranking?: number;
}

export async function seedOpacidadeElemento(
  row: OpacidadeElementoRow,
): Promise<void> {
  await db
    .insertInto("fct_opacidade_contabil_elementos")
    .values({
      opacidade_elemento_id: nextId("oe"),
      portal_slug: row.portalSlug,
      ano: row.ano,
      elemento_codigo: row.elementoCodigo,
      elemento_descricao: row.elementoDescricao,
      categoria_macro: row.categoriaMacro ?? "Serviços de Terceiros",
      tipo_residual: row.tipoResidual ?? "evitavel",
      total_empenhos: row.totalEmpenhos ?? 0,
      total_pago: row.totalPago ?? 0,
      percentual_do_residual_99: row.percentualDoResidual99 ?? 0,
      ranking: row.ranking ?? 1,
    })
    .execute();
}

export interface ContratosServicosVigentesRow {
  portalSlug: string;
  empresaId: string;
  ano: number;
  contratoNumero?: string;
  fornecedorNome: string;
  fornecedorCnpj?: string;
  objetoDescricao?: string;
  dataInicio?: string;
  vencimentoAtual?: string;
  valorAditado?: number;
  totalEmpenhado?: number;
  totalLiquidado?: number;
  totalPago?: number;
  statusExecucao?: "em_execucao" | "concluido" | "inexecutado";
}

export async function seedContratosServicosVigentes(
  row: ContratosServicosVigentesRow,
): Promise<void> {
  await db
    .insertInto("fct_contratos_servicos_vigentes")
    .values({
      contrato_servico_id: nextId("cs"),
      portal_slug: row.portalSlug,
      empresa_id: row.empresaId,
      ano: row.ano,
      contrato_numero: row.contratoNumero ?? "001/2025",
      fornecedor_nome: row.fornecedorNome,
      fornecedor_cnpj: row.fornecedorCnpj ?? "00.000.000/0001-00",
      objeto_descricao: row.objetoDescricao ?? "Serviços prestados",
      data_inicio: row.dataInicio ?? "2025-01-01",
      vencimento_atual: row.vencimentoAtual ?? "2025-12-31",
      valor_aditado: row.valorAditado ?? 0,
      total_empenhado: row.totalEmpenhado ?? 0,
      total_liquidado: row.totalLiquidado ?? 0,
      total_pago: row.totalPago ?? 0,
      status_execucao: row.statusExecucao ?? "em_execucao",
    })
    .execute();
}

export interface DimOrgaoRow {
  portalSlug: string;
  empresaId: string;
  orgaoNome: string;
}

export async function seedDimOrgao(row: DimOrgaoRow): Promise<void> {
  await db
    .insertInto("dim_orgao")
    .values({
      orgao_id: nextId("orgao"),
      portal_slug: row.portalSlug,
      empresa_id: row.empresaId,
      orgao_nome: row.orgaoNome,
    })
    .execute();
}

export interface DespesaRow {
  portalSlug: string;
  empresaId: string;
  ano: number;
  fonte: string;
  categoriaGastoSensivel?: string;
  fornecedorNome?: string;
  fornecedorCpfCnpj?: string;
  grupoNatureza?: string;
  funcao?: string;
  subfuncao?: string;
  subfuncaoNome?: string;
  descricao?: string;
  licitacaoNumero?: string;
  fonteRecursoDesc?: string;
  empenhado?: number;
  liquidado?: number;
  pago?: number;
}

// Espelha a derivação de licitacao_numero_base e licitacao_ano de fct_despesas (dbt).
function derivarLicitacaoDaDespesa(
  licitacaoNumero: string | undefined,
  ano: number,
): { numeroBase: string | null; anoLicitacao: number } {
  if (licitacaoNumero === undefined) {
    return { numeroBase: null, anoLicitacao: ano };
  }
  const [base = "", sufixo = ""] = licitacaoNumero.split("/");
  const numeroBase = base.trim() === "" ? null : base.trim();
  if (/^[0-9]{2}$/.test(sufixo)) {
    return { numeroBase, anoLicitacao: 2000 + Number(sufixo) };
  }
  if (/^[0-9]{4}$/.test(sufixo)) {
    return { numeroBase, anoLicitacao: Number(sufixo) };
  }
  return { numeroBase, anoLicitacao: ano };
}

export async function seedDespesa(row: DespesaRow): Promise<void> {
  const { numeroBase, anoLicitacao } = derivarLicitacaoDaDespesa(
    row.licitacaoNumero,
    row.ano,
  );
  await db
    .insertInto("fct_despesas")
    .values({
      despesa_id: nextId("desp"),
      empenho_id: nextId("emp"),
      portal_slug: row.portalSlug,
      empresa_id: row.empresaId,
      ano: row.ano,
      fonte: row.fonte,
      categoria_gasto_sensivel: row.categoriaGastoSensivel ?? null,
      fornecedor_nome: row.fornecedorNome ?? null,
      fornecedor_cpf_cnpj: row.fornecedorCpfCnpj ?? null,
      grupo_natureza: row.grupoNatureza ?? null,
      funcao: row.funcao ?? null,
      subfuncao: row.subfuncao ?? null,
      subfuncao_nome: row.subfuncaoNome ?? null,
      descricao: row.descricao ?? null,
      licitacao_numero: row.licitacaoNumero ?? null,
      licitacao_numero_base: numeroBase,
      licitacao_ano: anoLicitacao,
      fonte_recurso_desc: row.fonteRecursoDesc ?? null,
      empenhado: row.empenhado ?? 0,
      liquidado: row.liquidado ?? 0,
      pago: row.pago ?? 0,
    })
    .execute();
}

export interface PessoalFolhaRow {
  portalSlug: string;
  empresaId: string;
  ano: number;
  totalFolha?: number;
  despesaTotalPessoalLrf?: number;
  totalPago?: number;
  empenhado13?: number;
  empenhadoBruto13?: number;
  liquidado13?: number;
  pago13?: number;
  efetivosConfianca?: number;
  comissionadosExternos?: number;
  bin0_25k?: number;
  bin25k_5k?: number;
  bin5k_75k?: number;
  bin75k_10k?: number;
  bin10k_125k?: number;
  bin125k_15k?: number;
  bin15k_175k?: number;
  bin175k_20k?: number;
  binAcima20k?: number;
}

export interface PessoalRgfRow {
  portalSlug: string;
  ano: number;
  periodicidade?: "quadrimestral" | "semestral";
  periodo: number;
  despesaPessoal12Meses: number;
  receitaCorrenteLiquidaAjustada: number;
  percentualDespesaPessoal: number;
  qualidadeDado?: "consistente" | "dado_a_conferir";
}

export async function seedPessoalRgf(row: PessoalRgfRow): Promise<void> {
  await db
    .insertInto("fct_pessoal_rgf_metricas")
    .values({
      pessoal_rgf_metricas_id: nextId("prgf"),
      portal_slug: row.portalSlug,
      ano: row.ano,
      periodicidade: row.periodicidade ?? "quadrimestral",
      periodo: row.periodo,
      despesa_pessoal_12_meses: row.despesaPessoal12Meses,
      receita_corrente_liquida_ajustada: row.receitaCorrenteLiquidaAjustada,
      percentual_despesa_pessoal: row.percentualDespesaPessoal,
      qualidade_dado: row.qualidadeDado ?? "consistente",
    })
    .execute();
}

export interface DividaRgfRow {
  portalSlug: string;
  ano: number;
  periodicidade?: "quadrimestral" | "semestral";
  periodo: number;
  origemAnexo?: "divida_consolidada" | "simplificado";
  dividaConsolidada?: number | null;
  deducoesDividaConsolidada?: number | null;
  dividaConsolidadaLiquida: number;
  receitaCorrenteLiquidaAjustada?: number | null;
  limitePercentualReceita?: number | null;
  alertaPercentualDoLimite?: number | null;
  limiteDividaReais?: number | null;
  percentualDoLimite?: number | null;
  motivoDadoAConferir?: string | null;
  statusDivida: string;
}

/** Ano recente da cidade (`fct_qualidade_por_cidade`): período marcado de ano menor que `anoRecenteInicial` fica oculto. */
export async function seedAnoRecente(
  portalSlug: string,
  anoRecenteInicial: number,
): Promise<void> {
  await db
    .insertInto("fct_qualidade_por_cidade")
    .values({
      portal_slug: portalSlug,
      periodos_pessoal_total: 0,
      periodos_pessoal_a_conferir: 0,
      series_pessoal_curtas: 0,
      periodos_divida_total: 0,
      periodos_divida_a_conferir: 0,
      fontes_total: 0,
      fontes_ausentes_total: 0,
      fontes_ausentes: [],
      ano_referencia_rgf: anoRecenteInicial + 1,
      ano_recente_inicial: anoRecenteInicial,
      rgf_carregado_e_vencido: false,
      tce_estadual_sem_registros: false,
    })
    .execute();
}

export async function seedDividaRgf(row: DividaRgfRow): Promise<void> {
  await db
    .insertInto("fct_divida_rgf_metricas")
    .values({
      divida_rgf_metricas_id: nextId("drgf"),
      portal_slug: row.portalSlug,
      ano: row.ano,
      periodicidade: row.periodicidade ?? "quadrimestral",
      periodo: row.periodo,
      origem_anexo: row.origemAnexo ?? "divida_consolidada",
      divida_consolidada: row.dividaConsolidada ?? null,
      deducoes_divida_consolidada: row.deducoesDividaConsolidada ?? null,
      divida_consolidada_liquida: row.dividaConsolidadaLiquida,
      receita_corrente_liquida_ajustada:
        row.receitaCorrenteLiquidaAjustada ?? null,
      limite_percentual_receita: row.limitePercentualReceita ?? null,
      alerta_percentual_do_limite: row.alertaPercentualDoLimite ?? null,
      limite_divida_reais: row.limiteDividaReais ?? null,
      percentual_do_limite: row.percentualDoLimite ?? null,
      motivo_dado_a_conferir: row.motivoDadoAConferir ?? null,
      status_divida: row.statusDivida,
    })
    .execute();
}

export async function seedPessoalFolha(row: PessoalFolhaRow): Promise<void> {
  await db
    .insertInto("fct_pessoal_folha_metricas")
    .values({
      pessoal_folha_metricas_id: nextId("pfm"),
      portal_slug: row.portalSlug,
      empresa_id: row.empresaId,
      ano: row.ano,
      total_folha: row.totalFolha ?? 0,
      despesa_total_pessoal_lrf:
        row.despesaTotalPessoalLrf ?? row.totalFolha ?? 0,
      total_pago: row.totalPago ?? 0,
      empenhado_13: row.empenhado13 ?? 0,
      empenhado_bruto_13: row.empenhadoBruto13 ?? 0,
      liquidado_13: row.liquidado13 ?? 0,
      pago_13: row.pago13 ?? 0,
      efetivos_confianca: row.efetivosConfianca ?? 0,
      comissionados_externos: row.comissionadosExternos ?? 0,
      bin_0_25k: row.bin0_25k ?? 0,
      bin_25k_5k: row.bin25k_5k ?? 0,
      bin_5k_75k: row.bin5k_75k ?? 0,
      bin_75k_10k: row.bin75k_10k ?? 0,
      bin_10k_125k: row.bin10k_125k ?? 0,
      bin_125k_15k: row.bin125k_15k ?? 0,
      bin_15k_175k: row.bin15k_175k ?? 0,
      bin_175k_20k: row.bin175k_20k ?? 0,
      bin_acima_20k: row.binAcima20k ?? 0,
    })
    .execute();
}

export interface PessoalDecimoTerceiroMensalRow {
  portalSlug: string;
  empresaId?: string;
  ano: number;
  grupoBeneficiario: "ativos" | "inativos_pensionistas";
  mesEmpenho: number | null;
  /** Último mês com despesa registrada; padrão: o próprio mês do empenho. */
  mesUltimoRegistro?: number | null;
  pago13: number;
}

export async function seedPessoalDecimoTerceiroMensal(
  row: PessoalDecimoTerceiroMensalRow,
): Promise<void> {
  await db
    .insertInto("fct_pessoal_decimo_terceiro_mensal")
    .values({
      pessoal_decimo_terceiro_mensal_id: nextId("pdtm"),
      portal_slug: row.portalSlug,
      empresa_id: row.empresaId ?? "1",
      ano: row.ano,
      grupo_beneficiario: row.grupoBeneficiario,
      mes_empenho: row.mesEmpenho,
      mes_ultimo_registro: row.mesUltimoRegistro ?? row.mesEmpenho,
      pago_13: row.pago13,
    })
    .execute();
}

export interface PessoalDepartamentoRow {
  portalSlug: string;
  empresaId: string;
  ano: number;
  descricao: string;
  totalPago?: number;
}

export async function seedPessoalDepartamento(
  row: PessoalDepartamentoRow,
): Promise<void> {
  await db
    .insertInto("fct_pessoal_departamento_metricas")
    .values({
      departamento_metricas_id: nextId("pdm"),
      portal_slug: row.portalSlug,
      empresa_id: row.empresaId,
      ano: row.ano,
      descricao: row.descricao,
      total_pago: row.totalPago ?? 0,
    })
    .execute();
}

export interface FontesReceitaRow {
  portalSlug: string;
  empresaId: string;
  ano: number;
  receitaPropriaPrevisto?: number;
  receitaPropriaArrecadado?: number;
  transferenciasUniaoPrevisto?: number;
  transferenciasUniaoArrecadado?: number;
  transferenciasEstadoPrevisto?: number;
  transferenciasEstadoArrecadado?: number;
  receitaExtraOrcamentariaArrecadado?: number;
  totalPrevisto?: number;
  totalArrecadado?: number;
  receitaCorrenteLiquida?: number;
  pctPropria?: number;
  alertaDependencia?: boolean;
  fpmArrecadado?: number;
  icmsArrecadado?: number;
  issIptuArrecadado?: number;
  emendasPixArrecadado?: number;
  emendasIndividuaisArrecadado?: number;
  emendasTotalArrecadado?: number;
  emendasTotalEmpenhado?: number;
}

export async function seedFontesReceita(row: FontesReceitaRow): Promise<void> {
  await db
    .insertInto("fct_fontes_receita_metricas")
    .values({
      fontes_receita_id: nextId("fr"),
      portal_slug: row.portalSlug,
      empresa_id: row.empresaId,
      ano: row.ano,
      receita_propria_previsto: row.receitaPropriaPrevisto ?? 0,
      receita_propria_arrecadado: row.receitaPropriaArrecadado ?? 0,
      transferencias_uniao_previsto: row.transferenciasUniaoPrevisto ?? 0,
      transferencias_uniao_arrecadado: row.transferenciasUniaoArrecadado ?? 0,
      transferencias_estado_previsto: row.transferenciasEstadoPrevisto ?? 0,
      transferencias_estado_arrecadado: row.transferenciasEstadoArrecadado ?? 0,
      receita_extra_orcamentaria_arrecadado:
        row.receitaExtraOrcamentariaArrecadado ?? 0,
      total_previsto: row.totalPrevisto ?? 0,
      total_arrecadado: row.totalArrecadado ?? 0,
      receita_corrente_liquida:
        row.receitaCorrenteLiquida ?? row.totalArrecadado ?? 0,
      pct_propria: row.pctPropria ?? 0,
      alerta_dependencia: row.alertaDependencia ?? false,
      fpm_arrecadado: row.fpmArrecadado ?? 0,
      icms_arrecadado: row.icmsArrecadado ?? 0,
      iss_iptu_arrecadado: row.issIptuArrecadado ?? 0,
      emendas_pix_arrecadado: row.emendasPixArrecadado ?? 0,
      emendas_individuais_arrecadado: row.emendasIndividuaisArrecadado ?? 0,
      emendas_total_arrecadado: row.emendasTotalArrecadado ?? 0,
      emendas_total_empenhado: row.emendasTotalEmpenhado ?? 0,
    })
    .execute();
}

export interface SaldoCaixaSiconfiRow {
  portalSlug: string;
  codIbge?: number;
  ano: number;
  mesReferencia: number;
  poderOrgao: string;
  grupoDestinacao: string;
  empresaId?: string | null;
  orgaoId?: string | null;
  orgaoNome?: string | null;
  entidadeNome?: string | null;
  cnpj?: string | null;
  dataReferencia?: string | null;
  saldoCaixaBancos?: number;
  saldoRecursosLivres?: number;
  saldoRecursosVinculados?: number;
  ultimaCompetenciaFlag?: boolean;
}

export async function seedSaldoCaixaSiconfi(
  row: SaldoCaixaSiconfiRow,
): Promise<void> {
  await db
    .insertInto("fct_saldo_caixa_siconfi")
    .values({
      saldo_caixa_id: nextId("sc"),
      portal_slug: row.portalSlug,
      cod_ibge: row.codIbge ?? 3304102,
      ano: row.ano,
      mes_referencia: row.mesReferencia,
      poder_orgao: row.poderOrgao,
      grupo_destinacao: row.grupoDestinacao,
      empresa_id: row.empresaId ?? null,
      orgao_id: row.orgaoId ?? null,
      orgao_nome: row.orgaoNome ?? null,
      entidade_nome: row.entidadeNome ?? null,
      cnpj: row.cnpj ?? null,
      data_referencia: row.dataReferencia ?? null,
      saldo_caixa_bancos: row.saldoCaixaBancos ?? 0,
      saldo_recursos_livres: row.saldoRecursosLivres ?? 0,
      saldo_recursos_vinculados: row.saldoRecursosVinculados ?? 0,
      ultima_competencia_flag: row.ultimaCompetenciaFlag ?? false,
    })
    .execute();
}

export interface PessoalRegimeRow {
  portalSlug: string;
  empresaId: string;
  ano: number;
  categoriaRegime: string;
  mesReferencia?: number;
  totalProfissionais?: number;
  totalProventos?: number;
  proventoMedio?: number;
  percentualProfissionais?: number;
  percentualFolha?: number;
}

export async function seedPessoalRegime(row: PessoalRegimeRow): Promise<void> {
  await db
    .insertInto("fct_pessoal_regime_metricas")
    .values({
      pessoal_regime_metricas_id: nextId("prm"),
      portal_slug: row.portalSlug,
      empresa_id: row.empresaId,
      ano: row.ano,
      categoria_regime: row.categoriaRegime,
      mes_referencia: row.mesReferencia ?? 1,
      total_profissionais: row.totalProfissionais ?? 0,
      total_proventos: row.totalProventos ?? 0,
      provento_medio: row.proventoMedio ?? 0,
      percentual_profissionais: row.percentualProfissionais ?? 0,
      percentual_folha: row.percentualFolha ?? 0,
    })
    .execute();
}

export interface PessoalRow {
  portalSlug: string;
  ano: number;
  mes?: number;
  empresaId?: string;
  matricula: string;
  cargo?: string;
  proventos?: number;
  categoriaRegime: string;
  regimePrevidenciario?: string;
  formaProvimento?: string;
  vinculo?: string | null;
  categoriaFuncional?: string | null;
}

export async function seedPessoal(row: PessoalRow): Promise<void> {
  await db
    .insertInto("fct_pessoal")
    .values({
      portal_slug: row.portalSlug,
      empresa_id: row.empresaId ?? "1",
      ano: row.ano,
      mes: row.mes ?? 1,
      matricula: row.matricula,
      cargo: row.cargo ?? "Assessor",
      proventos: row.proventos ?? 3000,
      categoria_regime: row.categoriaRegime,
      regime_previdenciario: row.regimePrevidenciario ?? "rgps",
      forma_provimento: row.formaProvimento ?? "LIVRE PROVIMENTO",
      vinculo: row.vinculo ?? null,
      categoria_funcional: row.categoriaFuncional ?? null,
    })
    .execute();
}

export interface AnomaliaFiscalRow {
  anomaliaId?: string;
  portalSlug: string;
  ano: number;
  tipoAnomalia: string;
  dimensaoReferencia: string;
  grauSeveridade: string;
  desvioPercentual?: number;
  valorObservado?: number;
  valorEsperado?: number;
  mesInicial?: number;
  mesFinal?: number;
  licitacaoNumero?: string | null;
  numeroControlePncp?: string | null;
  metodoDeteccao?: string | null;
}

export async function seedAnomaliaFiscal(
  row: AnomaliaFiscalRow,
): Promise<void> {
  await db
    .insertInto("fct_anomalias_fiscais_metricas")
    .values({
      anomalia_id: row.anomaliaId ?? nextId("anomalia"),
      portal_slug: row.portalSlug,
      ano: row.ano,
      tipo_anomalia: row.tipoAnomalia,
      dimensao_referencia: row.dimensaoReferencia,
      grau_severidade: row.grauSeveridade,
      desvio_percentual: row.desvioPercentual ?? 0,
      valor_observado: row.valorObservado ?? 0,
      valor_esperado: row.valorEsperado ?? 0,
      mes_inicial: row.mesInicial ?? 1,
      mes_final: row.mesFinal ?? 12,
      licitacao_numero: row.licitacaoNumero ?? null,
      ...(row.numeroControlePncp !== undefined && {
        numero_controle_pncp: row.numeroControlePncp,
      }),
      metodo_deteccao: row.metodoDeteccao ?? "iqr_fluxo_homologo",
    })
    .execute();
}

export interface LicitacaoRow {
  licitacaoId?: string;
  portalSlug: string;
  ano: number;
  empresaId?: string;
  licitacaoNumero?: string;
  modalidade?: string;
  objeto: string;
  discriminacao?: string | null;
  valor?: number | null;
  valorEstimado?: number | null;
  valorHomologado?: number | null;
  situacao?: string;
  situacaoCodigo?: string;
  dataAbertura?: string | null;
  carona?: string | null;
  fonteObjeto?: string | null;
  linkSistemaOrigem?: string | null;
  valorEmpenhadoLiquido?: number | null;
  valorLiquidado?: number | null;
  valorPago?: number | null;
}

export interface LicitacaoItemRow {
  itemId?: string;
  /** Itens da mesma licitação compartilham o número de controle; o padrão é derivado do portal, do ano e do número. */
  numeroControlePncp?: string;
  modalidade?: string;
  portalSlug: string;
  ano: number;
  licitacaoNumero: string;
  numeroItem: number;
  descricao?: string | null;
  quantidade?: number | null;
  unidadeMedida?: string | null;
  valorUnitarioEstimado?: number | null;
  valorTotalEstimado?: number | null;
  valorUnitarioHomologado?: number | null;
  valorTotalHomologado?: number | null;
  percentualDesconto?: number | null;
  fornecedorNome?: string | null;
  fornecedorCpfCnpj?: string | null;
  situacaoItem?: string | null;
}

const SITUACOES_EM_ANDAMENTO = [
  "em andamento",
  "em_andamento",
  "aberta",
  "em aberto",
  "publicada",
  "publicado",
  "divulgada no pncp",
];

// Espelha a regra de situacao_codigo de int_licitacoes_consolidadas (dbt).
function derivarSituacaoCodigo(
  situacao: string,
  valorHomologado?: number | null,
): string {
  const normalizada = situacao
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  if (["homologada", "homologado"].includes(normalizada)) return "homologada";
  if (SITUACOES_EM_ANDAMENTO.includes(normalizada)) {
    return (valorHomologado ?? 0) > 0 ? "homologada" : "em_andamento";
  }
  if (["encerrada", "encerrado"].includes(normalizada)) return "encerrada";
  if (["deserta", "deserto"].includes(normalizada)) return "deserta";
  if (["fracassada", "fracassado"].includes(normalizada)) return "fracassada";
  if (/revogad|anulad|cancelad/.test(normalizada)) return "cancelada";
  if (["classificada", "classificado"].includes(normalizada))
    return "classificada";
  return "nao_informada";
}

export async function seedLicitacao(row: LicitacaoRow): Promise<void> {
  await db
    .insertInto("fct_licitacoes")
    .values({
      licitacao_id: row.licitacaoId ?? nextId("lic"),
      portal_slug: row.portalSlug,
      ano: row.ano,
      empresa_id: row.empresaId ?? "1",
      licitacao_numero: row.licitacaoNumero ?? "001/2024",
      modalidade: row.modalidade ?? "pregao_eletronico",
      objeto: row.objeto,
      discriminacao: row.discriminacao ?? null,
      valor: row.valor !== undefined ? row.valor : 100000,
      valor_estimado:
        row.valorEstimado !== undefined
          ? row.valorEstimado
          : row.valor !== undefined
            ? row.valor
            : 100000,
      valor_homologado: row.valorHomologado ?? null,
      situacao: row.situacao ?? "em_andamento",
      situacao_codigo:
        row.situacaoCodigo ??
        derivarSituacaoCodigo(
          row.situacao ?? "em_andamento",
          row.valorHomologado,
        ),
      data_abertura: row.dataAbertura ? row.dataAbertura : null,
      carona: row.carona ?? null,
      fonte_objeto: row.fonteObjeto ?? "municipal",
      link_sistema_origem: row.linkSistemaOrigem ?? null,
      valor_empenhado_liquido: row.valorEmpenhadoLiquido ?? null,
      valor_liquidado: row.valorLiquidado ?? null,
      valor_pago: row.valorPago ?? null,
    })
    .execute();
}

export async function seedLicitacaoItem(row: LicitacaoItemRow): Promise<void> {
  await db
    .insertInto("fct_licitacoes_itens")
    .values({
      item_id: row.itemId ?? nextId("item"),
      portal_slug: row.portalSlug,
      numero_controle_pncp:
        row.numeroControlePncp ??
        `${row.portalSlug}-${row.ano}-${row.licitacaoNumero}`,
      modalidade: row.modalidade ?? "pregao_eletronico",
      ano: row.ano,
      licitacao_numero: row.licitacaoNumero,
      numero_item: row.numeroItem,
      descricao: row.descricao ?? null,
      quantidade: row.quantidade !== undefined ? row.quantidade : 1,
      unidade_medida: row.unidadeMedida ?? "un",
      valor_unitario_estimado: row.valorUnitarioEstimado ?? null,
      valor_total_estimado: row.valorTotalEstimado ?? null,
      valor_unitario_homologado: row.valorUnitarioHomologado ?? null,
      valor_total_homologado: row.valorTotalHomologado ?? null,
      percentual_desconto: row.percentualDesconto ?? null,
      fornecedor_nome: row.fornecedorNome ?? null,
      fornecedor_cpf_cnpj: row.fornecedorCpfCnpj ?? null,
      situacao_item: row.situacaoItem ?? "homologado",
    })
    .execute();
}

export interface ContratoRow {
  contratoId?: string;
  portalSlug: string;
  ano: number;
  empresaId?: string;
  contratoNumero?: string;
  fornecedorNome?: string;
  fornecedorCpfCnpj?: string;
  objeto?: string;
  objetoCompleto?: string;
  valorContrato?: number;
  valorAditado?: number;
  licitacaoNumero?: string;
  modalidade?: string;
  mes?: string;
  tipoObra?: string;
  numeroObra?: string;
  fundlegal?: string;
  empenhado?: number;
  dataInicio?: string | null;
  vencimentoAtual?: string | null;
  saldoAEmpenhar?: number;
}

export async function seedContrato(row: ContratoRow): Promise<void> {
  await db
    .insertInto("fct_contratos")
    .values({
      contrato_id: row.contratoId ?? nextId("ctr"),
      portal_slug: row.portalSlug,
      ano: row.ano,
      empresa_id: row.empresaId ?? "1",
      contrato_numero: row.contratoNumero ?? "001/2024",
      fornecedor_nome: row.fornecedorNome ?? "FORNECEDOR PADRAO",
      fornecedor_cpf_cnpj: row.fornecedorCpfCnpj ?? null,
      objeto: row.objeto ?? "Objeto do contrato",
      objeto_completo: row.objetoCompleto ?? null,
      valor_contrato:
        row.valorContrato !== undefined ? row.valorContrato : 50000,
      valor_aditado: row.valorAditado ?? null,
      licitacao_numero: row.licitacaoNumero ?? null,
      modalidade: row.modalidade ?? "dispensa",
      mes: row.mes ?? null,
      tipo_obra: row.tipoObra ?? null,
      numero_obra: row.numeroObra ?? null,
      fundlegal: row.fundlegal ?? null,
      empenhado: row.empenhado ?? null,
      data_inicio: row.dataInicio ? row.dataInicio : null,
      vencimento_atual: row.vencimentoAtual ? row.vencimentoAtual : null,
      saldo_a_empenhar: row.saldoAEmpenhar ?? null,
    })
    .execute();
}

export interface ContratoRecursoSeedRow {
  contratoRecursoId?: string;
  contratoId: string;
  portalSlug: string;
  ano: number;
  empresaId: string;
  orgaoId?: string | null;
  orgaoNome?: string | null;
  contratoNumero?: string | null;
  licitacaoNumero?: string | null;
  fornecedorNome?: string | null;
  fornecedorCpfCnpj?: string | null;
  valorContrato?: number;
  valorAditado?: number;
  totalEmpenhado?: number;
  totalLiquidado?: number;
  totalPago?: number;
  saldoAPagar?: number;
  fontePrincipal?: string | null;
  fontesRecursos?: string | null;
  principalFuncao?: string | null;
  principalPrograma?: string | null;
  principalAcao?: string | null;
}

export async function seedContratoRecurso(
  row: ContratoRecursoSeedRow,
): Promise<void> {
  await db
    .insertInto("fct_contratos_recursos")
    .values({
      contrato_recurso_id: row.contratoRecursoId ?? nextId("cr"),
      contrato_id: row.contratoId,
      portal_slug: row.portalSlug,
      ano: row.ano,
      empresa_id: row.empresaId,
      orgao_id: row.orgaoId ?? null,
      orgao_nome: row.orgaoNome ?? "Órgão não identificado",
      contrato_numero: row.contratoNumero ?? null,
      licitacao_numero: row.licitacaoNumero ?? null,
      fornecedor_nome: row.fornecedorNome ?? null,
      fornecedor_cpf_cnpj: row.fornecedorCpfCnpj ?? null,
      valor_contrato: row.valorContrato ?? 0,
      valor_aditado: row.valorAditado ?? 0,
      total_empenhado: row.totalEmpenhado ?? 0,
      total_liquidado: row.totalLiquidado ?? 0,
      total_pago: row.totalPago ?? 0,
      saldo_a_pagar: row.saldoAPagar ?? 0,
      fonte_principal: row.fontePrincipal ?? "Recursos Próprios / Ordinários",
      fontes_recursos: row.fontesRecursos ?? "Recursos Próprios / Ordinários",
      principal_funcao: row.principalFuncao ?? "Administração Geral",
      principal_programa: row.principalPrograma ?? null,
      principal_acao: row.principalAcao ?? null,
    })
    .execute();
}

export interface ObraRow {
  portalSlug: string;
  idProjeto: string;
  nomeObra?: string | null;
  situacao?: string | null;
  orgaoResponsavel?: string | null;
  valorInvestimentoPrevisto?: number | null;
  percentualExecucaoFisica?: number | null;
  dataUltimaMedicao?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  motivoParalisacao?: string | null;
  dataInicioPrevista?: string | null;
  dataFimPrevista?: string | null;
  funcaoSocial?: string | null;
  descricaoIntervencao?: string | null;
  naturezaIntervencao?: string | null;
  especieIntervencao?: string | null;
  executorNome?: string | null;
  executorCnpj?: string | null;
  repassadorNome?: string | null;
  repassadorCnpj?: string | null;
  valorTotalEmpenhadoFederal?: number | null;
  quantidadeEmpenhosFederais?: number | null;
}

export async function seedObra(row: ObraRow): Promise<void> {
  await db
    .insertInto("fct_obras")
    .values({
      portal_slug: row.portalSlug,
      id_projeto: row.idProjeto,
      nome_obra: row.nomeObra ?? "Obra Teste",
      situacao: row.situacao ?? "em_execucao",
      orgao_responsavel: row.orgaoResponsavel ?? null,
      valor_investimento_previsto: row.valorInvestimentoPrevisto ?? 0,
      percentual_execucao_fisica: row.percentualExecucaoFisica ?? null,
      data_ultima_medicao: row.dataUltimaMedicao ?? null,
      latitude: row.latitude ?? null,
      longitude: row.longitude ?? null,
      motivo_paralisacao: row.motivoParalisacao ?? null,
      data_inicio_prevista: row.dataInicioPrevista ?? null,
      data_fim_prevista: row.dataFimPrevista ?? null,
      funcao_social: row.funcaoSocial ?? null,
      descricao_intervencao: row.descricaoIntervencao ?? null,
      natureza_intervencao: row.naturezaIntervencao ?? null,
      especie_intervencao: row.especieIntervencao ?? null,
      executor_nome: row.executorNome ?? null,
      executor_cnpj: row.executorCnpj ?? null,
      repassador_nome: row.repassadorNome ?? null,
      repassador_cnpj: row.repassadorCnpj ?? null,
      valor_total_empenhado_federal: row.valorTotalEmpenhadoFederal ?? 0,
      quantidade_empenhos_federais: row.quantidadeEmpenhosFederais ?? 0,
    })
    .execute();
}

export interface FarmaciaEstoqueRow {
  portalSlug: string;
  idRegistro: string;
  statusConformidade?: string;
  dataColeta?: string | null;
  dataPosicaoMaisRecente?: string | null;
  diasDesdePosicaoMaisRecente?: number | null;
  codigoCnes?: string | null;
  nomeUnidade?: string | null;
  enderecoUnidade?: string | null;
  telefoneUnidade?: string | null;
  latitudeUnidade?: number | null;
  longitudeUnidade?: number | null;
  nomeMedicamento?: string | null;
  quantidadeEstoque?: number | null;
  dataValidade?: string | null;
  dataPosicaoEstoque?: string | null;
}

export async function seedFarmacia(row: FarmaciaEstoqueRow): Promise<void> {
  await db
    .insertInto("fct_farmacia_estoque")
    .values({
      id_registro: row.idRegistro,
      portal_slug: row.portalSlug,
      status_conformidade: row.statusConformidade ?? "conforme",
      data_coleta: row.dataColeta ?? null,
      data_posicao_mais_recente: row.dataPosicaoMaisRecente ?? null,
      dias_desde_posicao_mais_recente: row.diasDesdePosicaoMaisRecente ?? null,
      codigo_cnes: row.codigoCnes ?? null,
      nome_unidade: row.nomeUnidade ?? null,
      endereco_unidade: row.enderecoUnidade ?? null,
      telefone_unidade: row.telefoneUnidade ?? null,
      latitude_unidade: row.latitudeUnidade ?? null,
      longitude_unidade: row.longitudeUnidade ?? null,
      nome_medicamento: row.nomeMedicamento ?? null,
      quantidade_estoque: row.quantidadeEstoque ?? null,
      data_validade: row.dataValidade ?? null,
      data_posicao_estoque: row.dataPosicaoEstoque ?? null,
    })
    .execute();
}

export interface FarmaciaEstoqueHistoricoRow {
  portalSlug: string;
  idRegistro: string;
  codigoCnes?: string | null;
  nomeMedicamento: string;
  numeroLote?: string | null;
  dataPosicaoEstoque: string;
  quantidadeEstoque?: number;
  dataValidade?: string | null;
}

export async function seedFarmaciaHistorico(
  row: FarmaciaEstoqueHistoricoRow,
): Promise<void> {
  await db
    .insertInto("fct_farmacia_estoque_historico")
    .values({
      id_registro: row.idRegistro,
      portal_slug: row.portalSlug,
      codigo_cnes: row.codigoCnes ?? null,
      nome_medicamento: row.nomeMedicamento,
      numero_lote: row.numeroLote ?? null,
      data_posicao_estoque: row.dataPosicaoEstoque,
      quantidade_estoque: row.quantidadeEstoque ?? 1,
      data_validade: row.dataValidade ?? null,
    })
    .execute();
}

export interface FarmaciaSentinelaRow {
  portalSlug: string;
  codigoCnes: string;
  codigoPrincipioAtivo: string;
  nomePrincipioAtivo?: string;
  termoBusca?: string;
  grupoTerapeutico?: string;
  ordemExibicao?: number;
  destaqueCardInicial?: boolean;
  statusDisponibilidade?: string;
  quantidadeApresentacoesComEstoque?: number;
  quantidadeApresentacoesCombinacaoComEstoque?: number;
  /** Padrão: lote sem validade informada, que conta como utilizável. */
  possuiLoteSemValidade?: boolean;
  dataValidadeMaisTardia?: string | null;
  possuiRelacionadoLoteSemValidade?: boolean;
  dataValidadeRelacionadoMaisTardia?: string | null;
}

export async function seedFarmaciaSentinela(
  row: FarmaciaSentinelaRow,
): Promise<void> {
  const status = row.statusDisponibilidade ?? "com_registro_estoque";
  await db
    .insertInto("fct_farmacia_sentinela_disponibilidade")
    .values({
      portal_slug: row.portalSlug,
      codigo_cnes: row.codigoCnes,
      codigo_principio_ativo: row.codigoPrincipioAtivo,
      nome_principio_ativo: row.nomePrincipioAtivo ?? row.codigoPrincipioAtivo,
      termo_busca: row.termoBusca ?? row.codigoPrincipioAtivo,
      grupo_terapeutico: row.grupoTerapeutico ?? "cardiovascular",
      ordem_exibicao: row.ordemExibicao ?? 1,
      destaque_card_inicial: row.destaqueCardInicial ?? false,
      status_disponibilidade: status,
      quantidade_apresentacoes_com_estoque:
        row.quantidadeApresentacoesComEstoque ??
        (status === "com_registro_estoque" ? 1 : 0),
      quantidade_apresentacoes_combinacao_com_estoque:
        row.quantidadeApresentacoesCombinacaoComEstoque ?? 0,
      possui_lote_sem_validade: row.possuiLoteSemValidade ?? true,
      data_validade_mais_tardia: row.dataValidadeMaisTardia ?? null,
      possui_relacionado_lote_sem_validade:
        row.possuiRelacionadoLoteSemValidade ?? false,
      data_validade_relacionado_mais_tardia:
        row.dataValidadeRelacionadoMaisTardia ?? null,
    })
    .execute();
}

export interface FarmaciaMunicipiosPorSistemaRow {
  codigoUf: string;
  siglaSistemaOrigem: string;
  totalMunicipiosNoSistema: number;
  totalMunicipiosUf: number;
  dataColeta?: string;
}

export async function seedFarmaciaMunicipiosPorSistema(
  row: FarmaciaMunicipiosPorSistemaRow,
): Promise<void> {
  await db
    .insertInto("fct_farmacia_municipios_por_sistema")
    .values({
      codigo_uf: row.codigoUf,
      sigla_sistema_origem: row.siglaSistemaOrigem,
      total_municipios_no_sistema: row.totalMunicipiosNoSistema,
      total_municipios_uf: row.totalMunicipiosUf,
      data_coleta: row.dataColeta ?? "2026-11-01",
    })
    .execute();
}

export async function cleanupFarmaciaMunicipiosPorSistema(
  codigoUf: string,
): Promise<void> {
  await db
    .deleteFrom("fct_farmacia_municipios_por_sistema")
    .where("codigo_uf", "=", codigoUf)
    .execute();
}

export interface ObraEmpenhoRow {
  portalSlug: string;
  idProjeto: string;
  nrEmpenho: string;
  ugEmitente?: string | null;
  anoEmpenho?: number | null;
  valorEmpenho?: number | null;
  dataEmissao?: string | null;
  sistemaOrigemEmpenho?: string | null;
  naturezaDespesa?: string | null;
  fonte?: string | null;
  programaTrabalho?: string | null;
  planoInterno?: string | null;
  acaoOrcamentaria?: string | null;
  descricaoEmpenho?: string | null;
}

export async function seedObraEmpenho(row: ObraEmpenhoRow): Promise<void> {
  await db
    .insertInto("fct_obras_empenhos")
    .values({
      portal_slug: row.portalSlug,
      id_projeto: row.idProjeto,
      nr_empenho: row.nrEmpenho,
      ug_emitente: row.ugEmitente ?? null,
      ano_empenho: row.anoEmpenho ?? null,
      valor_empenho: row.valorEmpenho ?? 0,
      data_emissao: row.dataEmissao ?? null,
      sistema_origem_empenho: row.sistemaOrigemEmpenho ?? null,
      natureza_despesa: row.naturezaDespesa ?? null,
      fonte: row.fonte ?? null,
      programa_trabalho: row.programaTrabalho ?? null,
      plano_interno: row.planoInterno ?? null,
      acao_orcamentaria: row.acaoOrcamentaria ?? null,
      descricao_empenho: row.descricaoEmpenho ?? null,
    })
    .execute();
}

export interface EducacaoMetricaRow {
  portalSlug: string;
  codIbge?: number;
  ano: number;
  rede?: string;
  etapaEnsino: "anos_iniciais" | "anos_finais" | "anosIniciais" | "anosFinais";
  notaIdeb?: number | null;
  metaIdeb?: number | null;
  atingiuMetaFlag?: boolean | null;
  saebMatematica?: number | null;
  saebLinguaPortuguesa?: number | null;
  indicadorFluxoAprovacao?: number | null;
  crescimentoPontosIdeb?: number | null;
  variacaoSaebMatematica?: number | null;
  variacaoSaebPortugues?: number | null;
}

export async function seedEducacaoMetricas(
  row: EducacaoMetricaRow | EducacaoMetricaRow[],
): Promise<void> {
  const rows = Array.isArray(row) ? row : [row];
  if (rows.length === 0) return;

  await db
    .insertInto("fct_educacao_metricas")
    .values(
      rows.map((r) => {
        const etapa =
          r.etapaEnsino === "anosIniciais"
            ? "anos_iniciais"
            : r.etapaEnsino === "anosFinais"
              ? "anos_finais"
              : r.etapaEnsino;
        return {
          educacao_metrica_id: nextId("em"),
          portal_slug: r.portalSlug,
          cod_ibge: r.codIbge ?? 0,
          ano: r.ano,
          rede: r.rede ?? "municipal",
          etapa_ensino: etapa,
          nota_ideb: r.notaIdeb ?? null,
          meta_ideb: r.metaIdeb ?? null,
          atingiu_meta_flag: r.atingiuMetaFlag ?? null,
          saeb_matematica: r.saebMatematica ?? null,
          saeb_lingua_portuguesa: r.saebLinguaPortuguesa ?? null,
          indicador_fluxo_aprovacao: r.indicadorFluxoAprovacao ?? null,
          crescimento_pontos_ideb: r.crescimentoPontosIdeb ?? null,
          variacao_saeb_matematica: r.variacaoSaebMatematica ?? null,
          variacao_saeb_portugues: r.variacaoSaebPortugues ?? null,
        };
      }),
    )
    .execute();
}

export interface EducacaoExecucaoRow {
  portalSlug: string;
  ano: number;
  empenhado?: number;
  liquidado?: number;
  pago?: number;
  pagoSemPessoal?: number;
}

export async function seedEducacaoExecucao(
  row: EducacaoExecucaoRow | EducacaoExecucaoRow[],
): Promise<void> {
  const rows = Array.isArray(row) ? row : [row];
  if (rows.length === 0) return;

  await db
    .insertInto("fct_educacao_execucao_metricas")
    .values(
      rows.map((r) => ({
        portal_slug: r.portalSlug,
        ano: r.ano,
        empenhado_educacao: r.empenhado ?? 0,
        liquidado_educacao: r.liquidado ?? 0,
        pago_educacao: r.pago ?? 0,
        pago_sem_pessoal_educacao: r.pagoSemPessoal ?? r.pago ?? 0,
      })),
    )
    .execute();
}

export interface EducacaoOrigemRecursoRow {
  portalSlug: string;
  empresaId?: string;
  ano: number;
  orgaoNome?: string | null;
  grupoFonte: string;
  codigoNatureza: string;
  descricaoNatureza?: string | null;
  arrecadadoReceita: number;
}

export async function seedEducacaoOrigemRecursos(
  row: EducacaoOrigemRecursoRow | EducacaoOrigemRecursoRow[],
): Promise<void> {
  const rows = Array.isArray(row) ? row : [row];
  if (rows.length === 0) return;

  await db
    .insertInto("fct_educacao_origem_recursos_metricas")
    .values(
      rows.map((r) => ({
        portal_slug: r.portalSlug,
        ano: r.ano,
        empresa_id: r.empresaId ?? "1",
        orgao_nome: r.orgaoNome ?? null,
        grupo_fonte: r.grupoFonte,
        codigo_natureza: r.codigoNatureza,
        descricao_natureza: r.descricaoNatureza ?? null,
        arrecadado_receita: r.arrecadadoReceita,
      })),
    )
    .execute();
}

export interface SaudeOrigemRecursoRow {
  portalSlug: string;
  empresaId?: string;
  ano: number;
  orgaoNome?: string | null;
  grupoFonte: string;
  codigoNatureza: string;
  descricaoNatureza?: string | null;
  arrecadadoReceita: number;
}

export async function seedSaudeOrigemRecursos(
  row: SaudeOrigemRecursoRow | SaudeOrigemRecursoRow[],
): Promise<void> {
  const rows = Array.isArray(row) ? row : [row];
  if (rows.length === 0) return;

  await db
    .insertInto("fct_saude_origem_recursos_metricas")
    .values(
      rows.map((r) => ({
        portal_slug: r.portalSlug,
        ano: r.ano,
        empresa_id: r.empresaId ?? "1",
        orgao_nome: r.orgaoNome ?? null,
        grupo_fonte: r.grupoFonte,
        codigo_natureza: r.codigoNatureza,
        descricao_natureza: r.descricaoNatureza ?? null,
        arrecadado_receita: r.arrecadadoReceita,
      })),
    )
    .execute();
}

export interface EducacaoMatriculasRow {
  portalSlug: string;
  ano: number;
  matriculasEducacaoInfantil: number;
  matriculasEnsinoFundamental: number;
}

export async function seedEducacaoMatriculas(
  row: EducacaoMatriculasRow | EducacaoMatriculasRow[],
): Promise<void> {
  const rows = Array.isArray(row) ? row : [row];
  if (rows.length === 0) return;

  await db
    .insertInto("fct_educacao_matriculas_metricas")
    .values(
      rows.map((r) => ({
        portal_slug: r.portalSlug,
        ano: r.ano,
        matriculas_educacao_infantil: r.matriculasEducacaoInfantil,
        matriculas_ensino_fundamental: r.matriculasEnsinoFundamental,
        matriculas_educacao_basica:
          r.matriculasEducacaoInfantil + r.matriculasEnsinoFundamental,
      })),
    )
    .execute();
}

export interface EducacaoSiopeRow {
  portalSlug: string;
  ano: number;
  periodo?: number;
  situacao?: "encerrado" | "parcial";
  investimentoPorAluno?: number | null;
  investimentoPorAlunoBasica?: number | null;
  investimentoPorAlunoInfantil?: number | null;
  investimentoPorAlunoFundamental?: number | null;
  percentualAplicadoMde?: number | null;
  percentualAplicadoFundebProfissionais?: number | null;
}

export async function seedEducacaoSiope(
  row: EducacaoSiopeRow | EducacaoSiopeRow[],
): Promise<void> {
  const rows = Array.isArray(row) ? row : [row];
  if (rows.length === 0) return;

  await db
    .insertInto("fct_educacao_siope_metricas")
    .values(
      rows.map((r) => ({
        portal_slug: r.portalSlug,
        ano: r.ano,
        periodo: r.periodo ?? 6,
        situacao: r.situacao ?? "encerrado",
        investimento_por_aluno: r.investimentoPorAluno ?? null,
        investimento_por_aluno_basica: r.investimentoPorAlunoBasica ?? null,
        investimento_por_aluno_infantil: r.investimentoPorAlunoInfantil ?? null,
        investimento_por_aluno_fundamental:
          r.investimentoPorAlunoFundamental ?? null,
        percentual_aplicado_mde: r.percentualAplicadoMde ?? null,
        percentual_aplicado_fundeb_profissionais:
          r.percentualAplicadoFundebProfissionais ?? null,
      })),
    )
    .execute();
}

export interface SaudeMinimoRow {
  portalSlug: string;
  ano: number;
  periodo?: number;
  situacao?: "encerrado" | "parcial" | "sem_dado";
  transmissaoIncompleta?: boolean;
  percentualAplicadoSaude?: number | null;
  minimoAplicacaoSaudePercentual?: number | null;
  cumpreMinimo?: boolean | null;
  despesaSaudePorHabitante?: number | null;
  percentualTransferenciasSaude?: number | null;
  percentualTransferenciasSaudeTabnet?: number | null;
  divergenciaTransferenciasAcimaDoLimiar?: boolean;
  divergenciaEntreVias?: boolean;
  indicadoresDivergentes?: string | null;
  coletadoEm?: string | null;
}

export async function seedSaudeMinimo(
  row: SaudeMinimoRow | SaudeMinimoRow[],
): Promise<void> {
  const rows = Array.isArray(row) ? row : [row];
  if (rows.length === 0) return;

  await db
    .insertInto("fct_saude_minimo_constitucional")
    .values(
      rows.map((r) => ({
        portal_slug: r.portalSlug,
        ano: r.ano,
        periodo: r.periodo ?? 6,
        situacao: r.situacao ?? "encerrado",
        transmissao_incompleta: r.transmissaoIncompleta ?? false,
        percentual_aplicado_saude: r.percentualAplicadoSaude ?? null,
        minimo_aplicacao_saude_percentual:
          r.minimoAplicacaoSaudePercentual ?? null,
        cumpre_minimo: r.cumpreMinimo ?? null,
        despesa_saude_por_habitante: r.despesaSaudePorHabitante ?? null,
        percentual_transferencias_saude:
          r.percentualTransferenciasSaude ?? null,
        percentual_transferencias_saude_tabnet:
          r.percentualTransferenciasSaudeTabnet ?? null,
        divergencia_transferencias_acima_do_limiar:
          r.divergenciaTransferenciasAcimaDoLimiar ?? false,
        divergencia_entre_vias: r.divergenciaEntreVias ?? false,
        indicadores_divergentes: r.indicadoresDivergentes ?? null,
        coletado_em: r.coletadoEm ?? null,
      })),
    )
    .execute();
}

export async function seedDimMetadata(row: {
  portalSlug: string;
  key: string;
  value: string;
}): Promise<void> {
  await db
    .insertInto("dim_metadata")
    .values({ portal_slug: row.portalSlug, key: row.key, value: row.value })
    .execute();
}

export interface LicitacaoMetricaRow {
  portalSlug: string;
  ano: number;
  empresaId: string;
  tipoContratacao: string | null;
  empenhadoContrato: number;
}

export async function seedLicitacaoMetrica(
  row: LicitacaoMetricaRow,
): Promise<void> {
  await db
    .insertInto("fct_licitacoes_metricas")
    .values({
      licitacao_metricas_id: nextId("licm"),
      portal_slug: row.portalSlug,
      ano: row.ano,
      empresa_id: row.empresaId,
      tipo_contratacao: row.tipoContratacao,
      empenhado_contrato: row.empenhadoContrato,
    })
    .execute();
}

export interface HistoriaSaudeMetricaRow {
  portalSlug: string;
  ano: number;
  totalPago?: number;
  receitaUniao?: number;
  receitaEstado?: number;
  repassesPrefeitura?: number;
  receitaOutras?: number;
  totalEntrada?: number;
  percentualUniaoSus?: number;
  percentualEstado?: number;
  percentualPropria?: number;
  percentualOutrasReceitas?: number;
}

export async function seedHistoriaSaudeMetrica(
  row: HistoriaSaudeMetricaRow,
): Promise<void> {
  await db
    .insertInto("fct_historia_saude_metricas")
    .values({
      historia_saude_id: nextId("hsm"),
      portal_slug: row.portalSlug,
      ano: row.ano,
      dotacao_total: 0,
      total_empenhado: 0,
      total_liquidado: 0,
      total_pago: row.totalPago ?? 0,
      medicamentos_insumos_empenhado: 0,
      medicamentos_insumos_pago: 0,
      judicializacao_empenhado: 0,
      judicializacao_pago: 0,
      emendas_saude_arrecadado: 0,
      hhi_concentracao_fornecedores: 0,
      receita_uniao_saude: row.receitaUniao ?? 0,
      receita_estado_saude: row.receitaEstado ?? 0,
      repasses_prefeitura_saude: row.repassesPrefeitura ?? 0,
      receita_outras_saude: row.receitaOutras ?? 0,
      total_entrada_saude: row.totalEntrada ?? 0,
      percentual_uniao_sus: row.percentualUniaoSus ?? 0,
      percentual_estado: row.percentualEstado ?? 0,
      percentual_propria: row.percentualPropria ?? 0,
      percentual_outras_receitas: row.percentualOutrasReceitas ?? 0,
    })
    .execute();
}

export interface SaudeRedeAnoRow {
  portalSlug: string;
  ano: number;
  totalLeitosExistentes?: number | null;
  totalLeitosSus?: number | null;
  totalProfissionais?: number | null;
  totalProfissionaisSus?: number | null;
  populacaoResidente?: number | null;
  anoPopulacaoReferencia?: number | null;
  populacaoEstimada?: boolean;
  leitosExistentesPorMilMoradores?: number | null;
  leitosSusPorMilMoradores?: number | null;
  profissionaisPorMilMoradores?: number | null;
  profissionaisSusPorMilMoradores?: number | null;
}

export async function seedSaudeRede(
  row: SaudeRedeAnoRow | SaudeRedeAnoRow[],
): Promise<void> {
  const rows = Array.isArray(row) ? row : [row];
  if (rows.length === 0) return;

  await db
    .insertInto("fct_saude_rede_por_mil_moradores_metricas")
    .values(
      rows.map((r) => ({
        portal_slug: r.portalSlug,
        ano: r.ano,
        competencia_leitos:
          r.totalLeitosExistentes == null ? null : r.ano * 100 + 12,
        competencia_profissionais:
          r.totalProfissionais == null ? null : r.ano * 100 + 12,
        total_leitos_existentes: r.totalLeitosExistentes ?? null,
        total_leitos_sus: r.totalLeitosSus ?? null,
        total_profissionais: r.totalProfissionais ?? null,
        total_profissionais_sus: r.totalProfissionaisSus ?? null,
        populacao_residente: r.populacaoResidente ?? null,
        ano_populacao_referencia: r.anoPopulacaoReferencia ?? r.ano,
        populacao_estimada: r.populacaoEstimada ?? false,
        leitos_existentes_por_mil_moradores:
          r.leitosExistentesPorMilMoradores ?? null,
        leitos_sus_por_mil_moradores: r.leitosSusPorMilMoradores ?? null,
        profissionais_por_mil_moradores: r.profissionaisPorMilMoradores ?? null,
        profissionais_sus_por_mil_moradores:
          r.profissionaisSusPorMilMoradores ?? null,
        data_coleta: "2026-11-07",
      })),
    )
    .execute();
}

export interface SaudeProducaoSusAnoRow {
  portalSlug: string;
  ano: number;
  competenciasAmbulatoriais?: number | null;
  competenciasInternacoes?: number | null;
  totalProcedimentosAmbulatoriais?: number | null;
  totalInternacoes?: number | null;
  anoCompletoAmbulatorial?: boolean;
  anoCompletoInternacoes?: boolean;
  populacaoResidente?: number | null;
  populacaoEstimada?: boolean;
  anoPopulacaoReferencia?: number | null;
  procedimentosAmbulatoriaisPorMilMoradores?: number | null;
  internacoesPorMilMoradores?: number | null;
}

export async function seedSaudeProducaoSus(
  row: SaudeProducaoSusAnoRow | SaudeProducaoSusAnoRow[],
): Promise<void> {
  const rows = Array.isArray(row) ? row : [row];
  if (rows.length === 0) return;

  await db
    .insertInto("fct_saude_producao_sus_metricas")
    .values(
      rows.map((r) => ({
        portal_slug: r.portalSlug,
        ano: r.ano,
        competencias_ambulatoriais: r.competenciasAmbulatoriais ?? null,
        competencias_internacoes: r.competenciasInternacoes ?? null,
        primeira_competencia_ambulatorial:
          r.competenciasAmbulatoriais == null ? null : r.ano * 100 + 1,
        ultima_competencia_ambulatorial:
          r.competenciasAmbulatoriais == null
            ? null
            : r.ano * 100 + r.competenciasAmbulatoriais,
        primeira_competencia_internacoes:
          r.competenciasInternacoes == null ? null : r.ano * 100 + 1,
        ultima_competencia_internacoes:
          r.competenciasInternacoes == null
            ? null
            : r.ano * 100 + r.competenciasInternacoes,
        total_procedimentos_ambulatoriais:
          r.totalProcedimentosAmbulatoriais ?? null,
        total_internacoes: r.totalInternacoes ?? null,
        ano_completo_ambulatorial: r.anoCompletoAmbulatorial ?? false,
        ano_completo_internacoes: r.anoCompletoInternacoes ?? false,
        populacao_residente: r.populacaoResidente ?? null,
        ano_populacao_referencia: r.anoPopulacaoReferencia ?? r.ano,
        populacao_estimada: r.populacaoEstimada ?? false,
        procedimentos_ambulatoriais_por_mil_moradores:
          r.procedimentosAmbulatoriaisPorMilMoradores ?? null,
        internacoes_por_mil_moradores: r.internacoesPorMilMoradores ?? null,
        data_coleta: "2026-11-07",
      })),
    )
    .execute();
}

/** Remove tudo que os `seed*` acima inseriram para o `portalSlug` dado. */
export async function cleanupFixtures(portalSlug: string): Promise<void> {
  await db
    .deleteFrom("fct_licitacoes_busca")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("fct_licitacoes_metricas")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("fct_historia_saude_metricas")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("dim_metadata")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("fct_educacao_origem_recursos_metricas")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("fct_saude_origem_recursos_metricas")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("fct_saude_producao_sus_metricas")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("fct_saude_rede_por_mil_moradores_metricas")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("fct_educacao_matriculas_metricas")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("fct_educacao_siope_metricas")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("fct_saude_minimo_constitucional")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("fct_educacao_metricas")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("fct_educacao_execucao_metricas")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("fct_farmacia_estoque")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("fct_farmacia_estoque_historico")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("fct_farmacia_sentinela_disponibilidade")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("fct_obras_empenhos")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("fct_obras")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("fct_contratos_recursos")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("fct_anomalias_fiscais_metricas")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("fct_licitacoes_itens")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("fct_licitacoes")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("fct_contratos")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("fct_pessoal")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("fct_despesas")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("dim_orgao")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("fct_posicao_fiscal_metricas")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("fct_despesas_restos_metricas")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("fct_orcamento_funcional_metricas")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("fct_previdencia_historia_metricas")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("fct_opacidade_contabil_metricas")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("fct_opacidade_contabil_credores")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("fct_opacidade_contabil_elementos")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("fct_contratos_servicos_vigentes")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("fct_pessoal_folha_metricas")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("fct_pessoal_decimo_terceiro_mensal")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("fct_pessoal_rgf_metricas")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("fct_qualidade_por_cidade")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("fct_divida_rgf_metricas")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("fct_pessoal_departamento_metricas")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("fct_pessoal_regime_metricas")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("fct_fontes_receita_metricas")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("fct_saldo_caixa_siconfi")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("fct_previdencia_patrimonio_historico_metricas")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("fct_previdencia_tendencia_atuarial_metricas")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("fct_previdencia_cadprev_metricas")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("fct_previdencia_entidades_metricas")
    .where("portal_slug", "=", portalSlug)
    .execute();
  await db
    .deleteFrom("fct_previdencia_natureza_metricas")
    .where("portal_slug", "=", portalSlug)
    .execute();
}
