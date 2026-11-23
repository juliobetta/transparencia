with divida as (
    select * from {{ ref('stg_siconfi__rgf_divida') }}
),

portais as (
    select portal_slug, cod_ibge from {{ ref('dim_portais') }}
),

-- O Anexo 02 vence; o Anexo 06 (simplificado) só preenche a conta que o Anexo 02 não trouxe no período.
priorizada as (
    select distinct on (d.portal_slug, d.ano, d.periodicidade, d.periodo, d.conta_divida)
        d.portal_slug,
        d.ano,
        d.periodicidade,
        d.periodo,
        d.origem_anexo,
        d.conta_divida,
        d.valor
    from divida d
    inner join portais p
        on p.portal_slug = d.portal_slug
        and p.cod_ibge = d.cod_ibge
    order by d.portal_slug, d.ano, d.periodicidade, d.periodo, d.conta_divida, (d.origem_anexo = 'divida_consolidada') desc, d.data_extracao desc
),

por_periodo as (
    select
        portal_slug,
        ano,
        periodicidade,
        periodo,
        max(origem_anexo) filter (where conta_divida = 'divida_consolidada_liquida') as origem_anexo,
        max(valor) filter (where conta_divida = 'divida_consolidada') as divida_consolidada,
        max(valor) filter (where conta_divida = 'deducoes_divida_consolidada') as deducoes_divida_consolidada,
        max(valor) filter (where conta_divida = 'divida_consolidada_liquida') as divida_consolidada_liquida,
        max(valor) filter (where conta_divida = 'receita_corrente_liquida_ajustada_endividamento') as receita_corrente_liquida_ajustada,
        max(valor) filter (where conta_divida = 'percentual_divida_liquida_siconfi') as percentual_divida_liquida_siconfi,
        max(valor) filter (where conta_divida = 'limite_divida_siconfi') as limite_divida_siconfi,
        max(valor) filter (where conta_divida = 'limite_alerta_divida_siconfi') as limite_alerta_divida_siconfi
    from priorizada
    group by portal_slug, ano, periodicidade, periodo
    having max(valor) filter (where conta_divida = 'divida_consolidada_liquida') is not null
),

com_parametros as (
    select
        d.*,
        limite.valor_num as limite_percentual_receita,
        alerta.valor_num as alerta_percentual_do_limite,
        variacao.valor_num as variacao_maxima_receita_percentual,
        tolerancia.valor_num as tolerancia_limite_siconfi_percentual
    from por_periodo d
    left join {{ ref('seed_constantes_fiscais') }} limite
        on limite.dominio = 'divida'
        and limite.chave = 'lrf_limite_divida_consolidada_liquida_municipio'
        and d.ano between coalesce(limite.ano_inicio, d.ano) and limite.ano_fim
    left join {{ ref('seed_constantes_fiscais') }} alerta
        on alerta.dominio = 'divida'
        and alerta.chave = 'lrf_alerta_divida_percentual_do_limite'
        and d.ano between coalesce(alerta.ano_inicio, d.ano) and alerta.ano_fim
    left join {{ ref('seed_constantes_fiscais') }} variacao
        on variacao.dominio = 'qualidade_dado'
        and variacao.chave = 'variacao_maxima_receita_vizinhos_percentual'
        and d.ano between coalesce(variacao.ano_inicio, d.ano) and variacao.ano_fim
    left join {{ ref('seed_constantes_fiscais') }} tolerancia
        on tolerancia.dominio = 'qualidade_dado'
        and tolerancia.chave = 'tolerancia_limite_siconfi_percentual'
        and d.ano between coalesce(tolerancia.ano_inicio, d.ano) and tolerancia.ano_fim
),

com_conferencia as (
    select
        *,
        receita_corrente_liquida_ajustada * limite_percentual_receita / 100 as limite_divida_reais,
        {{ receita_destoa_dos_vizinhos('receita_corrente_liquida_ajustada', 'variacao_maxima_receita_percentual') }} as receita_destoa_dos_vizinhos
    from com_parametros
),

com_motivo as (
    select
        *,
        -- Limite em reais do Siconfi só confere o limite legal; zero ou fora da tolerância é dado a conferir.
        coalesce(
            limite_divida_siconfi = 0
            or abs(limite_divida_siconfi / nullif(receita_corrente_liquida_ajustada, 0) * 100 / nullif(limite_percentual_receita, 0) - 1) * 100 > tolerancia_limite_siconfi_percentual,
            false
        ) as limite_siconfi_destoa,
        receita_corrente_liquida_ajustada is null or receita_corrente_liquida_ajustada <= 0 as receita_ausente
    from com_conferencia
),

classificada as (
    select
        *,
        -- Com dívida líquida negativa a tela não mostra percentual nem barra, então receita ausente e limite do Siconfi fora
        -- da tolerância não entram no que aparece; só a receita que foge dos vizinhos mina o dado inteiro e continua a conferir.
        case
            when receita_destoa_dos_vizinhos then 'receita_destoa_dos_vizinhos'
            when divida_consolidada_liquida < 0 then null
            when receita_ausente then 'receita_ausente'
            when limite_siconfi_destoa then 'limite_siconfi_destoa'
        end as motivo_dado_a_conferir,
        case
            when divida_consolidada_liquida >= 0 and limite_divida_reais > 0 then divida_consolidada_liquida / limite_divida_reais * 100
        end as percentual_do_limite
    from com_motivo
)

select
    {{ dbt_utils.generate_surrogate_key(['portal_slug', 'ano', 'periodicidade', 'periodo']) }} as divida_rgf_metricas_id,
    portal_slug,
    ano,
    periodicidade,
    periodo,
    origem_anexo,
    divida_consolidada,
    deducoes_divida_consolidada,
    divida_consolidada_liquida,
    receita_corrente_liquida_ajustada,
    percentual_divida_liquida_siconfi,
    case
        when receita_corrente_liquida_ajustada > 0 then divida_consolidada_liquida / receita_corrente_liquida_ajustada * 100
    end as percentual_divida_liquida_receita,
    limite_divida_siconfi,
    limite_alerta_divida_siconfi,
    limite_percentual_receita,
    alerta_percentual_do_limite,
    limite_divida_reais,
    percentual_do_limite,
    motivo_dado_a_conferir,
    case
        when limite_percentual_receita is null or alerta_percentual_do_limite is null then 'sem_limite_cadastrado'
        when motivo_dado_a_conferir is not null then 'dado_a_conferir'
        when divida_consolidada_liquida < 0 then 'divida_liquida_negativa'
        when divida_consolidada_liquida > limite_divida_reais then 'acima_do_limite'
        when percentual_do_limite > alerta_percentual_do_limite then 'perto_do_limite'
        else 'abaixo_do_alerta'
    end as status_divida
from classificada
