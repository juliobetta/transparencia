{{ config(materialized='view' if var('test_mode', false) else 'table') }}

with despesas_anuais_raw as (
    select
        d.portal_slug,
        d.ano,
        coalesce(nullif(trim(d.funcao_nome), ''), 'Sem Função') as funcao_nome,
        sum(d.empenhado_liquido) as valor_observado
    from {{ ref('fct_despesas') }} d
    where d.fonte = 'exercicio'
      and d.ano >= {{ var('ano_inicial_historico', 2021) }}
    group by d.portal_slug, d.ano, coalesce(nullif(trim(d.funcao_nome), ''), 'Sem Função')
),

despesas_anuais as (
    select
        portal_slug,
        ano,
        funcao_nome,
        valor_observado
    from (
        select
            portal_slug,
            ano,
            funcao_nome,
            valor_observado,
            max(ano) over (partition by portal_slug) as max_ano
        from despesas_anuais_raw
    ) sub
    where ano < max_ano
),

despesas_stats as (
    select
        portal_slug,
        funcao_nome,
        percentile_cont(0.25) within group (order by valor_observado) as q1,
        percentile_cont(0.50) within group (order by valor_observado) as mediana,
        percentile_cont(0.75) within group (order by valor_observado) as q3
    from despesas_anuais
    group by portal_slug, funcao_nome
),

despesas_anomalias as (
    select
        h.portal_slug,
        h.ano,
        'pico_despesa_homologa'::text as tipo_anomalia,
        lower(regexp_replace({{ target.schema }}.unaccent(trim(h.funcao_nome)), '[^a-zA-Z0-9]+', '_', 'g'))::text as dimensao_referencia,
        h.valor_observado::numeric,
        s.mediana::numeric as valor_esperado,
        case
            when s.mediana = 0 then 100.0
            else ((h.valor_observado - s.mediana) / s.mediana) * 100.0
        end::numeric as desvio_percentual,
        1::integer as mes_inicial,
        12::integer as mes_final,
        null::text as licitacao_numero,
        null::text as numero_controle_pncp,
        'iqr_fluxo_homologo'::text as metodo_deteccao
    from despesas_anuais h
    join despesas_stats s on h.portal_slug = s.portal_slug and h.funcao_nome = s.funcao_nome
    where h.valor_observado > s.q3 + 1.5 * (s.q3 - s.q1)
      and h.valor_observado >= 50000.0
      and (h.valor_observado - s.mediana) >= 20000.0
      and lower(regexp_replace({{ target.schema }}.unaccent(trim(h.funcao_nome)), '[^a-zA-Z0-9]+', '_', 'g')) not in (
          'saude',
          'educacao',
          'assistencia_social',
          'habitacao',
          'saneamento',
          'gestao_ambiental',
          'cultura',
          'desporto_e_lazer',
          'direitos_da_cidadania'
      )
),

comissionados as (
    select
        portal_slug,
        ano,
        sum(total_profissionais) as valor_observado
    from {{ ref('fct_pessoal_regime_metricas') }}
    where categoria_regime = 'comissionado'
      and ano >= {{ var('ano_inicial_historico', 2021) }}
    group by portal_slug, ano
),

comissionados_stats as (
    select
        portal_slug,
        percentile_cont(0.25) within group (order by valor_observado) as q1,
        percentile_cont(0.50) within group (order by valor_observado) as mediana,
        percentile_cont(0.75) within group (order by valor_observado) as q3
    from comissionados
    group by portal_slug
),

