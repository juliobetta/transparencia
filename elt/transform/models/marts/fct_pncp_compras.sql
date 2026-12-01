-- Fato: compras que a Prefeitura publica no PNCP. Dado declarado pelo municipio, nunca somado ao TCE-RJ.
-- Grao: (portal_slug, numero_controle_pncp). O raw ja guarda um registro por numero de controle; a deduplicacao e so defensiva.
-- modalidade e situacao_compra sao codigos lowercase snake_case; a tela traduz para o rotulo.
{{ config(
    materialized = 'view' if var('test_mode', false) else 'table',
    indexes = [
        {'columns': ['portal_slug','ano']}
    ]
) }}

with base as (
    select
        *,
        row_number() over (
            partition by portal_slug, numero_controle_pncp
            order by data_publicacao_pncp desc nulls last, sequencial_compra desc nulls last
        ) as posicao_no_grao
    from {{ ref('stg_pncp__compras') }}
    where portal_slug is not null
        and numero_controle_pncp is not null
        and ano_compra >= 2021
)

select
    portal_slug,
    numero_controle_pncp,
    origem_dado,
    ano_compra as ano,
    numero_compra,
    processo,
    objeto_compra as objeto,
    link_sistema_origem,
    -- a modalidade vem do id do PNCP; o nome da coleta antiga (criterio de julgamento do item) nao e confiavel
    coalesce(modalidade_codigo, 'nao_informada') as modalidade,
    coalesce({{ codigo_snake_case('situacao_compra_nome') }}, 'nao_informada') as situacao_compra,
    data_publicacao_pncp,
    data_abertura_proposta,
    valor_total_estimado,
    valor_total_homologado,
    -- nulo quando a coleta antiga nao gravou o srp: desconhecido nao e "nao"
    case
        when lower(trim(srp)) in ('true', 't', 'sim', 's', '1') then true
        when lower(trim(srp)) in ('false', 'f', 'nao', 'n', '0') then false
    end as registro_de_precos,
    razao_social_orgao,
    nome_unidade_orgao,
    data_atualizacao_global
from base
where posicao_no_grao = 1
