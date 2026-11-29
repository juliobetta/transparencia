-- Periodos do RGF marcados dado_a_conferir (somente leitura): um por linha, para o Julio classificar cada um
-- (erro_da_fonte, variacao_real ou indeterminado) no arquivo de classificacoes da onda.
-- Parametro :portais = slugs separados por virgula; vazio = todas as cidades.
-- periodo_recente: o ano esta entre o ano de referencia da cidade (ultimo ano com RGF) e os anteriores ate completar
-- `anos_recentes_que_bloqueiam`; so periodo recente bloqueia a cidade, o antigo fica oculto na tela com o motivo.
with portais as (
    select portal_slug
    from analytics.dim_portais
    where :portais = '' or portal_slug = any(string_to_array(:portais, ','))
),
marcados as (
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
)
select
    m.portal_slug,
    m.dominio,
    m.ano,
    m.periodicidade,
    m.periodo,
    m.motivo,
    coalesce(m.ano >= q.ano_recente_inicial, true) as periodo_recente
from marcados m
left join analytics.fct_qualidade_por_cidade q
    on q.portal_slug = m.portal_slug
order by m.portal_slug, m.dominio, m.ano, m.periodicidade, m.periodo
