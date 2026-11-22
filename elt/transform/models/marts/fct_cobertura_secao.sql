-- Fato: nivel de cobertura de cada secao do portal (portal x secao), a partir das fontes ligadas em seed_cobertura_secoes.
-- O nivel de cada fonte nasce do frescor de fct_coletas_por_fonte; a farmacia usa tambem o status de fct_farmacia_estoque
-- para separar "municipio fora da base nacional" (sem_envio_base_federal) de estoque parado (defasada).
-- A secao e avaliada so pelas fontes configuradas e monitoradas: completa = tudo que esta ligado entregou, parcial = so parte.
-- Fonte nao cadastrada (fontes_nao_configuradas) e fonte sem registro de coleta por desenho (fontes_sem_monitoramento)
-- ficam fora da conta, nunca presumidas entregues nem ausentes; a tela as lista a parte.
-- aplica_a = portal_sem_provedor_municipal: a fonte so entra na secao de portal sem provedor municipal (base_host vazio);
-- aplica_a = portal_com_provedor_municipal: so entra na de portal com provedor (a propria fonte municipal).
-- Em contratos_licitacoes a secao tambem fica parcial quando os contratos do TCE vem de menos unidades gestoras que as
-- licitacoes em algum ano (fct_tcerj_completude): estimativa derivada, nao medida.
-- fonte_nao_configurada so aparece quando nada da secao pode ser avaliado ou nenhuma fonte avaliada chegou a coletar;
-- motivo_cobertura diz qual dos casos e. Datas em UTC, como as coletas.
{{ config(
    materialized = 'view' if var('test_mode', false) else 'table'
) }}

with hoje as (
    select (current_timestamp at time zone 'UTC')::date as data_referencia
),

farmacia_portal as (
    select distinct on (portal_slug)
        portal_slug,
        status_conformidade,
        data_posicao_mais_recente
    from {{ ref('fct_farmacia_estoque') }}
    order by portal_slug, status_conformidade, data_posicao_mais_recente desc nulls last
),

fontes_secao as (
    select
        p.portal_slug,
        s.secao,
        s.fonte,
        s.descricao_secao,
        s.estado_fonte,
        c.ultima_coleta_em,
        c.periodo_mais_recente_fim,
        c.granularidade_periodo,
        case
            when s.estado_fonte = 'nao_configurada' then 'fonte_nao_configurada'
            when c.situacao_monitoramento = 'nao_monitorado' then 'nao_monitorada'
            when c.ultima_falha_em is not null and c.ultima_coleta_em is null then 'fonte_indisponivel'
            when c.ultima_coleta_em is null then 'fonte_nao_configurada'
            -- Estoque anterior ainda visivel ou falha mais recente que a coleta vazia valem sobre sem_dado_na_fonte.
            when s.fonte = 'farmacia_sus' and c.ultima_coleta_total_linhas = 0
                and f.data_posicao_mais_recente is null
                and not coalesce(c.ultima_falha_em > c.ultima_coleta_em, false) then 'sem_dado_na_fonte'
            when s.fonte = 'farmacia_sus' and (f.portal_slug is null or f.status_conformidade = 'indisponivel') then 'fonte_indisponivel'
            when s.fonte = 'farmacia_sus' and f.status_conformidade = 'apagao' and f.data_posicao_mais_recente is null then 'sem_envio_base_federal'
            when s.fonte = 'farmacia_sus' and f.status_conformidade = 'apagao' then 'defasada'
            when c.tolerancia_dias is not null
                and hoje.data_referencia - (c.ultima_coleta_em at time zone 'UTC')::date > c.tolerancia_dias then 'defasada'
            when s.fonte <> 'farmacia_sus' and c.ultima_coleta_total_linhas = 0 then 'sem_dado_na_fonte'
            when c.periodo_mais_recente_fim is not null
                and c.defasagem_publicacao_dias is not null
                and hoje.data_referencia - c.periodo_mais_recente_fim > c.defasagem_publicacao_dias then 'defasada'
            else 'completa'
        end as nivel_fonte
    from {{ ref('dim_portais') }} p
    cross join {{ ref('seed_cobertura_secoes') }} s
    cross join hoje
    left join {{ ref('fct_coletas_por_fonte') }} c
        on c.portal_slug = p.portal_slug
        and c.fonte = s.fonte
    left join farmacia_portal f
        on f.portal_slug = p.portal_slug
        and s.fonte = 'farmacia_sus'
    where p.cod_ibge is not null
        -- Fonte nao aplicavel (portal com provedor municipal tem portal proprio) fica fora da secao, nao conta como ausente.
        and (
            s.aplica_a = 'todos'
            or (s.aplica_a = 'portal_sem_provedor_municipal' and nullif(trim(p.base_host), '') is null)
            or (s.aplica_a = 'portal_com_provedor_municipal' and nullif(trim(p.base_host), '') is not null)
        )
),

