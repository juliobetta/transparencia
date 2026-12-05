{{ config(severity='warn') }}

-- Carga órfã: linha do raw do Siconfi cujo `cod_ibge` não é o do cadastro do tenant (`portal_slug`).
-- Só acusa; nada é apagado aqui. Os marts não são contaminados porque ligam o raw ao cadastro por `cod_ibge`.
with cargas as (
    select 'siconfi_msc_patrimonial' as tabela_raw, portal_slug, cod_ibge::text as cod_ibge, count(*) as total_linhas
    from {{ source('raw_siconfi', 'siconfi_msc_patrimonial') }}
    group by portal_slug, cod_ibge::text

    union all

    select 'siconfi_rgf' as tabela_raw, portal_slug, cod_ibge::text as cod_ibge, count(*) as total_linhas
    from {{ source('raw_siconfi', 'siconfi_rgf') }}
    group by portal_slug, cod_ibge::text
)

select cargas.tabela_raw, cargas.portal_slug, cargas.cod_ibge, cargas.total_linhas
from cargas
left join {{ ref('seed_portais') }} as portais
    on portais.portal_slug = cargas.portal_slug
    and portais.cod_ibge::text = cargas.cod_ibge
where portais.portal_slug is null
