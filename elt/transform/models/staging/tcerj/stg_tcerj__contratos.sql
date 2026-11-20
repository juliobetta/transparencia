-- Staging: contratos do TCE-RJ. A API repete linhas idênticas: fica uma por (portal_slug, ano, hash_conteudo),
-- com quantidade_linhas_repetidas para o log e a conferência.

with source as (
    select * from {{ source('raw_tcerj', 'contratos') }}
),

deduplicado as (
    select
        *,
        count(*) over (partition by portal_slug, ano, hash_conteudo) as quantidade_linhas_repetidas,
        row_number() over (partition by portal_slug, ano, hash_conteudo order by ordem_linha::integer) as posicao_repetida
    from source
),

renamed as (
    select
        portal_slug,
        ano::integer as ano,
        hash_conteudo as id_registro,
        ordem_linha::integer as ordem_linha,
        quantidade_linhas_repetidas,
        nullif(trim(unidade_gestora), '') as unidade_gestora,
        nullif(trim(numero_contrato), '') as numero_contrato,
        nullif(trim(ano_contrato), '')::integer as ano_contrato,
        nullif(regexp_replace(cnpj_cpf_contratado, '[^0-9]', '', 'g'), '') as documento_contratado,
        nullif(trim(contratado), '') as contratado,
        nullif(trim(processo_licitatorio), '') as processo_licitatorio,
        nullif(trim(processo_dispensa), '') as processo_dispensa,
        coalesce({{ codigo_snake_case('modalidade') }}, 'nao_informada') as modalidade,
        coalesce({{ codigo_snake_case('tipo_contrato') }}, 'nao_informado') as tipo_contrato,
        nullif(trim(objeto), '') as objeto,
        {{ data_iso_valida('left(trim(data_assinatura_contrato), 10)') }} as data_assinatura_contrato,
        {{ data_iso_valida('left(trim(data_vencimento_contrato), 10)') }} as data_vencimento_contrato,
        case when trim(valor_contrato) ~ '^-?[0-9]+(\.[0-9]+)?$' then trim(valor_contrato)::numeric(15, 2) end as valor_contrato,
        case when trim(valor_empenhado) ~ '^-?[0-9]+(\.[0-9]+)?$' then trim(valor_empenhado)::numeric(15, 2) end as empenhado_contrato,
        case when trim(valor_liquidado) ~ '^-?[0-9]+(\.[0-9]+)?$' then trim(valor_liquidado)::numeric(15, 2) end as liquidado_contrato,
        case when trim(valor_pago) ~ '^-?[0-9]+(\.[0-9]+)?$' then trim(valor_pago)::numeric(15, 2) end as pago_contrato,
        case when trim(percentual_recursos_uniao) ~ '^-?[0-9]+(\.[0-9]+)?$' then trim(percentual_recursos_uniao)::numeric(7, 2) end as percentual_recursos_uniao,
        {{ codigo_snake_case('utiliza_lei_14133') }} = 'sim' as utiliza_lei_14133,
        coalesce({{ codigo_snake_case('possui_recurso_da_uniao') }}, 'nao_informado') as possui_recurso_da_uniao,
        carregado_em::timestamptz as carregado_em
    from deduplicado
    where posicao_repetida = 1
)

select * from renamed