ultimo_periodo as (
    select distinct on (portal_slug, secao)
        portal_slug,
        secao,
        periodo_mais_recente_fim,
        granularidade_periodo
    from fontes_secao
    where periodo_mais_recente_fim is not null
        and nivel_fonte = 'completa'
    order by portal_slug, secao, periodo_mais_recente_fim desc, granularidade_periodo
),

resumo_secao as (
    select
        portal_slug,
        secao,
        max(descricao_secao) as descricao_secao,
        array_agg(fonte order by fonte) as fontes,
        jsonb_agg(jsonb_build_object('fonte', fonte, 'nivel', nivel_fonte) order by fonte) as niveis_fontes,
        count(*) filter (where estado_fonte = 'ativa' and nivel_fonte <> 'nao_monitorada')::integer as fontes_total,
        count(*) filter (where nivel_fonte = 'completa')::integer as fontes_entregues,
        count(*) filter (where nivel_fonte = 'fonte_indisponivel')::integer as fontes_indisponiveis,
        count(*) filter (where nivel_fonte = 'defasada')::integer as fontes_defasadas,
        count(*) filter (where nivel_fonte = 'sem_envio_base_federal')::integer as fontes_sem_envio_base_federal,
        count(*) filter (where nivel_fonte = 'sem_dado_na_fonte')::integer as fontes_sem_dado_na_fonte,
        coalesce(array_agg(fonte order by fonte) filter (where estado_fonte = 'nao_configurada'), array[]::text[]) as fontes_nao_configuradas,
        coalesce(array_agg(fonte order by fonte) filter (where nivel_fonte = 'nao_monitorada'), array[]::text[]) as fontes_sem_monitoramento,
        max(ultima_coleta_em) as ultima_coleta_em
    from fontes_secao
    group by portal_slug, secao
),

completude_contratos as (
    select
        portal_slug,
        bool_or(completude_parcial) as contratos_possivelmente_incompletos
    from {{ ref('fct_tcerj_completude') }}
    group by portal_slug
),

secao_classificada as (
    select
        r.*,
        case
            when r.fontes_total = 0 then 'fonte_nao_configurada'
            -- Contratos declarados por menos unidades gestoras que as licitacoes: estimativa, nao medida (fct_tcerj_completude).
            when r.fontes_entregues = r.fontes_total and r.secao = 'contratos_licitacoes' and 'tce_estadual' = any(r.fontes)
                and coalesce(cc.contratos_possivelmente_incompletos, false) then 'parcial'
            when r.fontes_entregues = r.fontes_total then 'completa'
            when r.fontes_entregues > 0 then 'parcial'
            when r.fontes_indisponiveis > 0 then 'fonte_indisponivel'
            when r.fontes_defasadas > 0 then 'defasada'
            when r.fontes_sem_envio_base_federal > 0 then 'sem_envio_base_federal'
            when r.fontes_sem_dado_na_fonte > 0 then 'sem_dado_na_fonte'
            else 'fonte_nao_configurada'
        end as nivel_cobertura
    from resumo_secao r
    left join completude_contratos cc on cc.portal_slug = r.portal_slug
)

select
    {{ dbt_utils.generate_surrogate_key(['r.portal_slug', 'r.secao']) }} as id_registro,
    r.portal_slug,
    r.secao,
    r.descricao_secao,
    r.fontes,
    r.niveis_fontes,
    r.fontes_total,
    r.fontes_entregues,
    r.nivel_cobertura,
    case
        when r.nivel_cobertura <> 'fonte_nao_configurada' then null
        when r.fontes_total > 0 then 'coleta_nunca_registrada'
        when cardinality(r.fontes_sem_monitoramento) > 0 then 'fonte_sem_monitoramento'
        else 'fonte_ainda_nao_cadastrada'
    end as motivo_cobertura,
    r.fontes_nao_configuradas,
    r.fontes_sem_monitoramento,
    r.ultima_coleta_em,
    u.periodo_mais_recente_fim,
    u.granularidade_periodo
from secao_classificada r
left join ultimo_periodo u
    on u.portal_slug = r.portal_slug
    and u.secao = r.secao
