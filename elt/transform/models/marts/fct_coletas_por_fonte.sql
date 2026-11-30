-- Fato: ultima coleta com sucesso de cada fonte do catalogo (seed_fontes_coleta) por portal.
-- ultima_coleta_total_linhas: linhas da ultima carga (0 = a fonte respondeu sem registros; nulo = sem registro).
-- ultima_falha_em / ultimo_erro_codigo: ultima tentativa com falha; nunca sobrescreve a ultima coleta com sucesso.
-- periodo_mais_recente_fim / granularidade_periodo: fim do periodo mais recente que o proprio mart da fonte publicou
-- (siconfi_msc, siconfi_rgf, farmacia_sus, siops, siope, saude_rede, saude_producao, emendas_federais, pncp, tce_estadual);
-- nulo nas demais fontes (ex.: obrasgov, sem data de referencia propria), nunca presumido.
-- Toda fonte do catalogo aparece para todo portal onde se aplica (aplica_a; a fonte municipal nao existe em portal sem provedor): sem registro de coleta, nunca e presumida atualizada.
{{ config(
    materialized = 'view' if var('test_mode', false) else 'table'
) }}

with coletas_numeradas as (
    select
        portal_slug,
        fonte,
        coletado_em,
        total_linhas,
        row_number() over (partition by portal_slug, fonte order by coletado_em desc) as posicao_coleta,
        count(*) over (partition by portal_slug, fonte) as total_coletas
    from {{ ref('stg_coletas__registro_coletas') }}
    where resultado = 'sucesso'
),

ultimas_coletas as (
    select
        portal_slug,
        fonte,
        coletado_em as ultima_coleta_em,
        total_linhas as ultima_coleta_total_linhas,
        total_coletas
    from coletas_numeradas
    where posicao_coleta = 1
),

ultimas_falhas as (
    select
        portal_slug,
        fonte,
        coletado_em as ultima_falha_em,
        erro_codigo as ultimo_erro_codigo
    from (
        select
            portal_slug,
            fonte,
            coletado_em,
            erro_codigo,
            row_number() over (partition by portal_slug, fonte order by coletado_em desc) as posicao_falha
        from {{ ref('stg_coletas__registro_coletas') }}
        where resultado = 'falha'
    ) falhas_numeradas
    where posicao_falha = 1
),

periodos_candidatos as (
    select
        portal_slug,
        'siconfi_msc' as fonte,
        (make_date(ano::int, mes_referencia::int, 1) + interval '1 month - 1 day')::date as periodo_fim,
        'mes' as granularidade_periodo
    from {{ ref('fct_saldo_caixa_siconfi') }}
    where mes_referencia::int between 1 and 12

    union all

    select
        portal_slug,
        'siconfi_rgf' as fonte,
        (make_date(ano, periodo * case periodicidade when 'quadrimestral' then 4 else 6 end, 1) + interval '1 month - 1 day')::date as periodo_fim,
        case periodicidade when 'quadrimestral' then 'quadrimestre' else 'semestre' end as granularidade_periodo
    from {{ ref('fct_pessoal_rgf_metricas') }}
    where (periodicidade = 'quadrimestral' and periodo between 1 and 3)
        or (periodicidade = 'semestral' and periodo between 1 and 2)

    union all

    select
        portal_slug,
        'farmacia_sus' as fonte,
        data_posicao_mais_recente as periodo_fim,
        'dia' as granularidade_periodo
    from {{ ref('fct_farmacia_estoque') }}
    where data_posicao_mais_recente is not null

    union all

    select
        portal_slug,
        'siops' as fonte,
        (make_date(ano, periodo * 2, 1) + interval '1 month - 1 day')::date as periodo_fim,
        'bimestre' as granularidade_periodo
    from {{ ref('stg_siops__indicadores') }}
    where periodo between 1 and 6

    union all

    select
        portal_slug,
        'siope' as fonte,
        (make_date(ano, periodo * 2, 1) + interval '1 month - 1 day')::date as periodo_fim,
        'bimestre' as granularidade_periodo
    from {{ ref('fct_educacao_siope_metricas') }}
    where periodo between 1 and 6

    union all

    select
        portal_slug,
        'saude_rede' as fonte,
        (make_date(competencia / 100, competencia % 100, 1) + interval '1 month - 1 day')::date as periodo_fim,
        'mes' as granularidade_periodo
    from (
        select portal_slug, least(competencia_leitos, competencia_profissionais) as competencia
        from {{ ref('fct_saude_rede_por_mil_moradores_metricas') }}
    ) competencias_rede
    where competencia % 100 between 1 and 12

    union all

    select
        portal_slug,
        'saude_producao' as fonte,
        (make_date(competencia / 100, competencia % 100, 1) + interval '1 month - 1 day')::date as periodo_fim,
        'mes' as granularidade_periodo
    from (
        select portal_slug, least(ultima_competencia_ambulatorial, ultima_competencia_internacoes) as competencia
        from {{ ref('fct_saude_producao_sus_metricas') }}
    ) competencias_producao
    where competencia % 100 between 1 and 12

    union all

    select
        portal_slug,
        'emendas_federais' as fonte,
        data_arquivo as periodo_fim,
        'dia' as granularidade_periodo
    from {{ ref('fct_emendas_federais') }}
    where data_arquivo is not null

    union all

    select
        portal_slug,
        'pncp' as fonte,
        data_publicacao_pncp as periodo_fim,
        'dia' as granularidade_periodo
    from {{ ref('fct_pncp_compras') }}
    where data_publicacao_pncp is not null

    union all

    select
        portal_slug,
        'tce_estadual' as fonte,
        data_assinatura_contrato as periodo_fim,
        'dia' as granularidade_periodo
    from {{ ref('fct_tcerj_contratos') }}
    where data_assinatura_contrato is not null
),