comissionados_anomalias as (
    select
        c.portal_slug,
        c.ano,
        'explosao_comissionados'::text as tipo_anomalia,
        'comissionados'::text as dimensao_referencia,
        c.valor_observado::numeric,
        s.mediana::numeric as valor_esperado,
        case
            when s.mediana = 0 then 100.0
            else ((c.valor_observado - s.mediana) / s.mediana) * 100.0
        end::numeric as desvio_percentual,
        1::integer as mes_inicial,
        12::integer as mes_final,
        null::text as licitacao_numero,
        null::text as numero_controle_pncp,
        case
            when c.valor_observado > s.q3 + 1.5 * (s.q3 - s.q1) then 'iqr_estoque'
            else 'desvio_mediana_estoque'
        end::text as metodo_deteccao
    from comissionados c
    join comissionados_stats s on c.portal_slug = s.portal_slug
    where c.valor_observado > s.q3 + 1.5 * (s.q3 - s.q1)
       or (
           c.valor_observado >= s.mediana * 1.3
           and (c.valor_observado - s.mediana) >= 10
       )
),

caixa as (
    select
        portal_slug,
        ano,
        max(mes_referencia) as mes_referencia,
        sum(saldo_recursos_livres) as valor_observado
    from {{ ref('fct_saldo_caixa_siconfi') }}
    where ultima_competencia_flag = true
      and ano >= {{ var('ano_inicial_historico', 2021) }}
    group by portal_slug, ano
),

caixa_stats as (
    select
        portal_slug,
        percentile_cont(0.25) within group (order by valor_observado) as q1,
        percentile_cont(0.50) within group (order by valor_observado) as mediana,
        percentile_cont(0.75) within group (order by valor_observado) as q3
    from caixa
    group by portal_slug
),

caixa_anomalias as (
    select
        c.portal_slug,
        c.ano,
        'rombo_caixa'::text as tipo_anomalia,
        'recursos_livres'::text as dimensao_referencia,
        c.valor_observado::numeric,
        s.mediana::numeric as valor_esperado,
        case
            when s.mediana = 0 then 100.0
            else ((c.valor_observado - s.mediana) / nullif(abs(s.mediana), 0)) * 100.0
        end::numeric as desvio_percentual,
        c.mes_referencia::integer as mes_inicial,
        c.mes_referencia::integer as mes_final,
        null::text as licitacao_numero,
        null::text as numero_controle_pncp,
        'iqr_estoque'::text as metodo_deteccao
    from caixa c
    join caixa_stats s on c.portal_slug = s.portal_slug
    where c.valor_observado < 0
       or c.valor_observado < s.q1 - 1.5 * (s.q3 - s.q1)
),

licitacoes_base as (
    select
        portal_slug,
        ano,
        {{ target.schema }}.unaccent(lower(coalesce(modalidade, ''))) as modalidade_clean
    from {{ ref('fct_licitacoes') }}
    where ano >= {{ var('ano_inicial_historico', 2021) }}
),

licitacoes_anuais as (
    select
        portal_slug,
        ano,
        count(*)::integer as total_processos,
        count(
            case
                when modalidade_clean like '%dispensa%'
                  or modalidade_clean like '%inexigibilidade%'
                  or modalidade_clean like '%adesao%ata%'
                  or modalidade_clean like '%sem%licitacao%'
                then 1
            end
        )::integer as dispensas_processos
    from licitacoes_base
    group by portal_slug, ano
),

dispensas_calc as (
    select
        portal_slug,
        ano,
        12::integer as max_mes,
        case
            when total_processos > 0
            then round((dispensas_processos::numeric / total_processos * 100.0), 2)
            else 0.00
        end as valor_observado
    from licitacoes_anuais
),

dispensas_stats as (
    select
        portal_slug,
        percentile_cont(0.25) within group (order by valor_observado) as q1,
        percentile_cont(0.50) within group (order by valor_observado) as mediana,
        percentile_cont(0.75) within group (order by valor_observado) as q3
    from dispensas_calc
    group by portal_slug
),

