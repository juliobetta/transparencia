{{ config(severity='warn') }}

-- Id de modalidade que o PNCP devolveu e o seed não conhece: a compra fica `nao_informada` e sai dos alertas de deságio.
select
    compras.modalidade_id,
    count(*) as quantidade_compras
from {{ ref('stg_pncp__compras') }} as compras
left join {{ ref('seed_pncp_modalidades') }} as modalidades
    on modalidades.modalidade_id = compras.modalidade_id
where compras.modalidade_id is not null
  and modalidades.modalidade_id is null
group by compras.modalidade_id
