with source as (
    select * from {{ source('raw_farmacia_sus', 'municipios_por_sistema') }}
)

select
    trim(codigo_uf) as codigo_uf,
    trim(codigo_ibge6) as codigo_ibge6,
    lower(trim(sigla_sistema_origem)) as sigla_sistema_origem,
    nullif(trim(data_coleta), '')::timestamptz as data_hora_coleta,
    left(nullif(trim(data_coleta), ''), 10)::date as data_coleta
from source
where nullif(trim(data_coleta), '') is not null
