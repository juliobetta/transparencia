-- Painel de qualidade por cidade (somente leitura): insumo da decisao "fica no ar" de cada onda.
-- Parametro :portais = slugs separados por virgula; vazio = todas as cidades. Rode por `relatorio_qualidade_onda.py`
-- (ele recusa banco fora do localhost). "Periodo no prazo": o periodo mais recente publicado ainda e o esperado hoje, ou
-- seja, o proximo periodo (fim + duracao em meses de calendario: bimestre 2, quadrimestre 4, semestre 6) so vence apos a
-- defasagem de publicacao da fonte (defasagem_publicacao_dias de seed_fontes_coleta). So quando o catalogo nao informa
-- a defasagem (hoje o SIOPS) a tolerancia da fonte faz o papel de folga; com defasagem, a tolerancia (frescor de coleta,
-- nao prazo de publicacao) fica fora da regra (revisao do contador-publico).
-- Decisao do Julio: fonte com periodo que termina no ano corrente tambem conta como presente, mesmo fora da janela
-- (a janela continua valendo para o periodo do ano anterior). Ainda nao revisada pelo contador-publico.
-- Granularidade desconhecida nunca esta no prazo (salvo o periodo do ano corrente). O prazo legal de transmissao ao SIOPS nao foi verificado.
-- siops_periodos_com_divergencia_entre_vias: anos em que as duas vias do indicador 3.1 (transferencias do SUS)
-- divergem acima do limiar da tela (fct_saude_minimo_constitucional); a regua exige nota exibida nesses casos.
with portais as (
    select portal_slug, cod_ibge
    from analytics.dim_portais
    where :portais = '' or portal_slug = any(string_to_array(:portais, ','))
),
fontes_base as (
    select
        portal_slug,
        fonte,
        situacao_monitoramento,
        ultima_coleta_total_linhas,
        periodo_mais_recente_fim,
        granularidade_periodo,
        case granularidade_periodo when 'bimestre' then 2 when 'quadrimestre' then 4 when 'semestre' then 6 end
            as duracao_periodo_meses,
        coalesce(defasagem_publicacao_dias, tolerancia_dias) as defasagem_dias
    from analytics.fct_coletas_por_fonte
    where fonte in ('siconfi_rgf', 'siops', 'siope')
),
fontes as (
    select
        portal_slug,
        fonte,
        situacao_monitoramento,
        ultima_coleta_total_linhas,
        periodo_mais_recente_fim,
        granularidade_periodo,
        coalesce(
            current_date
            <= (periodo_mais_recente_fim + make_interval(months => duracao_periodo_meses))::date + defasagem_dias
            or extract(year from periodo_mais_recente_fim) = extract(year from current_date),
            false
        )
            as periodo_no_prazo
    from fontes_base
),
divergencia_siops as (
    select portal_slug, count(*) filter (where divergencia_transferencias_acima_do_limiar) as periodos_divergentes
    from analytics.fct_saude_minimo_constitucional
    group by portal_slug
),
licitacoes_tce as (
    select
        portal_slug,
        count(*) as licitacoes_tce_total,
        count(*) filter (where area_unidade_gestora = 'outras') as licitacoes_tce_sem_area
    from analytics.fct_tcerj_licitacoes
    group by portal_slug
),
codigos as (
    select portal_slug, cod_ibge, count(*) over (partition by cod_ibge) as portais_com_o_mesmo_codigo
    from analytics.dim_portais
)
select
    p.portal_slug,
    p.cod_ibge,
    (p.cod_ibge is null or c.portais_com_o_mesmo_codigo > 1) as cod_ibge_orfao_ou_repetido,
    coalesce(q.periodos_pessoal_total, 0) as periodos_pessoal_total,
    coalesce(q.periodos_divida_total, 0) as periodos_divida_total,
    coalesce(q.periodos_pessoal_a_conferir, 0) as periodos_pessoal_a_conferir,
    coalesce(q.periodos_divida_a_conferir, 0) as periodos_divida_a_conferir,
    coalesce(q.series_pessoal_curtas, 0) as series_pessoal_curtas,
    coalesce(q.fontes_ausentes, array[]::text[]) as fontes_ausentes,
    coalesce(rgf.situacao_monitoramento, 'sem_registro') <> 'sem_registro'
        and coalesce(q.periodos_pessoal_total, 0) > 0
        and coalesce(q.periodos_divida_total, 0) > 0
        and coalesce(rgf.periodo_no_prazo, false) as rgf_presente,
    rgf.periodo_mais_recente_fim as rgf_periodo_mais_recente_fim,
    rgf.granularidade_periodo as rgf_granularidade_periodo,
    coalesce(siops.situacao_monitoramento, 'sem_registro') <> 'sem_registro'
        and coalesce(siops.ultima_coleta_total_linhas, 0) > 0
        and coalesce(siops.periodo_no_prazo, false) as siops_presente,
    siops.periodo_mais_recente_fim as siops_periodo_mais_recente_fim,
    coalesce(d.periodos_divergentes, 0) as siops_periodos_com_divergencia_entre_vias,
    coalesce(siope.situacao_monitoramento, 'sem_registro') <> 'sem_registro'
        and coalesce(siope.ultima_coleta_total_linhas, 0) > 0 as siope_presente,
    coalesce(l.licitacoes_tce_total, 0) as licitacoes_tce_total,
    coalesce(l.licitacoes_tce_sem_area, 0) as licitacoes_tce_sem_area
from portais p
left join codigos c
    on c.portal_slug = p.portal_slug
left join analytics.fct_qualidade_por_cidade q
    on q.portal_slug = p.portal_slug
left join fontes rgf
    on rgf.portal_slug = p.portal_slug and rgf.fonte = 'siconfi_rgf'
left join fontes siops
    on siops.portal_slug = p.portal_slug and siops.fonte = 'siops'
left join fontes siope
    on siope.portal_slug = p.portal_slug and siope.fonte = 'siope'
left join divergencia_siops d
    on d.portal_slug = p.portal_slug
left join licitacoes_tce l
    on l.portal_slug = p.portal_slug
order by p.portal_slug
