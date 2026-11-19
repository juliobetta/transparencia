-- Fato: quantos municípios da UF têm estoque na base da farmácia SUS, por sistema de origem (coleta mais recente da UF).
-- Dado por código IBGE da UF, sem portal_slug: vem da coleta estadual leve, que não cadastra municípios.
-- `total_municipios_no_sistema` conta os municipios de cada linha, inclusive `sem_estoque` (API sem registro) e
-- `sistema_nao_informado` (estoque sem sigla); `sem_estoque` nao significa descumprimento.
{{ config(
    materialized = 'view' if var('test_mode', false) else 'table'
) }}

with coleta_mais_recente as (
    select
        codigo_uf,
        max(data_hora_coleta) as data_hora_coleta
    from {{ ref('stg_farmacia_sus__municipios_por_sistema') }}
    group by codigo_uf
),

coleta as (
    select
        municipios.codigo_uf,
        municipios.codigo_ibge6,
        municipios.sigla_sistema_origem,
        municipios.data_coleta
    from {{ ref('stg_farmacia_sus__municipios_por_sistema') }} as municipios
    inner join coleta_mais_recente
        on municipios.codigo_uf = coleta_mais_recente.codigo_uf
        and municipios.data_hora_coleta = coleta_mais_recente.data_hora_coleta
),

total_uf as (
    select
        codigo_uf,
        count(distinct codigo_ibge6)::integer as total_municipios_uf
    from coleta
    group by codigo_uf
)

select
    coleta.codigo_uf,
    coleta.sigla_sistema_origem,
    max(coleta.data_coleta) as data_coleta,
    count(distinct coleta.codigo_ibge6)::integer as total_municipios_no_sistema,
    total_uf.total_municipios_uf
from coleta
inner join total_uf
    on coleta.codigo_uf = total_uf.codigo_uf
group by coleta.codigo_uf, coleta.sigla_sistema_origem, total_uf.total_municipios_uf