dispensas_anomalias as (
    select
        d.portal_slug,
        d.ano,
        'concentracao_dispensa'::text as tipo_anomalia,
        'dispensas'::text as dimensao_referencia,
        d.valor_observado::numeric,
        s.mediana::numeric as valor_esperado,
        case
            when s.mediana = 0 then 100.0
            else ((d.valor_observado - s.mediana) / s.mediana) * 100.0
        end::numeric as desvio_percentual,
        1::integer as mes_inicial,
        12::integer as mes_final,
        null::text as licitacao_numero,
        null::text as numero_controle_pncp,
        'iqr_processos'::text as metodo_deteccao
    from dispensas_calc d
    join dispensas_stats s on d.portal_slug = s.portal_slug
    where d.valor_observado > s.q3 + 1.5 * (s.q3 - s.q1)
       or (
           d.valor_observado >= s.mediana * 1.3
           and (d.valor_observado - s.mediana) >= 15.0
       )
),

opacidade_anomalias as (
    select
        portal_slug,
        ano,
        'opacidade_gastos_genericos'::text as tipo_anomalia,
        'gastos_genericos'::text as dimensao_referencia,
        taxa_valor_opacidade_pct::numeric as valor_observado,
        30.00::numeric as valor_esperado,
        (taxa_valor_opacidade_pct - 30.00)::numeric as desvio_percentual,
        1::integer as mes_inicial,
        12::integer as mes_final,
        null::text as licitacao_numero,
        null::text as numero_controle_pncp,
        'limite_normativo_opacidade'::text as metodo_deteccao
    from {{ ref('fct_opacidade_contabil_metricas') }}
    where taxa_valor_opacidade_pct > 30.00
      and ano >= {{ var('ano_inicial_historico', 2021) }}
),

caprem_atuarial_anomalias as (
    select
        portal_slug,
        ano,
        'inadimplencia_aporte_rpps'::text as tipo_anomalia,
        'aporte_atuarial'::text as dimensao_referencia,
        aporte_quitado::numeric as valor_observado,
        aporte_exigido::numeric as valor_esperado,
        (100.00 - taxa_adimplencia)::numeric as desvio_percentual,
        1::integer as mes_inicial,
        12::integer as mes_final,
        null::text as licitacao_numero,
        null::text as numero_controle_pncp,
        'limite_normativo_adimplencia'::text as metodo_deteccao
    from {{ ref('fct_previdencia_tendencia_atuarial_metricas') }}
    where aporte_exigido > 0
      and taxa_adimplencia < 90.00
      and ano >= {{ var('ano_inicial_historico', 2021) }}
),

caprem_patronal_anomalias as (
    select
        portal_slug,
        ano,
        'retencao_patronal_rpps'::text as tipo_anomalia,
        'contribuicao_patronal'::text as dimensao_referencia,
        rombo_patronal_nao_repassado::numeric as valor_observado,
        0.00::numeric as valor_esperado,
        100.00::numeric as desvio_percentual,
        1::integer as mes_inicial,
        12::integer as mes_final,
        null::text as licitacao_numero,
        null::text as numero_controle_pncp,
        'fluxo_patronal_em_aberto'::text as metodo_deteccao
    from {{ ref('fct_previdencia_historia_metricas') }}
    where rombo_patronal_nao_repassado > 20000.00
      and ano >= {{ var('ano_inicial_historico', 2021) }}
),

parametros_desconto as (
    select
        max(valor_num) filter (where chave = 'desconto_esperado_pregao_percentual') as desconto_esperado_pregao_percentual,
        max(valor_num) filter (where chave = 'desagio_extremo_percentual') as desagio_extremo_percentual,
        max(valor_num) filter (where chave = 'valor_minimo_licitacao_anomalia_reais') as valor_minimo_licitacao_anomalia_reais,
        max(valor_num) filter (where chave = 'valor_unitario_homologado_simbolico_reais') as valor_unitario_homologado_simbolico_reais,
        max(valor_num) filter (where chave = 'percentual_homologado_simbolico_minimo') as percentual_homologado_simbolico_minimo
    from {{ ref('seed_constantes_fiscais') }}
    where dominio = 'qualidade_dado'
),

