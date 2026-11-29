-- A régua de publicação só funciona com o parâmetro do seed (quantos exercícios contam como recentes): sem ele,
-- fct_qualidade_por_cidade deixa ano_recente_inicial nulo e o relatório trataria todo ano como recente.
with parametro as (
    select valor_num
    from {{ ref('seed_constantes_fiscais') }}
    where dominio = 'qualidade_dado'
        and chave = 'anos_recentes_que_bloqueiam'
)

select 'parametro_ausente' as problema
where not exists (select 1 from parametro)
union all
select 'parametro_duplicado' as problema
from parametro
having count(*) > 1
union all
select 'valor_fora_de_1_a_10_anos' as problema
from parametro
where valor_num is null
    or valor_num < 1
    or valor_num > 10
    or valor_num <> floor(valor_num)