periodos_publicados as (
    select
        portal_slug,
        fonte,
        periodo_fim as periodo_mais_recente_fim,
        granularidade_periodo
    from (
        select
            portal_slug,
            fonte,
            periodo_fim,
            granularidade_periodo,
            row_number() over (partition by portal_slug, fonte order by periodo_fim desc, granularidade_periodo) as posicao_periodo
        from periodos_candidatos
        where periodo_fim is not null
    ) periodos_numerados
    where posicao_periodo = 1
)

select
    {{ dbt_utils.generate_surrogate_key(['p.portal_slug', 'f.fonte']) }} as id_registro,
    p.portal_slug,
    f.fonte,
    f.frequencia_esperada,
    -- A dívida só entra na descrição quando o portal tem dívida publicada (nunca promete o que a tela não mostra).
    case
        when exists (select 1 from {{ ref('fct_divida_rgf_metricas') }} divida where divida.portal_slug = p.portal_slug)
            then coalesce(f.descricao_dados_com_divida, f.descricao_dados)
        else f.descricao_dados
    end as descricao_dados,
    f.tolerancia_dias,
    f.nome_fonte,
    f.url_fonte,
    f.esfera_fonte,
    case
        when f.monitoramento = 'nao_monitorado' then 'nao_monitorado'
        when c.ultima_coleta_em is null then 'sem_registro'
        else 'monitorado'
    end as situacao_monitoramento,
    c.ultima_coleta_em,
    c.ultima_coleta_total_linhas,
    coalesce(c.total_coletas, 0)::integer as total_coletas,
    u.ultima_falha_em,
    u.ultimo_erro_codigo,
    d.periodo_mais_recente_fim,
    d.granularidade_periodo,
    f.defasagem_publicacao_dias,
    -- O periodo mais recente ainda e o esperado hoje: o proximo periodo (fim + duracao em meses) so vence apos a
    -- defasagem de publicacao (ou a tolerancia, quando o catalogo nao informa a defasagem). Periodo que termina no ano
    -- corrente tambem conta como no prazo. Granularidade sem duracao (dia, mes) so passa pela regra do ano corrente.
    coalesce(
        current_date <= (
            d.periodo_mais_recente_fim
            + make_interval(months => case d.granularidade_periodo when 'bimestre' then 2 when 'quadrimestre' then 4 when 'semestre' then 6 end)
        )::date + coalesce(f.defasagem_publicacao_dias, f.tolerancia_dias)
        or extract(year from d.periodo_mais_recente_fim) = extract(year from current_date),
        false
    ) as periodo_no_prazo
from {{ ref('dim_portais') }} p
cross join {{ ref('seed_fontes_coleta') }} f
left join ultimas_coletas c
    on c.portal_slug = p.portal_slug
    and c.fonte = f.fonte
left join ultimas_falhas u
    on u.portal_slug = p.portal_slug
    and u.fonte = f.fonte
left join periodos_publicados d
    on d.portal_slug = p.portal_slug
    and d.fonte = f.fonte
where f.aplica_a = 'todos'
    or (f.aplica_a = 'portal_com_provedor_municipal' and nullif(trim(p.base_host), '') is not null)
