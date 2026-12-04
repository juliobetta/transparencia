-- Staging: parcerias ligadas a emendas (objeto do repasse). Valor da parceria não é o recebido nem se soma a ele.

with source as (
    select * from {{ source('raw_emendas_federais', 'parcerias') }}
)

select
    portal_slug,
    ordem_linha::integer as ordem_linha,
    nullif(trim(codigo_emenda), '') as codigo_emenda,
    trim(codigo_emenda) ~ '^[0-9]{12}$' as codigo_emenda_identificado,
    nullif(trim(codigo_parceria), '') as codigo_parceria,
    nullif(trim(beneficiario), '') as beneficiario,
    case when regexp_replace(trim(cnpj_beneficiario), '[^0-9]', '', 'g') ~ '^[0-9]{14}$' then regexp_replace(trim(cnpj_beneficiario), '[^0-9]', '', 'g') end as cnpj_beneficiario,
    nullif(trim(objeto), '') as objeto_parceria,
    case when trim(inicio_execucao) ~ '^[0-9]{2}/[0-9]{2}/[0-9]{4}$' then to_date(trim(inicio_execucao), 'DD/MM/YYYY') end as inicio_execucao,
    case when trim(fim_execucao) ~ '^[0-9]{2}/[0-9]{2}/[0-9]{4}$' then to_date(trim(fim_execucao), 'DD/MM/YYYY') end as fim_execucao,
    case when trim(valor_parceria) ~ '^-?[0-9]+(,[0-9]+)?$' then replace(trim(valor_parceria), ',', '.')::numeric(15, 2) end as valor_parceria,
    data_arquivo::date as data_arquivo
from source
