with portais as (
    select * from {{ ref('seed_portais') }}
),

populacao_recente as (
    select distinct on (portal_slug)
        portal_slug,
        total_populacao as populacao_residente,
        ano as ano_populacao_referencia
    from {{ ref('stg_saude_rede__populacao_residente') }}
    where total_populacao > 0
    order by portal_slug, ano desc
),

max_extracao as (
    select portal_slug, max(value)::date as value
    from {{ ref('dim_metadata') }}
    where key = 'last_extracted_at'
    group by portal_slug
)

select
    p.portal_slug,
    p.display_name,
    p.uf,
    p.portal_url,
    p.base_host,
    p.cidade_clean,
    p.ano_inicial,
    p.empresa_padrao,
    p.brasao_asset,
    p.brasao_fonte_url,
    p.slugs_legados,
    p.cnpj_prefeitura,
    p.previdencia_habilitado,
    p.previdencia_sigla,
    p.previdencia_nome,
    p.previdencia_cnpj,
    p.plano_saude_habilitado,
    p.plano_saude_nome,
    p.plano_saude_sigla,
    p.plano_saude_cnpj,
    p.highlights_json,
    p.cod_ibge,
    p.regiao,
    pr.populacao_residente,
    pr.ano_populacao_referencia,
    coalesce(m.value, current_date) as data_extracao
from portais p
left join max_extracao m on p.portal_slug = m.portal_slug
left join populacao_recente pr on p.portal_slug = pr.portal_slug
