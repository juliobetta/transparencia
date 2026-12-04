{#
  Resolve o CNPJ publicado no PNCP para (portal_slug, empresa_id) usando só o cadastro:
  primeiro as entidades dos seeds de órgãos, depois o `cnpj_prefeitura` do cadastro de portais (com o `empresa_padrao`
  do portal como empresa_id, pois os marts de licitações exigem empresa_id; o contrato do cadastro garante que
  `cnpj_prefeitura` só existe junto de `empresa_padrao`).
  CNPJ sem cadastro devolve portal_slug nulo (a linha sai dos marts): nunca cai em outra cidade.
#}
{% macro pncp_orgaos_por_cnpj() %}
    select distinct on (cnpj_clean)
        portal_slug,
        empresa_id,
        cnpj_clean
    from (
        select
            portal_slug,
            empresa_id,
            regexp_replace(cnpj, '[^0-9]', '', 'g') as cnpj_clean,
            0 as prioridade
        from {{ ref('int_orgaos_consolidadas') }}
        where cnpj is not null

        union all

        select
            portal_slug,
            trim(empresa_padrao) as empresa_id,
            regexp_replace(cnpj_prefeitura, '[^0-9]', '', 'g') as cnpj_clean,
            1 as prioridade
        from {{ ref('seed_portais') }}
        where nullif(trim(cnpj_prefeitura), '') is not null
          and nullif(trim(empresa_padrao), '') is not null
    ) origem
    where cnpj_clean <> ''
    order by cnpj_clean, prioridade, portal_slug
{% endmacro %}
