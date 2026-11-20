-- Fato: estimativa de completude dos contratos do TCE-RJ por (portal_slug, ano). Dado derivado, não medido:
-- compara as unidades gestoras que declararam contratos com as que declararam licitações no mesmo ano.
-- Menos unidades nos contratos que nas licitações indica contratos possivelmente incompletos.
{{ config(
    materialized = 'view' if var('test_mode', false) else 'table'
) }}

with contratos as (
    select portal_slug, ano, count(distinct unidade_gestora) as unidades_contratos
    from {{ ref('fct_tcerj_contratos') }}
    group by portal_slug, ano
),

licitacoes as (
    select portal_slug, ano, count(distinct unidade_gestora) as unidades_licitacoes
    from {{ ref('fct_tcerj_licitacoes') }}
    group by portal_slug, ano
)

select
    coalesce(c.portal_slug, l.portal_slug) as portal_slug,
    coalesce(c.ano, l.ano) as ano,
    coalesce(c.unidades_contratos, 0) as unidades_contratos,
    coalesce(l.unidades_licitacoes, 0) as unidades_licitacoes,
    coalesce(c.unidades_contratos, 0) < coalesce(l.unidades_licitacoes, 0) as completude_parcial
from contratos as c
full outer join licitacoes as l on c.portal_slug = l.portal_slug and c.ano = l.ano
