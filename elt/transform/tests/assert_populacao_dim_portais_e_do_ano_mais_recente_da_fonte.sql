-- dim_portais traz, de cada cidade, o ano mais recente com população positiva e o valor desse mesmo ano,
-- sem cruzar cidades; cidade sem população válida na fonte fica sem o par de colunas.
-- Escrito por outro caminho que o modelo (max por cidade + junção na linha) para pegar regra errada, não só divergência.
with ano_mais_recente as (
    select portal_slug, max(ano) as ano
    from {{ ref('stg_saude_rede__populacao_residente') }}
    where total_populacao > 0
    group by portal_slug
),

esperado as (
    select r.portal_slug, r.ano, s.total_populacao
    from ano_mais_recente r
    inner join {{ ref('stg_saude_rede__populacao_residente') }} s
        on r.portal_slug = s.portal_slug and r.ano = s.ano
)

select p.portal_slug
from {{ ref('dim_portais') }} p
left join esperado e on p.portal_slug = e.portal_slug
where p.populacao_residente is distinct from e.total_populacao
   or p.ano_populacao_referencia is distinct from e.ano
