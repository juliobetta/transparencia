-- Staging: dívida consolidada líquida do RGF (Anexo 02, e Anexo 06 do demonstrativo simplificado) do SICONFI.
-- Fonte única de todos os portais (raw_siconfi, portal_slug na chave). Fica só a coluna do próprio período
-- ("Até o Nº Quadrimestre/Semestre", N = periodo); o saldo do exercício anterior não entra.

with source as (
    select
        *,
        {{ target.schema }}.unaccent(lower(trim(coluna))) as coluna_normalizada
    from {{ source('raw_siconfi', 'siconfi_rgf') }}
    where upper(trim(periodicidade)) in ('Q', 'S')
),

divida_consolidada as (
    select
        *,
        'divida_consolidada' as origem_anexo,
        case cod_conta
            when 'DividaConsolidada' then 'divida_consolidada'
            when 'DeducoesDaDividaConsolidada' then 'deducoes_divida_consolidada'
            when 'DividaConsolidadaLiquida' then 'divida_consolidada_liquida'
            when 'PercentualDaDCLSobreARCL' then 'percentual_divida_liquida_siconfi'
            when 'ReceitaCorrenteLiquidaAjustadaParaCalculoDosLimitesDeEndividamento' then 'receita_corrente_liquida_ajustada_endividamento'
            when 'LimiteDefinidoPorResolucaoDoSenadoFederal' then 'limite_divida_siconfi'
            when 'LimiteDeAlerta' then 'limite_alerta_divida_siconfi'
        end as conta_divida
    from source
    where trim(anexo) = 'RGF-Anexo 02'
        and coluna_normalizada ~ ('^ate o ' || periodo::text || '. (quadrimestre|semestre)$')
),

simplificado as (
    select
        *,
        'simplificado' as origem_anexo,
        case
            when cod_conta = 'DividaConsolidadaLiquidaDemonstrativoSimplificado' and coluna_normalizada ~ '^valor' then 'divida_consolidada_liquida'
            when cod_conta = 'DividaConsolidadaLiquidaDemonstrativoSimplificado' and coluna_normalizada ~ '^% sobre a rcl' then 'percentual_divida_liquida_siconfi'
            when cod_conta = 'LimiteDefinidoPorResolucaoDoSenadoFederalDividaConsolidadaDemonstrativoSimplificado' and coluna_normalizada ~ '^valor' then 'limite_divida_siconfi'
            when cod_conta = 'ReceitaCorrenteLiquidaAjustadaParaCalculoDosLimitesDeEndividamentoDemonstrativoSimplificado' and coluna_normalizada ~ '^valor' then 'receita_corrente_liquida_ajustada_endividamento'
        end as conta_divida
    from source
    where trim(anexo) = 'RGF-Anexo 06'
),

unificado as (
    select * from divida_consolidada
    union all
    select * from simplificado
)

select
    portal_slug,
    ano::int as ano,
    cod_ibge::int as cod_ibge,
    case upper(trim(periodicidade))
        when 'Q' then 'quadrimestral'
        when 'S' then 'semestral'
    end as periodicidade,
    periodo::int as periodo,
    origem_anexo,
    conta_divida,
    valor::numeric as valor,
    data_extracao
from unificado
where conta_divida is not null