licitacoes_itens_agrupadas as (
    select
        i.portal_slug,
        i.numero_controle_pncp,
        min(i.ano) as ano,
        min(i.licitacao_numero) as licitacao_numero,
        -- desconto nulo: todos os itens homologados da compra (inclusive os de valor simbolico)
        sum(i.valor_total_estimado) as total_estimado,
        sum(i.valor_total_homologado) as total_homologado,
        case
            when sum(i.valor_total_estimado) > 0
            then round(((sum(i.valor_total_estimado) - sum(i.valor_total_homologado)) / sum(i.valor_total_estimado) * 100.0)::numeric, 2)
            else 0.00
        end as desconto_global,
        -- desagio: so itens comparaveis (quantidade, preco estimado e preco homologado acima do simbolico)
        sum(i.valor_total_estimado) filter (where i.quantidade > 0 and i.valor_unitario_estimado > 0 and coalesce(i.valor_unitario_homologado, 0) > pd.valor_unitario_homologado_simbolico_reais) as total_estimado_comparavel,
        sum(i.valor_total_homologado) filter (where i.quantidade > 0 and i.valor_unitario_estimado > 0 and coalesce(i.valor_unitario_homologado, 0) > pd.valor_unitario_homologado_simbolico_reais) as total_homologado_comparavel,
        -- desagio pelo preco unitario, ponderado pela quantidade estimada: homologar so parte da
        -- quantidade nao e desconto de preco; nulo quando nao ha como calcular
        case
            when sum(i.quantidade * i.valor_unitario_estimado) filter (where i.quantidade > 0 and i.valor_unitario_estimado > 0 and coalesce(i.valor_unitario_homologado, 0) > pd.valor_unitario_homologado_simbolico_reais) > 0
            then round(((sum(i.quantidade * i.valor_unitario_estimado) filter (where i.quantidade > 0 and i.valor_unitario_estimado > 0 and coalesce(i.valor_unitario_homologado, 0) > pd.valor_unitario_homologado_simbolico_reais) - sum(i.quantidade * i.valor_unitario_homologado) filter (where i.quantidade > 0 and i.valor_unitario_estimado > 0 and coalesce(i.valor_unitario_homologado, 0) > pd.valor_unitario_homologado_simbolico_reais)) / sum(i.quantidade * i.valor_unitario_estimado) filter (where i.quantidade > 0 and i.valor_unitario_estimado > 0 and coalesce(i.valor_unitario_homologado, 0) > pd.valor_unitario_homologado_simbolico_reais) * 100.0)::numeric, 2)
        end as desagio_preco_unitario,
        -- credenciamento e registro de precos nao tem um preco unico a comparar com o estimado
        coalesce(bool_or(i.modalidade = 'credenciamento' or i.registro_de_precos), false) as sem_preco_unico,
        -- registro de precos ou modalidade desconhecidos (coleta antiga sem esses campos) nao permitem afirmar
        -- que ha um preco unico: sem alerta de desagio ate a recarga
        coalesce(bool_or(i.registro_de_precos is null or (i.modalidade = 'nao_informada' and i.modalidade_id is null)), false) as modalidade_ou_registro_desconhecido,
        -- so modalidades em que o preco disputa contra a estimativa (pregao, concorrencia); contratacao direta
        -- (dispensa, inexigibilidade) nunca gera alerta de desagio
        coalesce(bool_or(m.disputa_de_preco), false) as disputa_de_preco,
        -- a modalidade vem da propria compra: o numero da licitacao pode repetir entre modalidades
        coalesce(bool_or(i.modalidade like '%pregao%'), false) as eh_pregao,
        -- item com preco fora de escala (unidade ou valor trocado na origem) nao e desconto nulo
        coalesce(bool_or(i.preco_inconsistente), false) as tem_preco_inconsistente
    from {{ ref('fct_licitacoes_itens') }} i
    left join {{ ref('seed_pncp_modalidades') }} m
        on m.modalidade = i.modalidade
    cross join parametros_desconto pd
    -- so compras da API do PNCP: o repositorio do ComprasGov e um subconjunto e nao sustenta suspeita de preco
    -- com a API do PNCP desligada (var usar_api_pncp) nao ha origem aqui e os alertas de preco ficam vazios, de proposito
    where i.origem_dado = 'api_pncp'
      and i.valor_total_homologado is not null
      and i.ano >= {{ var('ano_inicial_historico', 2021) }}
    group by i.portal_slug, i.numero_controle_pncp
),

