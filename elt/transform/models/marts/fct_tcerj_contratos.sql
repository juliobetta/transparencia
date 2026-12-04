-- Fato: contratos que a Prefeitura declara ao TCE-RJ. Dado declarado pelo municipio, nunca somado ao PNCP.
-- Grao do contrato: (portal_slug, ano, unidade_gestora, numero_contrato, contratado, valor_contrato, pago_contrato).
-- A API repete o mesmo contrato com variacoes em campos de rotulo (ex.: possui_recurso_da_uniao, modalidade); essas
-- variantes colapsam numa linha (a de menor ordem na resposta) e so esse grao entra nos totais.
-- valor_a_conferir marca, sem corrigir o dado, o contrato cujo pago passa muito do valor do contrato.
-- O fator vem da var tcerj_fator_valor_a_conferir.
{{ config(
    materialized = 'view' if var('test_mode', false) else 'table'
) }}

with base as (
    select
        *,
        coalesce(documento_contratado, contratado) as identificacao_contratado
    from {{ ref('stg_tcerj__contratos') }}
),

colapsado as (
    select
        *,
        sum(quantidade_linhas_repetidas) over (
            partition by portal_slug, ano, unidade_gestora, numero_contrato, identificacao_contratado, valor_contrato, pago_contrato
        ) as quantidade_linhas_agrupadas,
        row_number() over (
            partition by portal_slug, ano, unidade_gestora, numero_contrato, identificacao_contratado, valor_contrato, pago_contrato
            order by ordem_linha, id_registro
        ) as posicao_no_grao
    from base
)

select
    portal_slug,
    ano,
    {{ dbt_utils.generate_surrogate_key([
        'portal_slug', 'ano', 'unidade_gestora', 'numero_contrato', 'identificacao_contratado', 'valor_contrato', 'pago_contrato'
    ]) }} as id_registro,
    unidade_gestora,
    numero_contrato,
    ano_contrato,
    documento_contratado,
    contratado,
    processo_licitatorio,
    processo_dispensa,
    modalidade,
    tipo_contrato,
    objeto,
    data_assinatura_contrato,
    data_vencimento_contrato,
    valor_contrato,
    empenhado_contrato,
    liquidado_contrato,
    pago_contrato,
    percentual_recursos_uniao,
    utiliza_lei_14133,
    possui_recurso_da_uniao,
    quantidade_linhas_agrupadas::integer as quantidade_linhas_repetidas,
    coalesce(
        pago_contrato > coalesce(valor_contrato, 0) * {{ var('tcerj_fator_valor_a_conferir', 10) }},
        false
    ) as valor_a_conferir,
    case
        when coalesce(valor_contrato, 0) <= 0 and coalesce(pago_contrato, 0) > 0 then 'valor_contrato_zerado'
        when pago_contrato > valor_contrato * {{ var('tcerj_fator_valor_a_conferir', 10) }} then 'pago_acima_da_escala'
    end as motivo_valor_a_conferir,
    carregado_em
from colapsado
where posicao_no_grao = 1
