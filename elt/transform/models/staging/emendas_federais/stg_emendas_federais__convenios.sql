-- Staging: convênios ligados a emendas (objeto do repasse). Valor do convênio não é o recebido nem se soma a ele.

with source as (
    select * from {{ source('raw_emendas_federais', 'convenios') }}
)

select
    portal_slug,
    ordem_linha::integer as ordem_linha,
    nullif(trim(codigo_emenda), '') as codigo_emenda,
    trim(codigo_emenda) ~ '^[0-9]{12}$' as codigo_emenda_identificado,
    nullif(trim(numero_convenio), '') as numero_convenio,
    -- Nome com CPF é pessoa física: nunca sai do banco.
    case
        when trim(convenente) ~ '([0-9]{3}\.?[0-9]{3}\.?[0-9]{3}-?[0-9]{2}|\*{3}\.?[0-9]{3}\.?[0-9]{3}-?\*{2})' then null
        else nullif(trim(convenente), '')
    end as convenente,
    nullif(trim(objeto), '') as objeto_convenio,
    case when trim(data_publicacao) ~ '^[0-9]{2}/[0-9]{2}/[0-9]{4}$' then to_date(trim(data_publicacao), 'DD/MM/YYYY') end as data_publicacao,
    case when trim(valor_convenio) ~ '^-?[0-9]+(,[0-9]+)?$' then replace(trim(valor_convenio), ',', '.')::numeric(15, 2) end as valor_convenio,
    data_arquivo::date as data_arquivo
from source