desconto_nulo_anomalias as (
    select
        i.portal_slug,
        i.ano,
        'desconto_nulo_pregao'::text as tipo_anomalia,
        ('compra_' || lower(regexp_replace(trim(i.numero_controle_pncp), '[^a-zA-Z0-9]+', '_', 'g')))::text as dimensao_referencia,
        i.desconto_global::numeric as valor_observado,
        pd.desconto_esperado_pregao_percentual::numeric as valor_esperado,
        round((pd.desconto_esperado_pregao_percentual - i.desconto_global)::numeric, 2) as desvio_percentual,
        1::integer as mes_inicial,
        12::integer as mes_final,
        i.licitacao_numero::text as licitacao_numero,
        i.numero_controle_pncp::text as numero_controle_pncp,
        'limite_competitividade_pregao'::text as metodo_deteccao
    from licitacoes_itens_agrupadas i
    cross join parametros_desconto pd
    where i.eh_pregao
      and not i.tem_preco_inconsistente
      and i.desconto_global < 1.00
      and i.total_homologado >= pd.valor_minimo_licitacao_anomalia_reais
),

desagio_extremo_anomalias as (
    select
        portal_slug,
        ano,
        'desagio_extremo_inexequibilidade'::text as tipo_anomalia,
        ('compra_' || lower(regexp_replace(trim(numero_controle_pncp), '[^a-zA-Z0-9]+', '_', 'g')))::text as dimensao_referencia,
        desagio_preco_unitario::numeric as valor_observado,
        pd.desagio_extremo_percentual::numeric as valor_esperado,
        round((desagio_preco_unitario - pd.desagio_extremo_percentual)::numeric, 2) as desvio_percentual,
        1::integer as mes_inicial,
        12::integer as mes_final,
        licitacao_numero::text as licitacao_numero,
        numero_controle_pncp::text as numero_controle_pncp,
        'limite_desagio_extremo'::text as metodo_deteccao
    from licitacoes_itens_agrupadas
    cross join parametros_desconto pd
    where desagio_preco_unitario >= pd.desagio_extremo_percentual
      and total_estimado_comparavel >= pd.valor_minimo_licitacao_anomalia_reais
      and disputa_de_preco
      and not sem_preco_unico
      and not modalidade_ou_registro_desconhecido
      and total_homologado_comparavel >= total_estimado_comparavel * pd.percentual_homologado_simbolico_minimo / 100.0
),

pessoal_filtrado as (
    select
        portal_slug,
        ano,
        vinculo,
        categoria_funcional
    from {{ ref('fct_pessoal') }}
    where categoria_regime in ('comissionado', 'contrato_temporario')
      and ano >= {{ var('ano_inicial_historico', 2021) }}
),

pessoal_divergencias_anomalias as (
    select
        portal_slug,
        ano,
        'inconsistencia_vinculo_pessoal'::text as tipo_anomalia,
        'quadro_pessoal'::text as dimensao_referencia,
        count(*)::numeric as valor_observado,
        0.00::numeric as valor_esperado,
        100.00::numeric as desvio_percentual,
        1::integer as mes_inicial,
        12::integer as mes_final,
        null::text as licitacao_numero,
        null::text as numero_controle_pncp,
        'harmonizacao_cadastral_art37'::text as metodo_deteccao
    from pessoal_filtrado
    where {{ target.schema }}.unaccent(lower(coalesce(vinculo, ''))) like '%agente%politico%'
       or {{ target.schema }}.unaccent(lower(coalesce(categoria_funcional, ''))) like '%excepcional interesse%'
    group by portal_slug, ano
    having count(*) > 0
),

