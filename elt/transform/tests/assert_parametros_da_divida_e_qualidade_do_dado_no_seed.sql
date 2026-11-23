-- Sem estes parâmetros o mart da dívida e o do gasto com pessoal não têm régua: a dívida ficaria sem limite e toda receita viraria dado a conferir.
with exigidos as (
    select *
    from (
        values
            ('divida', 'lrf_limite_divida_consolidada_liquida_municipio'),
            ('divida', 'lrf_alerta_divida_percentual_do_limite'),
            ('qualidade_dado', 'variacao_maxima_receita_vizinhos_percentual'),
            ('qualidade_dado', 'tolerancia_limite_siconfi_percentual')
    ) as t (dominio, chave)
)

select
    exigidos.dominio,
    exigidos.chave
from exigidos
left join {{ ref('seed_constantes_fiscais') }} parametro
    on parametro.dominio = exigidos.dominio
    and parametro.chave = exigidos.chave
    and parametro.valor_num > 0
    and parametro.ano_fim >= extract(year from current_date)
group by exigidos.dominio, exigidos.chave
having count(parametro.chave) = 0
