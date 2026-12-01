-- Staging: itens de compras do PNCP
-- Casts text → numeric/integer e padroniza quantidades e valores.

with source as (
    select * from (
        {{ pncp_origens('itens', ['numero_controle_pncp', 'cnpj_orgao', 'ano_compra', 'sequencial_compra', 'numero_compra', 'numero_item', 'descricao', 'material_ou_servico', 'quantidade', 'unidade_medida', 'valor_unitario_estimado', 'valor_total_estimado', 'situacao_item', 'criterio_julgamento', 'data_extracao']) }}
    ) origens
    where origem_dado = 'api_pncp'
        or not exists (
            select 1
            from ({{ pncp_compras_da_api() }}) api
            where api.cnpj_clean = regexp_replace(coalesce(origens.cnpj_orgao, ''), '[^0-9]', '', 'g')
                and api.ano_compra = nullif(trim(origens.ano_compra), '')
                and api.sequencial_compra = nullif(trim(origens.sequencial_compra), '')
        )
),

orgaos_dedup as (
    {{ pncp_orgaos_por_cnpj() }}
),

portais_ibge as (
    {{ pncp_portais_por_ibge() }}
),

renamed as (
    select
        nullif(trim(numero_controle_pncp::text), '') as numero_controle_pncp,
        nullif(trim(cnpj_orgao::text), '') as cnpj_orgao,
        nullif(trim(ano_compra::text), '')::integer as ano_compra,
        nullif(trim(sequencial_compra::text), '')::integer as sequencial_compra,
        nullif(trim(numero_compra::text), '') as numero_compra,
        nullif(trim(numero_item::text), '')::integer as numero_item,
        nullif(trim(descricao::text), '') as descricao,
        nullif(trim(material_ou_servico::text), '') as material_ou_servico,
        case
            when trim(quantidade::text) ~ '^[0-9]+(\.[0-9]+)?$' then trim(quantidade::text)::numeric(15, 4)
            when replace(replace(trim(quantidade::text), '.', ''), ',', '.') ~ '^[0-9]+(\.[0-9]+)?$' then replace(replace(trim(quantidade::text), '.', ''), ',', '.')::numeric(15, 4)
            else null
        end as quantidade,
        nullif(trim(unidade_medida::text), '') as unidade_medida,
        case
            when trim(valor_unitario_estimado::text) ~ '^[0-9]+(\.[0-9]+)?$' then trim(valor_unitario_estimado::text)::numeric(15, 4)
            when replace(replace(trim(valor_unitario_estimado::text), '.', ''), ',', '.') ~ '^[0-9]+(\.[0-9]+)?$' then replace(replace(trim(valor_unitario_estimado::text), '.', ''), ',', '.')::numeric(15, 4)
            else null
        end as valor_unitario_estimado,
        case
            when trim(valor_total_estimado::text) ~ '^[0-9]+(\.[0-9]+)?$' then trim(valor_total_estimado::text)::numeric(15, 2)
            when replace(replace(trim(valor_total_estimado::text), '.', ''), ',', '.') ~ '^[0-9]+(\.[0-9]+)?$' then replace(replace(trim(valor_total_estimado::text), '.', ''), ',', '.')::numeric(15, 2)
            else null
        end as valor_total_estimado,
        nullif(trim(situacao_item::text), '') as situacao_item,
        nullif(trim(criterio_julgamento::text), '') as criterio_julgamento,
        origem_dado,
        prioridade_origem,
        lpad(nullif(trim(cod_ibge::text), ''), 7, '0') as cod_ibge
    from source
)

select distinct on (r.cnpj_orgao, r.ano_compra, r.sequencial_compra, r.numero_item)
    r.numero_controle_pncp,
    r.cnpj_orgao,
    coalesce(o.portal_slug, pt.portal_slug) as portal_slug,
    coalesce(o.empresa_id, pt.empresa_id) as empresa_id,
    r.origem_dado,
    r.ano_compra,
    r.sequencial_compra,
    r.numero_compra,
    r.numero_item,
    r.descricao,
    r.material_ou_servico,
    r.quantidade,
    r.unidade_medida,
    r.valor_unitario_estimado,
    r.valor_total_estimado,
    r.situacao_item,
    r.criterio_julgamento
from renamed r
left join orgaos_dedup o
    on r.origem_dado = 'api_pncp'
    and o.cnpj_clean = regexp_replace(coalesce(r.cnpj_orgao, ''), '[^0-9]', '', 'g')
left join portais_ibge pt
    on r.origem_dado = 'repositorio_comprasgov'
    and pt.cod_ibge = r.cod_ibge
-- o raw traz o mesmo item com o número de controle curto (CNPJ-11/2026) e longo (CNPJ-1-000011/2026);
-- fica o longo, que é o formato de stg_pncp__compras
order by r.cnpj_orgao, r.ano_compra, r.sequencial_compra, r.numero_item, r.prioridade_origem, (r.numero_controle_pncp ~ '-1-') desc
