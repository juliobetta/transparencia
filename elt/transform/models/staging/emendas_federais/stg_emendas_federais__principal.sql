-- Staging: arquivo principal de emendas federais, só localidade no município. Valores nulos ficam nulos (não informado).

with source as (
    select * from {{ source('raw_emendas_federais', 'principal') }}
)

select
    portal_slug,
    ordem_linha::integer as ordem_linha,
    nullif(trim(codigo_emenda), '') as codigo_emenda,
    trim(codigo_emenda) ~ '^[0-9]{12}$' as codigo_emenda_identificado,
    case when trim(ano_emenda) ~ '^[0-9]{4}$' then trim(ano_emenda)::integer end as ano_emenda,
    case
        when {{ target.schema }}.unaccent(lower(tipo_emenda)) like '%finalidade definida%' then 'individual_finalidade_definida'
        when {{ target.schema }}.unaccent(lower(tipo_emenda)) like '%transferencias especiais%' then 'transferencia_especial'
        when {{ target.schema }}.unaccent(lower(tipo_emenda)) like '%comissao%' then 'comissao'
        when {{ target.schema }}.unaccent(lower(tipo_emenda)) like '%relator%' then 'relator'
        when {{ target.schema }}.unaccent(lower(tipo_emenda)) like '%bancada%' then 'bancada'
        else 'nao_informado'
    end as tipo_emenda,
    -- "Sem informação" é a ausência de autor na fonte: fica nulo, nunca vira nome.
    case
        when {{ target.schema }}.unaccent(lower(trim(nome_autor))) in ('', 'sem informacao') then null
        else trim(nome_autor)
    end as nome_autor_emenda,
    case when trim(codigo_funcao) ~ '^[0-9]{2}$' then trim(codigo_funcao) end as codigo_funcao,
    case when trim(codigo_funcao) ~ '^[0-9]{2}$' then nullif(trim(nome_funcao), '') end as nome_funcao,
    -- Finalidade registrada pela União para a emenda (subfunção, programa e ação orçamentária).
    nullif(trim(nome_subfuncao), '') as nome_subfuncao,
    nullif(trim(nome_programa), '') as nome_programa,
    nullif(trim(nome_acao), '') as nome_acao,
    case when trim(valor_empenhado) ~ '^-?[0-9]+(,[0-9]+)?$' then replace(trim(valor_empenhado), ',', '.')::numeric(15, 2) end as empenhado_emenda,
    case when trim(valor_liquidado) ~ '^-?[0-9]+(,[0-9]+)?$' then replace(trim(valor_liquidado), ',', '.')::numeric(15, 2) end as liquidado_emenda,
    case when trim(valor_pago) ~ '^-?[0-9]+(,[0-9]+)?$' then replace(trim(valor_pago), ',', '.')::numeric(15, 2) end as pago_emenda,
    data_arquivo::date as data_arquivo
from source
