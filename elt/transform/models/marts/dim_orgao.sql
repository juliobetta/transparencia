-- Dimensão: entidades municipais (prefeitura + fundos) por portal
-- Fonte: seeds dos portais municipais habilitados, consolidados em int_orgaos_consolidadas

select
    {{ dbt_utils.generate_surrogate_key(['portal_slug', 'empresa_id']) }} as orgao_id,
    portal_slug,
    empresa_id,
    nome as orgao_nome,
    cnpj
from {{ ref('int_orgaos_consolidadas') }}
