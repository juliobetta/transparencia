-- Staging: compras do PNCP
-- Casts text → numeric/date/integer e padroniza nomes de colunas em snake_case.

with source as (
    select * from {{ source('raw_pncp', 'compras') }}
),

orgaos_dedup as (
    {{ pncp_orgaos_por_cnpj() }}
),

renamed as (
    select
        nullif(trim(numero_controle_pncp::text), '') as numero_controle_pncp,
        nullif(trim(cnpj_orgao::text), '') as cnpj_orgao,
        nullif(trim(ano_compra::text), '')::integer as ano_compra,
        nullif(trim(sequencial_compra::text), '')::integer as sequencial_compra,
        nullif(trim(numero_compra::text), '') as numero_compra,
        nullif(trim(processo::text), '') as processo,
        nullif(trim(objeto_compra::text), '') as objeto_compra,
        nullif(trim(link_sistema_origem::text), '') as link_sistema_origem,
        nullif(trim(modalidade_id::text), '')::integer as modalidade_id,
        nullif(trim(modalidade_nome::text), '') as modalidade_nome,
        nullif(trim(situacao_compra_id::text), '')::integer as situacao_compra_id,
        nullif(trim(situacao_compra_nome::text), '') as situacao_compra_nome,
        case
            when nullif(trim(data_publicacao_pncp::text), '') is null then null
            when trim(data_publicacao_pncp::text) ~ '^\d{4}-\d{2}-\d{2}' then left(trim(data_publicacao_pncp::text), 10)::date
            when trim(data_publicacao_pncp::text) ~ '^(0[1-9]|[12][0-9]|3[01])/(0[1-9]|1[0-2])/\d{4}' then to_date(left(trim(data_publicacao_pncp::text), 10), 'DD/MM/YYYY')
            else null
        end as data_publicacao_pncp,
        case
            when nullif(trim(data_abertura_proposta::text), '') is null then null
            when trim(data_abertura_proposta::text) ~ '^\d{4}-\d{2}-\d{2}' then left(trim(data_abertura_proposta::text), 10)::date
            when trim(data_abertura_proposta::text) ~ '^(0[1-9]|[12][0-9]|3[01])/(0[1-9]|1[0-2])/\d{4}' then to_date(left(trim(data_abertura_proposta::text), 10), 'DD/MM/YYYY')
            else null
        end as data_abertura_proposta,
        case
            when trim(valor_total_estimado::text) ~ '^[0-9]+(\.[0-9]+)?$' then trim(valor_total_estimado::text)::numeric(15, 2)
            when replace(replace(trim(valor_total_estimado::text), '.', ''), ',', '.') ~ '^[0-9]+(\.[0-9]+)?$' then replace(replace(trim(valor_total_estimado::text), '.', ''), ',', '.')::numeric(15, 2)
            else null
        end as valor_total_estimado,
        case
            when trim(valor_total_homologado::text) ~ '^[0-9]+(\.[0-9]+)?$' then trim(valor_total_homologado::text)::numeric(15, 2)
            when replace(replace(trim(valor_total_homologado::text), '.', ''), ',', '.') ~ '^[0-9]+(\.[0-9]+)?$' then replace(replace(trim(valor_total_homologado::text), '.', ''), ',', '.')::numeric(15, 2)
            else null
        end as valor_total_homologado,
        nullif(trim(informacao_complementar::text), '') as informacao_complementar,
        nullif(trim(srp::text), '') as srp,
        nullif(trim(razao_social_orgao::text), '') as razao_social_orgao,
        nullif(trim(nome_unidade_orgao::text), '') as nome_unidade_orgao,
        nullif(trim(data_atualizacao_global::text), '') as data_atualizacao_global
    from source
)

select
    r.numero_controle_pncp,
    r.cnpj_orgao,
    o.portal_slug,
    o.empresa_id,
    r.ano_compra,
    r.sequencial_compra,
    r.numero_compra,
    r.processo,
    r.objeto_compra,
    r.link_sistema_origem,
    r.modalidade_id,
    r.modalidade_nome,
    m.modalidade as modalidade_codigo,
    r.situacao_compra_id,
    r.situacao_compra_nome,
    r.data_publicacao_pncp,
    r.data_abertura_proposta,
    r.valor_total_estimado,
    r.valor_total_homologado,
    r.informacao_complementar,
    r.srp,
    r.razao_social_orgao,
    r.nome_unidade_orgao,
    r.data_atualizacao_global
from renamed r
left join {{ ref('seed_pncp_modalidades') }} m
    on m.modalidade_id = r.modalidade_id
left join orgaos_dedup o
    on o.cnpj_clean = regexp_replace(coalesce(r.cnpj_orgao, ''), '[^0-9]', '', 'g')
