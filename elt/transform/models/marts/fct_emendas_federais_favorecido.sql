-- Fato: o que cada favorecido pessoa jurídica recebeu de emenda parlamentar federal, por (portal_slug, codigo_emenda,
-- documento_favorecido, mes_pagamento). Pessoa física (CPF mascarado, sem 14 dígitos) fica fora do grão.
-- O nome só sai para natureza jurídica conhecida de pessoa jurídica (lista abaixo) e sem CPF no texto; empresário
-- individual e natureza nova ficam com nome nulo e a tela mostra só o rótulo e o CNPJ (LGPD: o nome pode ser de uma pessoa).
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
        natureza_juridica_codigo = 'empresario_individual' as empresario_individual,
        natureza_juridica_codigo in ('municipio', 'fundo_publico_da_administracao_direta_municipal', 'sociedade_empresaria_limitada', 'associacao_privada', 'entidade_sindical', 'cooperativa')
            and not coalesce(favorecido ~ '[0-9]{3}\.?[0-9]{3}\.?[0-9]{3}-?[0-9]{2}', false) as nome_exibivel
    from pagamento
)

select
    portal_slug,
    codigo_emenda,
    documento_favorecido,
    mes_pagamento,
    min(ano_pagamento) as ano_pagamento,
    case when bool_and(nome_exibivel) then min(favorecido) end as nome_favorecido,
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
