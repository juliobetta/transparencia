-- Staging: pagamentos de emendas federais por favorecido (PorFavorecido). O ano do pagamento vem de Ano/Mês, não do ano da emenda.

with source as (
    select * from {{ source('raw_emendas_federais', 'por_favorecido') }}
)

select
    portal_slug,
    ordem_linha::integer as ordem_linha,
    nullif(trim(codigo_emenda), '') as codigo_emenda,
    trim(codigo_emenda) ~ '^[0-9]{12}$' as codigo_emenda_identificado,
    case
        when {{ target.schema }}.unaccent(lower(tipo_emenda)) like '%finalidade definida%' then 'individual_finalidade_definida'
        when {{ target.schema }}.unaccent(lower(tipo_emenda)) like '%transferencias especiais%' then 'transferencia_especial'
        when {{ target.schema }}.unaccent(lower(tipo_emenda)) like '%comissao%' then 'comissao'
        when {{ target.schema }}.unaccent(lower(tipo_emenda)) like '%relator%' then 'relator'
        when {{ target.schema }}.unaccent(lower(tipo_emenda)) like '%bancada%' then 'bancada'
        else 'nao_informado'
    end as tipo_emenda,
    case when trim(ano_mes) ~ '^[0-9]{6}$' then left(trim(ano_mes), 4)::integer end as ano_pagamento,
    case when trim(ano_mes) ~ '^[0-9]{6}$' then (left(trim(ano_mes), 4) || '-' || right(trim(ano_mes), 2) || '-01')::date end as mes_pagamento,
    nullif(regexp_replace(codigo_favorecido, '[^0-9]', '', 'g'), '') as documento_favorecido,
    nullif(trim(favorecido), '') as favorecido,
    nullif(trim(natureza_juridica), '') as natureza_juridica,
    coalesce({{ codigo_snake_case('natureza_juridica') }}, 'nao_informada') as natureza_juridica_codigo,
    -- Ente público municipal: o município em si e seus fundos, autarquias e órgãos; o resto é fornecedor ou entidade privada.
    (
        {{ target.schema }}.unaccent(lower(trim(natureza_juridica))) = 'municipio'
        or {{ target.schema }}.unaccent(lower(natureza_juridica)) like '%municipal%'
    ) as favorecido_ente_municipal,
    {{ codigo_snake_case('tipo_favorecido') }} as tipo_favorecido,
    case when trim(valor_recebido) ~ '^-?[0-9]+(,[0-9]+)?$' then replace(trim(valor_recebido), ',', '.')::numeric(15, 2) end as recebido_favorecido,
    data_arquivo::date as data_arquivo
from source
