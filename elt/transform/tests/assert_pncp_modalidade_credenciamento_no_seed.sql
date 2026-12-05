-- O alerta de deságio exclui credenciamento pelo código; o id 12 do PNCP precisa mapear para ele.
select 1 as falta
where not exists (
    select 1
    from {{ ref('seed_pncp_modalidades') }}
    where modalidade_id = 12
      and modalidade = 'credenciamento'
)
