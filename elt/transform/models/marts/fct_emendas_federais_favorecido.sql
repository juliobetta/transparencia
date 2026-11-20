-- Fato: o que cada favorecido pessoa jurídica recebeu de emenda parlamentar federal, por (portal_slug, codigo_emenda,
-- documento_favorecido, mes_pagamento). Pessoa física (CPF mascarado, sem 14 dígitos) fica fora do grão.
-- Nome de empresário individual com CPF ou sem marca de empresa, e nome com CPF em texto livre, saem como nulo:
-- a tela mostra "Empresário individual" ou "Favorecido sem nome divulgado" e o CNPJ, nunca o nome de uma pessoa.
{{ config(
    materialized = 'view' if var('test_mode', false) else 'table'
) }}

with pagamento as (
    select
        portal_slug,
        codigo_emenda,
        documento_favorecido,
        mes_pagamento,
        ano_pagamento,
        favorecido,
        natureza_juridica,
        natureza_juridica_codigo,
        favorecido_ente_municipal,
        recebido_favorecido,
        data_arquivo
    from {{ ref('stg_emendas_federais__por_favorecido') }}
    where codigo_emenda_identificado
        and documento_favorecido ~ '^[0-9]{14}$'
        and mes_pagamento is not null
),

classificado as (
    select
        *,
        {{ target.schema }}.unaccent(lower(coalesce(natureza_juridica, ''))) like '%empresario%' as empresario_individual,
        coalesce(favorecido ~ '[0-9]{3}\.?[0-9]{3}\.?[0-9]{3}-?[0-9]{2}', false) as nome_com_cpf,
        coalesce(favorecido ~* '(^|[^a-z])(ltda|me|epp|eireli|mei|s/?a)([^a-z]|$)', false) as nome_com_marca_de_empresa
    from pagamento
)

select
    portal_slug,
    codigo_emenda,
    documento_favorecido,
    mes_pagamento,
    min(ano_pagamento) as ano_pagamento,
    case
        when bool_or(nome_com_cpf) or (bool_or(empresario_individual) and not bool_and(nome_com_marca_de_empresa)) then null
        else min(favorecido)
    end as nome_favorecido,
    case
        when bool_or(favorecido_ente_municipal) then 'ente_municipal'
        when bool_or(empresario_individual) then 'empresario_individual'
        else 'fornecedor'
    end as categoria_favorecido,
    min(natureza_juridica_codigo) as natureza_juridica_codigo,
    sum(recebido_favorecido) as recebido_favorecido,
    max(data_arquivo) as data_arquivo
from classificado
group by portal_slug, codigo_emenda, documento_favorecido, mes_pagamento
