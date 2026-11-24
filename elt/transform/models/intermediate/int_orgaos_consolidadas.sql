-- União dos seeds de órgãos por município (prefeitura, fundos, institutos). É o único lugar que lista um seed por
-- cidade: cada seed já traz o seu portal_slug, e os modelos de cima consomem só esta consolidação.
{{ config(materialized='ephemeral') }}

select portal_slug, empresa_id::text as empresa_id, nome, nullif(trim(cnpj), '') as cnpj
from {{ ref('seed_porciuncula_prefeitura_orgaos') }}

union all

select portal_slug, empresa_id::text as empresa_id, nome, nullif(trim(cnpj), '') as cnpj
from {{ ref('seed_natividade_prefeitura_orgaos') }}
