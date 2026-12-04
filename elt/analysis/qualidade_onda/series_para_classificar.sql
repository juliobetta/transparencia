-- Series do RGF (pessoal e divida) das cidades da onda, com os valores que sustentam a proposta de classificacao dos
-- periodos marcados dado_a_conferir (somente leitura). Parametro :portais = slugs separados por virgula; vazio = todas.
with portais as (
    select portal_slug
    from analytics.dim_portais
    where :portais = '' or portal_slug = any(string_to_array(:portais, ','))
)
select
    portal_slug,
    'pessoal' as dominio,
    ano,
    periodicidade,
    periodo,
    receita_corrente_liquida_ajustada as receita_corrente_liquida,
    despesa_pessoal_12_meses as valor_base,
    percentual_despesa_pessoal as percentual,
    null::numeric as percentual_siconfi,
    null::numeric as desvio_limite_siconfi_percentual,
    motivo_dado_a_conferir as motivos
from analytics.fct_pessoal_rgf_metricas
where portal_slug in (select portal_slug from portais)
union all
select
    portal_slug,
    'divida' as dominio,
    ano,
    periodicidade,
    periodo,
    max(receita_corrente_liquida_ajustada) as receita_corrente_liquida,
    max(divida_consolidada_liquida) as valor_base,
    max(percentual_divida_liquida_receita) as percentual,
    max(percentual_divida_liquida_siconfi) as percentual_siconfi,
    max(abs(limite_divida_siconfi / nullif(receita_corrente_liquida_ajustada, 0) * 100 / nullif(limite_percentual_receita, 0) - 1) * 100)
        as desvio_limite_siconfi_percentual,
    string_agg(distinct motivo_dado_a_conferir, '; ' order by motivo_dado_a_conferir) as motivos
from analytics.fct_divida_rgf_metricas
where portal_slug in (select portal_slug from portais)
group by portal_slug, ano, periodicidade, periodo
order by portal_slug, dominio, periodicidade, ano, periodo
