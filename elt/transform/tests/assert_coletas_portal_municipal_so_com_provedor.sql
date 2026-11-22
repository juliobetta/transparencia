-- A fonte portal_municipal existe no catalogo de coletas so para portal com provedor municipal (base_host preenchido).
select p.portal_slug
from {{ ref('dim_portais') }} p
left join {{ ref('fct_coletas_por_fonte') }} c
    on c.portal_slug = p.portal_slug
    and c.fonte = 'portal_municipal'
where (nullif(trim(p.base_host), '') is null and c.portal_slug is not null)
    or (nullif(trim(p.base_host), '') is not null and c.portal_slug is null)
