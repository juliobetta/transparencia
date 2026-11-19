-- Fato: nivel de cobertura de cada secao do portal (portal x secao), a partir das fontes ligadas em seed_cobertura_secoes.
-- O nivel de cada fonte nasce do frescor de fct_coletas_por_fonte; a farmacia usa tambem o status de fct_farmacia_estoque
-- para separar "municipio fora da base nacional" (sem_envio_base_federal) de estoque parado (defasada).
-- Fonte nao monitorada (sem registro de coleta por desenho) nao entra na conta: nunca presumida entregue nem ausente.
-- Secao com mais de uma fonte em que so parte entregou e `parcial`; sem fonte avaliavel e `fonte_nao_configurada`.
{{ config(
    materialized = 'view' if var('test_mode', false) else 'table'
) }}

with farmacia_portal as (
    select distinct
        portal_slug,
        status_conformidade,
        data_posicao_mais_recente
    from {{ ref('fct_farmacia_estoque') }}
),

fontes_secao as (
    select
        p.portal_slug,
        s.secao,
        s.fonte,
        s.descricao_secao,
        c.ultima_coleta_em,
        c.periodo_mais_recente_fim,
        c.granularidade_periodo,
        case
            when s.estado_fonte = 'nao_configurada' then 'fonte_nao_configurada'
            when c.situacao_monitoramento = 'nao_monitorado' then 'nao_monitorada'
            when c.ultima_falha_em is not null and c.ultima_coleta_em is null then 'fonte_indisponivel'
            when c.ultima_coleta_em is null then 'fonte_nao_configurada'
            when s.fonte = 'farmacia_sus' and f.status_conformidade = 'apagao' and f.data_posicao_mais_recente is null then 'sem_envio_base_federal'
            when s.fonte = 'farmacia_sus' and f.status_conformidade = 'apagao' then 'defasada'
            when c.ultima_coleta_total_linhas = 0 then 'sem_dado_na_fonte'
            when c.tolerancia_dias is not null and current_date - c.ultima_coleta_em::date > c.tolerancia_dias then 'defasada'
            when c.periodo_mais_recente_fim is not null
                and c.defasagem_publicacao_dias is not null
                and current_date - c.periodo_mais_recente_fim > c.defasagem_publicacao_dias then 'defasada'
            else 'completa'
        end as nivel_fonte
    from {{ ref('dim_portais') }} p
    cross join {{ ref('seed_cobertura_secoes') }} s
    left join {{ ref('fct_coletas_por_fonte') }} c
        on c.portal_slug = p.portal_slug
        and c.fonte = s.fonte
    left join farmacia_portal f
        on f.portal_slug = p.portal_slug
),

ultimo_periodo as (
    select distinct on (portal_slug, secao)
        portal_slug,
        secao,
        periodo_mais_recente_fim,
        granularidade_periodo
    from fontes_secao
    where periodo_mais_recente_fim is not null
    order by portal_slug, secao, periodo_mais_recente_fim desc, granularidade_periodo
),

resumo_secao as (
    select
        portal_slug,
        secao,
        max(descricao_secao) as descricao_secao,
        array_agg(fonte order by fonte) as fontes,
        count(*) filter (where nivel_fonte <> 'nao_monitorada')::integer as fontes_total,
        count(*) filter (where nivel_fonte = 'completa')::integer as fontes_entregues,
        count(*) filter (where nivel_fonte = 'fonte_indisponivel')::integer as fontes_indisponiveis,
        count(*) filter (where nivel_fonte = 'defasada')::integer as fontes_defasadas,
        count(*) filter (where nivel_fonte = 'sem_envio_base_federal')::integer as fontes_sem_envio_base_federal,
        count(*) filter (where nivel_fonte = 'sem_dado_na_fonte')::integer as fontes_sem_dado_na_fonte,
        max(ultima_coleta_em) as ultima_coleta_em
    from fontes_secao
    group by portal_slug, secao
)

select
    {{ dbt_utils.generate_surrogate_key(['r.portal_slug', 'r.secao']) }} as id_registro,
    r.portal_slug,
    r.secao,
    r.descricao_secao,
    r.fontes,
    r.fontes_total,
    r.fontes_entregues,
    case
        when r.fontes_total = 0 then 'fonte_nao_configurada'
        when r.fontes_entregues = r.fontes_total then 'completa'
        when r.fontes_entregues > 0 then 'parcial'
        when r.fontes_indisponiveis > 0 then 'fonte_indisponivel'
        when r.fontes_defasadas > 0 then 'defasada'
        when r.fontes_sem_envio_base_federal > 0 then 'sem_envio_base_federal'
        when r.fontes_sem_dado_na_fonte > 0 then 'sem_dado_na_fonte'
        else 'fonte_nao_configurada'
    end as nivel_cobertura,
    r.ultima_coleta_em,
    u.periodo_mais_recente_fim,
    u.granularidade_periodo
from resumo_secao r
left join ultimo_periodo u
    on u.portal_slug = r.portal_slug
    and u.secao = r.secao
