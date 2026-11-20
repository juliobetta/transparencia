-- Fato: contratos que a Prefeitura declara ao TCE-RJ. Dado declarado pelo município, nunca somado ao PNCP.
-- valor_a_conferir marca, sem corrigir o dado, o contrato cujo pago passa muito do valor do contrato.
-- O fator vem da var tcerj_fator_valor_a_conferir.
{{ config(
    materialized = 'view' if var('test_mode', false) else 'table'
) }}

select
    portal_slug,
    ano,
    id_registro,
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
    quantidade_linhas_repetidas,
    coalesce(
        pago_contrato > coalesce(valor_contrato, 0) * {{ var('tcerj_fator_valor_a_conferir', 10) }},
        false
    ) as valor_a_conferir,
    case
        when coalesce(valor_contrato, 0) <= 0 and coalesce(pago_contrato, 0) > 0 then 'valor_contrato_zerado'
        when pago_contrato > valor_contrato * {{ var('tcerj_fator_valor_a_conferir', 10) }} then 'pago_acima_da_escala'
    end as motivo_valor_a_conferir,
    carregado_em
from {{ ref('stg_tcerj__contratos') }}
