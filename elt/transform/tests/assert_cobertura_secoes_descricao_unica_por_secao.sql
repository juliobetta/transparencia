-- A descricao do que a secao cobre e repetida em cada linha do seed; linhas da mesma secao nao podem divergir.
select secao
from {{ ref('seed_cobertura_secoes') }}
group by secao
having count(distinct descricao_secao) > 1
