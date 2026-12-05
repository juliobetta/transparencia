-- Fato: convênios e parcerias ligados a emendas federais do município, uma linha por instrumento. Diz o objeto do
-- repasse (para que o dinheiro foi pedido). valor_instrumento é o valor pactuado: nunca é o recebido, nunca se soma a
-- ele nem ao pago do arquivo principal. Beneficiário sem CNPJ de 14 dígitos (convênio) fica como o nome declarado.
{{ config(
    materialized = 'view' if var('test_mode', false) else 'table'
) }}

select
    portal_slug,
    codigo_emenda,
    'convenio' as tipo_instrumento,
    coalesce(numero_convenio, 'sem_numero_' || ordem_linha::text) as codigo_instrumento,
    convenente as beneficiario,
    null::text as cnpj_beneficiario,
    objeto_convenio as objeto_instrumento,
    data_publicacao as data_inicio,
    null::date as data_fim,
    valor_convenio as valor_instrumento,
    data_arquivo
from {{ ref('stg_emendas_federais__convenios') }}
where codigo_emenda_identificado

union all

select
    portal_slug,
    codigo_emenda,
    'parceria' as tipo_instrumento,
    coalesce(codigo_parceria, 'sem_codigo_' || ordem_linha::text) as codigo_instrumento,
    beneficiario,
    cnpj_beneficiario,
    objeto_parceria as objeto_instrumento,
    inicio_execucao as data_inicio,
    fim_execucao as data_fim,
    valor_parceria as valor_instrumento,
    data_arquivo
from {{ ref('stg_emendas_federais__parcerias') }}
where codigo_emenda_identificado