dependencia_transferencias_anomalias as (
    select
        portal_slug,
        ano,
        'dependencia_transferencias'::text as tipo_anomalia,
        'receita_propria'::text as dimensao_referencia,
        case
            when sum(total_arrecadado) > 0
            then (sum(receita_propria_arrecadado) / sum(total_arrecadado)) * 100.0
            else
                case
                    when sum(total_previsto) > 0
                    then (sum(receita_propria_previsto) / sum(total_previsto)) * 100.0
                    else 0.0
                end
        end::numeric as valor_observado,
        10.00::numeric as valor_esperado,
        round(
            case
                when sum(total_arrecadado) > 0
                then (10.00 - ((sum(receita_propria_arrecadado) / sum(total_arrecadado)) * 100.0))
                else
                    case
                        when sum(total_previsto) > 0
                        then (10.00 - ((sum(receita_propria_previsto) / sum(total_previsto)) * 100.0))
                        else 10.00
                    end
            end::numeric,
            2
        ) as desvio_percentual,
        1::integer as mes_inicial,
        12::integer as mes_final,
        null::text as licitacao_numero,
        null::text as numero_controle_pncp,
        'art11_lrf_arrecadacao_propria'::text as metodo_deteccao
    from {{ ref('fct_fontes_receita_metricas') }}
    where ano < extract(year from current_date)
      and ano >= {{ var('ano_inicial_historico', 2021) }}
    group by portal_slug, ano
    having (
        case
            when sum(total_arrecadado) > 0
            then (sum(receita_propria_arrecadado) / sum(total_arrecadado)) * 100.0
            else
                case
                    when sum(total_previsto) > 0
                    then (sum(receita_propria_previsto) / sum(total_previsto)) * 100.0
                    else 0.0
                end
        end
    ) < 10.0
),

caprem_desidratacao_base as (
    select
        portal_slug,
        ano,
        patrimonio_total
    from {{ ref('fct_previdencia_patrimonio_historico_metricas') }}
    where not inconsistencia_declaracao_flag
      and ano >= {{ var('ano_inicial_historico', 2021) }}
),

caprem_desidratacao_janela as (
    select
        portal_slug,
        ano,
        patrimonio_total as valor_observado,
        lag(patrimonio_total, 2) over (partition by portal_slug order by ano) as valor_esperado,
        lag(ano, 2) over (partition by portal_slug order by ano) as ano_esperado
    from caprem_desidratacao_base
),

caprem_desidratacao_anomalias as (
    select
        portal_slug,
        ano,
        'desidratacao_patrimonio_rpps'::text as tipo_anomalia,
        'patrimonio_previdenciario'::text as dimensao_referencia,
        valor_observado::numeric as valor_observado,
        valor_esperado::numeric as valor_esperado,
        round((((valor_observado - valor_esperado) / valor_esperado) * 100.0)::numeric, 2) as desvio_percentual,
        1::integer as mes_inicial,
        12::integer as mes_final,
        null::text as licitacao_numero,
        null::text as numero_controle_pncp,
        'variacao_trienal_patrimonio'::text as metodo_deteccao
    from caprem_desidratacao_janela
    where valor_esperado is not null
      and valor_esperado > 0
      and ano_esperado is not null
      and ano - ano_esperado <= 3
      and ano < extract(year from current_date)
      and (((valor_observado - valor_esperado) / valor_esperado) * 100.0) < -20.00
),

despesa_pessoal_anual as (
    select
        portal_slug,
        ano,
        sum(despesa_total_pessoal_lrf) as despesa_pessoal_total
    from {{ ref('fct_pessoal_folha_metricas') }}
    where ano >= {{ var('ano_inicial_historico', 2021) }}
    group by portal_slug, ano
),

