-- Painel interno de qualidade (portal): quantos períodos de pessoal e de dívida do RGF estão marcados dado_a_conferir, quantas
-- séries do RGF são curtas demais para a regra dos vizinhos (abaixo do mínimo do seed de constantes) e quais fontes do catálogo ainda não têm
-- nenhuma coleta registrada. Contagens do que o pipeline marcou: indício de erro de lançamento na fonte, não prova.
{{ config(
    materialized = 'view' if var('test_mode', false) else 'table'
) }}

with portais as (
    select portal_slug, portal_url from {{ ref('dim_portais') }}
),

periodos_pessoal as (
    select portal_slug, periodicidade, ano, periodo, qualidade_dado
    from {{ ref('fct_pessoal_rgf_metricas') }}
),

pessoal as (
    select
        portal_slug,
        count(*) as periodos_pessoal_total,
        count(*) filter (where qualidade_dado = 'dado_a_conferir') as periodos_pessoal_a_conferir
    from periodos_pessoal
    group by portal_slug
),

series_pessoal as (
    select portal_slug, periodicidade, count(*) as periodos_na_serie, max(ano) as ultimo_ano_na_serie
    from periodos_pessoal
    group by portal_slug, periodicidade
),

-- Mesmo limite da regra dos vizinhos de fct_pessoal_rgf_metricas, lido do seed (uma só definição de série curta).
minimo_serie as (
    select valor_num as periodos_minimos_na_serie
    from {{ ref('seed_constantes_fiscais') }}
    where dominio = 'qualidade_dado'
        and chave = 'periodos_minimos_serie_vizinhos'
),

periodos_divida as (
    select
        portal_slug,
        ano,
        periodicidade,
        periodo,
        bool_or(motivo_dado_a_conferir is not null) as a_conferir
    from {{ ref('fct_divida_rgf_metricas') }}
    group by portal_slug, ano, periodicidade, periodo
),

divida as (
    select
        portal_slug,
        count(*) as periodos_divida_total,
        count(*) filter (where a_conferir) as periodos_divida_a_conferir
    from periodos_divida
    group by portal_slug
),

-- Ano de referência da cidade: o último exercício com RGF (pessoal ou dívida) da própria cidade, nunca o calendário.
-- Ano recente = ano de referência e os anteriores até completar `anos_recentes_que_bloqueiam` exercícios; só ele bloqueia a cidade.
referencia as (
    select portal_slug, max(ano) as ano_referencia_rgf
    from (
        select portal_slug, ano from periodos_pessoal
        union all
        select portal_slug, ano from periodos_divida
    ) anos_rgf
    group by portal_slug
),

anos_recentes as (
    select valor_num::integer as anos_recentes_que_bloqueiam
    from {{ ref('seed_constantes_fiscais') }}
    where dominio = 'qualidade_dado'
        and chave = 'anos_recentes_que_bloqueiam'
),

-- Série curta só bloqueia quando alcança o ano recente: série curta que termina em ano anterior (a tela já o oculta)
-- não impede a cidade de ir ao ar.
series_curtas as (
    select sp.portal_slug, count(*) as series_pessoal_curtas
    from series_pessoal sp
    cross join minimo_serie m
    inner join referencia r
        on r.portal_slug = sp.portal_slug
    cross join anos_recentes ar
    where sp.periodos_na_serie < m.periodos_minimos_na_serie
        and sp.ultimo_ano_na_serie >= r.ano_referencia_rgf - ar.anos_recentes_que_bloqueiam + 1
    group by sp.portal_slug
),

-- RGF carregado e vencido: a cidade tem pessoal e dívida e o último período publicado já saiu do prazo. É a decisão única
-- do aviso rgf_ausente (fct_lacunas_conhecidas) e da publicação por lacuna de fonte; cidade sem RGF, ou com RGF em dia
-- mas vazio, não entra.
rgf_da_fonte as (
    select portal_slug, periodo_mais_recente_fim, periodo_no_prazo
    from {{ ref('fct_coletas_por_fonte') }}
    where fonte = 'siconfi_rgf'
),

-- Cidade com contratos no TCE estadual em algum ano. Cidade sem provedor municipal e fora desta lista nao tem contrato na
-- fonte estadual: ou a base do tribunal nao a traz, ou a extracao falhou (o texto da lacuna vale nos dois casos).
cidades_com_contratos_tce as (
    select distinct portal_slug
    from {{ ref('fct_tcerj_contratos') }}
),

fontes as (
    select
        portal_slug,
        count(*) as fontes_total,
        array_agg(fonte order by fonte) filter (where situacao_monitoramento = 'sem_registro') as fontes_ausentes
    from {{ ref('fct_coletas_por_fonte') }}
    group by portal_slug
)

select
    p.portal_slug,
    coalesce(pe.periodos_pessoal_total, 0)::integer as periodos_pessoal_total,
    coalesce(pe.periodos_pessoal_a_conferir, 0)::integer as periodos_pessoal_a_conferir,
    coalesce(sc.series_pessoal_curtas, 0)::integer as series_pessoal_curtas,
    coalesce(d.periodos_divida_total, 0)::integer as periodos_divida_total,
    coalesce(d.periodos_divida_a_conferir, 0)::integer as periodos_divida_a_conferir,
    coalesce(f.fontes_total, 0)::integer as fontes_total,
    coalesce(cardinality(f.fontes_ausentes), 0)::integer as fontes_ausentes_total,
    coalesce(f.fontes_ausentes, array[]::text[]) as fontes_ausentes,
    r.ano_referencia_rgf::integer as ano_referencia_rgf,
    (r.ano_referencia_rgf - ar.anos_recentes_que_bloqueiam + 1)::integer as ano_recente_inicial,
    rg.periodo_mais_recente_fim as rgf_periodo_mais_recente_fim,
    (
        coalesce(pe.periodos_pessoal_total, 0) > 0
        and coalesce(d.periodos_divida_total, 0) > 0
        and rg.periodo_mais_recente_fim is not null
        and not coalesce(rg.periodo_no_prazo, true)
    ) as rgf_carregado_e_vencido,
    (coalesce(p.portal_url, '') = '' and ct.portal_slug is null) as tce_estadual_sem_registros
from portais p
left join pessoal pe
    on pe.portal_slug = p.portal_slug
left join series_curtas sc
    on sc.portal_slug = p.portal_slug
left join divida d
    on d.portal_slug = p.portal_slug
left join fontes f
    on f.portal_slug = p.portal_slug
left join referencia r
    on r.portal_slug = p.portal_slug
left join rgf_da_fonte rg
    on rg.portal_slug = p.portal_slug
left join anos_recentes ar
    on true
left join cidades_com_contratos_tce ct
    on ct.portal_slug = p.portal_slug
