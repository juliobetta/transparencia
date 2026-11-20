-- Staging: licitações do TCE-RJ. Uma linha por (portal_slug, ano, hash_conteudo), como nos contratos.

with source as (
    select * from {{ source('raw_tcerj', 'licitacoes') }}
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
        quantidade_linhas_repetidas,
        nullif(trim(unidade), '') as unidade_gestora,
        nullif(trim(mes), '')::integer as mes,
        coalesce({{ codigo_snake_case('modalidade') }}, 'nao_informada') as modalidade,
        coalesce({{ codigo_snake_case('tipo') }}, 'nao_informado') as tipo_licitacao,
        nullif(trim(processo_licitatorio), '') as processo_licitatorio,
        nullif(trim(numero_edital), '') as numero_edital,
        nullif(trim(publicacao_oficial), '') as veiculo_publicacao,
        {{ data_iso_valida('left(trim(data_publicacao_oficial), 10)') }} as data_publicacao_oficial,
        {{ data_iso_valida('left(trim(data_homologacao), 10)') }} as data_homologacao,
        {{ data_iso_valida('left(trim(data_publicacao_edital), 10)') }} as data_publicacao_edital,
        nullif(trim(objeto), '') as objeto,
        case when trim(valor_estimado) ~ '^-?[0-9]+(\.[0-9]+)?$' then trim(valor_estimado)::numeric(15, 2) end as valor_estimado,
        {{ codigo_snake_case('adiado_sine_die') }} = 'sim' as adiada_sem_data,
        {{ codigo_snake_case('orcamento_sigiloso') }} = 'sim' as orcamento_sigiloso,
        case when trim(percentual_recursos_uniao) ~ '^-?[0-9]+(\.[0-9]+)?$' then trim(percentual_recursos_uniao)::numeric(7, 2) end as percentual_recursos_uniao,
        carregado_em::timestamptz as carregado_em
    from deduplicado
    where posicao_repetida = 1
)

select * from renamed
