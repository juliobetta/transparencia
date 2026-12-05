-- Staging: planos de trabalho das transferências especiais. Plano IMPEDIDO repete o valor de outro plano e não é dinheiro a mais.

with source as (
    select * from {{ source('raw_emendas_federais', 'plano_transferencia_especial') }}
)

select
    portal_slug,
    ordem_linha::integer as ordem_linha,
    nullif(trim(codigo_emenda), '') as codigo_emenda,
    trim(codigo_emenda) ~ '^[0-9]{12}$' as codigo_emenda_identificado,
    nullif(trim(plano_acao), '') as plano_acao,
    coalesce({{ codigo_snake_case('situacao_plano_acao') }}, 'nao_informada') as situacao_plano_acao,
    nullif(trim(detalhamento_objeto), '') as objeto_plano,
    case when trim(valor_plano) ~ '^-?[0-9]+(,[0-9]+)?$' then replace(trim(valor_plano), ',', '.')::numeric(15, 2) end as valor_plano,
    data_arquivo::date as data_arquivo
from source
