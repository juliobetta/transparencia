-- Periodos do RGF marcados dado_a_conferir (somente leitura): um por linha, para o Julio classificar cada um
-- (erro_da_fonte, variacao_real ou indeterminado) no arquivo de classificacoes da onda.
-- Parametro :portais = slugs separados por virgula; vazio = todas as cidades.
with portais as (
    select portal_slug
    from analytics.dim_portais
    where :portais = '' or portal_slug = any(string_to_array(:portais, ','))
)
select portal_slug, 'pessoal' as dominio, ano, periodicidade, periodo, motivo_dado_a_conferir as motivo
from analytics.fct_pessoal_rgf_metricas
where portal_slug in (select portal_slug from portais)
    and qualidade_dado = 'dado_a_conferir'
union all
select
    portal_slug,
    'divida' as dominio,
    ano,
    periodicidade,
    periodo,
    string_agg(distinct motivo_dado_a_conferir, '; ' order by motivo_dado_a_conferir) as motivo
from analytics.fct_divida_rgf_metricas
where portal_slug in (select portal_slug from portais)
    and motivo_dado_a_conferir is not null
group by portal_slug, ano, periodicidade, periodo
order by portal_slug, dominio, ano, periodicidade, periodo
