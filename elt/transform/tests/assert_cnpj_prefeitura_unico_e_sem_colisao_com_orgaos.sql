-- Contrato do cadastro: um CNPJ resolve um único tenant no PNCP (macro pncp_orgaos_por_cnpj).
-- Falha quando cnpj_prefeitura se repete entre portais, colide com a entidade de outro portal ou não traz empresa_padrao.
with prefeituras as (
    select portal_slug, empresa_padrao, regexp_replace(cnpj_prefeitura, '[^0-9]', '', 'g') as cnpj_clean
    from {{ ref('seed_portais') }}
    where nullif(trim(cnpj_prefeitura), '') is not null
),

entidades as (
    select portal_slug, regexp_replace(cnpj, '[^0-9]', '', 'g') as cnpj_clean
    from {{ ref('int_orgaos_consolidadas') }}
    where cnpj is not null
)

select p.portal_slug, p.cnpj_clean, 'repetido_entre_portais' as motivo
from prefeituras p
join prefeituras q on q.cnpj_clean = p.cnpj_clean and q.portal_slug <> p.portal_slug

union all

select p.portal_slug, p.cnpj_clean, 'colide_com_entidade_de_outro_portal' as motivo
from prefeituras p
join entidades e on e.cnpj_clean = p.cnpj_clean and e.portal_slug <> p.portal_slug

union all

select portal_slug, cnpj_clean, 'sem_empresa_padrao' as motivo
from prefeituras
where nullif(trim(empresa_padrao), '') is null

union all

select portal_slug, cnpj_clean, 'cnpj_sem_14_digitos' as motivo
from prefeituras
where length(cnpj_clean) <> 14
