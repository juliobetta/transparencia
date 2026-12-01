-- Fato: de onde vem a lista de compras de cada cidade. Um registro por portal_slug, sempre (cidade sem nenhuma compra
-- no ComprasGov tambem aparece, para a tela dizer "nao encontramos" em vez de "nenhuma compra").
-- cobertura_compras e codigo lowercase snake_case: 'portal_proprio' (a cidade tem provedor municipal, base_host preenchido, o mesmo criterio de portalSemProvedorMunicipal: as licitacoes vem
-- dele e a lista do PNCP nem aparece), 'pncp_completo' (ha compra vinda da API do PNCP, que le o CNPJ da Prefeitura)
-- ou 'somente_comprasgov' (so o repositorio do ComprasGov, que pode estar incompleto).
-- Nao ha percentual: nao existe denominador confiavel.
{{ config(materialized = 'view' if var('test_mode', false) else 'table') }}

with compras_por_origem as (
    select
        portal_slug,
        count(*) filter (where origem_dado = 'api_pncp') as total_compras_api_pncp,
        count(*) filter (where origem_dado = 'repositorio_comprasgov') as total_compras_repositorio_comprasgov,
        max(data_publicacao_pncp) filter (where origem_dado = 'repositorio_comprasgov') as ultima_publicacao_repositorio_comprasgov
    from {{ ref('fct_pncp_compras') }}
    group by portal_slug
)

select
    p.portal_slug,
    case
        when coalesce(trim(p.base_host), '') <> '' then 'portal_proprio'
        when coalesce(c.total_compras_api_pncp, 0) > 0 then 'pncp_completo'
        else 'somente_comprasgov'
    end as cobertura_compras,
    coalesce(c.total_compras_api_pncp, 0) as total_compras_api_pncp,
    coalesce(c.total_compras_repositorio_comprasgov, 0) as total_compras_repositorio_comprasgov,
    c.ultima_publicacao_repositorio_comprasgov
from {{ ref('seed_portais') }} p
left join compras_por_origem c
    on c.portal_slug = p.portal_slug
