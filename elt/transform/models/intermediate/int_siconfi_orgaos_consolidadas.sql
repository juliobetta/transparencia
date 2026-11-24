-- União dos seeds de vínculos SICONFI por município: único lugar que lista um seed por cidade.
{{ config(materialized='ephemeral') }}

select * from {{ ref('seed_porciuncula_prefeitura_siconfi_orgaos') }}

union all

select * from {{ ref('seed_natividade_prefeitura_siconfi_orgaos') }}
