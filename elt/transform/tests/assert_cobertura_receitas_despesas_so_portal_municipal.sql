-- Receitas e despesas vem so do portal da Prefeitura (nenhuma tela consome a MSC para elas):
-- a cobertura da secao liga so portal_municipal e, em portal sem provedor municipal, sai fonte_nao_configurada (lacuna da home).
select c.portal_slug, c.secao
from {{ ref('fct_cobertura_secao') }} c
inner join {{ ref('dim_portais') }} p on p.portal_slug = c.portal_slug
where c.secao in ('receitas', 'despesas')
    and (
        c.fontes <> array['portal_municipal']::text[]
        or (nullif(trim(p.base_host), '') is null and c.nivel_cobertura <> 'fonte_nao_configurada')
    )