rcl_anual as (
    select
        portal_slug,
        ano,
        sum(receita_corrente_liquida) as rcl_total
    from {{ ref('fct_fontes_receita_metricas') }}
    where ano >= {{ var('ano_inicial_historico', 2021) }}
    group by portal_slug, ano
),

despesa_pessoal_anomalias as (
    select
        p.portal_slug,
        p.ano,
        'despesa_pessoal_limite_lrf'::text as tipo_anomalia,
        'limite_maximo_executivo'::text as dimensao_referencia,
        round((p.despesa_pessoal_total / nullif(r.rcl_total, 0) * 100.0), 2)::numeric as valor_observado,
        54.00::numeric as valor_esperado,
        round(((p.despesa_pessoal_total / nullif(r.rcl_total, 0) * 100.0) - 54.00), 2)::numeric as desvio_percentual,
        1::integer as mes_inicial,
        12::integer as mes_final,
        null::text as licitacao_numero,
        null::text as numero_controle_pncp,
        'art20_lrf_limite_maximo'::text as metodo_deteccao
    from despesa_pessoal_anual p
    join rcl_anual r on p.portal_slug = r.portal_slug and p.ano = r.ano
    where p.ano < extract(year from current_date)
      and r.rcl_total > 0
      and round((p.despesa_pessoal_total / nullif(r.rcl_total, 0) * 100.0), 2) > 54.00
),

todas_anomalias as (
    select * from despesas_anomalias
    union all
    select * from comissionados_anomalias
    union all
    select * from caixa_anomalias
    union all
    select * from dispensas_anomalias
    union all
    select * from opacidade_anomalias
    union all
    select * from caprem_atuarial_anomalias
    union all
    select * from caprem_patronal_anomalias
    union all
    select * from desconto_nulo_anomalias
    union all
    select * from desagio_extremo_anomalias
    union all
    select * from pessoal_divergencias_anomalias
    union all
    select * from dependencia_transferencias_anomalias
    union all
    select * from caprem_desidratacao_anomalias
    union all
    select * from despesa_pessoal_anomalias
)

select
    {{ dbt_utils.generate_surrogate_key(['portal_slug', 'ano', 'tipo_anomalia', 'dimensao_referencia']) }} as anomalia_id,
    portal_slug,
    ano,
    tipo_anomalia,
    dimensao_referencia,
    case
        when tipo_anomalia in ('retencao_patronal_rpps', 'dependencia_transferencias', 'desidratacao_patrimonio_rpps', 'despesa_pessoal_limite_lrf') then 'critico'
        when tipo_anomalia = 'inadimplencia_aporte_rpps' then
            case
                when desvio_percentual > 30.0 then 'critico'
                else 'alto'
            end
        when tipo_anomalia = 'desconto_nulo_pregao' then
            case
                when valor_observado <= 0.20 or desvio_percentual >= 9.80 then 'critico'
                else 'alto'
            end
        when tipo_anomalia = 'desagio_extremo_inexequibilidade' then
            case
                when valor_observado >= 65.00 then 'critico'
                else 'alto'
            end
        when tipo_anomalia = 'inconsistencia_vinculo_pessoal' then
            case
                when valor_observado > 30 then 'critico'
                when valor_observado > 5 then 'alto'
                else 'moderado'
            end
        when abs(desvio_percentual) > 50 or tipo_anomalia = 'rombo_caixa' or tipo_anomalia = 'opacidade_gastos_genericos' then 'critico'
        when abs(desvio_percentual) > 30 then 'alto'
        else 'moderado'
    end::text as grau_severidade,
    abs(desvio_percentual)::numeric(15, 2) as desvio_percentual,
    valor_observado::numeric(18, 2) as valor_observado,
    valor_esperado::numeric(18, 2) as valor_esperado,
    mes_inicial,
    mes_final,
    licitacao_numero,
    numero_controle_pncp,
    metodo_deteccao
from todas_anomalias
