-- Fato: lacunas e divergencias conhecidas do portal (seed_lacunas_conhecidas), repetidas por portal.
-- texto_cidadao nasce no catalogo; {ano_inicial_historico} vira o ano inicial configurado, sem ano fixo no texto.
-- vigencia_fim nulo = lacuna ainda vigente.
-- Entradas com condicao_de_aplicacao = 'sempre' valem para todo portal; 'rgf_carregado_e_vencido' so para a cidade em que
-- fct_qualidade_por_cidade.rgf_carregado_e_vencido e verdadeiro (a vigencia comeca no fim do ultimo periodo do RGF);
-- 'tce_estadual_sem_registros' so para a cidade em que fct_qualidade_por_cidade.tce_estadual_sem_registros e verdadeiro;
-- 'compras_somente_comprasgov' e 'compras_pncp_e_comprasgov' so para a cidade em que fct_pncp_cobertura_compras e
-- somente_comprasgov e pncp_completo, respectivamente (cidade com portal municipal e 'portal_proprio': nenhum aviso).
{{ config(
    materialized = 'view' if var('test_mode', false) else 'table'
) }}

with lacunas_do_catalogo as (
    select
        {{ dbt_utils.generate_surrogate_key(['p.portal_slug', 'l.codigo']) }} as id_registro,
        p.portal_slug,
        l.codigo,
        l.fonte,
        l.tipo,
        replace(l.texto_cidadao, '{ano_inicial_historico}', '{{ var("ano_inicial_historico", 2021) }}') as texto_cidadao,
        l.vigencia_inicio::date as vigencia_inicio,
        nullif(l.vigencia_fim::text, '')::date as vigencia_fim
    from {{ ref('dim_portais') }} p
    cross join {{ ref('seed_lacunas_conhecidas') }} l
    where l.condicao_de_aplicacao = 'sempre'
),

lacunas_de_rgf_vencido as (
    select
        {{ dbt_utils.generate_surrogate_key(['q.portal_slug', 'l.codigo']) }} as id_registro,
        q.portal_slug,
        l.codigo,
        l.fonte,
        l.tipo,
        replace(l.texto_cidadao, '{data_ultimo_periodo_rgf}', to_char(q.rgf_periodo_mais_recente_fim, 'DD/MM/YYYY')) as texto_cidadao,
        q.rgf_periodo_mais_recente_fim as vigencia_inicio,
        nullif(l.vigencia_fim::text, '')::date as vigencia_fim
    from {{ ref('fct_qualidade_por_cidade') }} q
    cross join {{ ref('seed_lacunas_conhecidas') }} l
    where l.condicao_de_aplicacao = 'rgf_carregado_e_vencido'
        and q.rgf_carregado_e_vencido
),

lacunas_de_tce_sem_registros as (
    select
        {{ dbt_utils.generate_surrogate_key(['q.portal_slug', 'l.codigo']) }} as id_registro,
        q.portal_slug,
        l.codigo,
        l.fonte,
        l.tipo,
        l.texto_cidadao,
        l.vigencia_inicio::date as vigencia_inicio,
        nullif(l.vigencia_fim::text, '')::date as vigencia_fim
    from {{ ref('fct_qualidade_por_cidade') }} q
    cross join {{ ref('seed_lacunas_conhecidas') }} l
    where l.condicao_de_aplicacao = 'tce_estadual_sem_registros'
        and q.tce_estadual_sem_registros
),

lacunas_de_cobertura_de_compras as (
    select
        {{ dbt_utils.generate_surrogate_key(['p.portal_slug', 'l.codigo']) }} as id_registro,
        p.portal_slug,
        l.codigo,
        l.fonte,
        l.tipo,
        l.texto_cidadao,
        l.vigencia_inicio::date as vigencia_inicio,
        nullif(l.vigencia_fim::text, '')::date as vigencia_fim
    from {{ ref('dim_portais') }} p
    inner join {{ ref('fct_pncp_cobertura_compras') }} c
        on c.portal_slug = p.portal_slug
    cross join {{ ref('seed_lacunas_conhecidas') }} l
    where (l.condicao_de_aplicacao = 'compras_somente_comprasgov' and c.cobertura_compras = 'somente_comprasgov')
        or (l.condicao_de_aplicacao = 'compras_pncp_e_comprasgov' and c.cobertura_compras = 'pncp_completo')
)

select * from lacunas_do_catalogo
union all
select * from lacunas_de_rgf_vencido
union all
select * from lacunas_de_tce_sem_registros
union all
select * from lacunas_de_cobertura_de_compras
