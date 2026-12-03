{#
  Compras do PNCP com as mesmas colunas do raw: so o repositorio do ComprasGov (raw_comprasgov, por municipio,
  todas as cidades). A API do PNCP (raw_pncp) saiu do pipeline por ser lenta demais; as tabelas raw_pncp seguem no banco.
#}
{% macro pncp_origens(tabela, colunas) %}
    select
        {% for coluna in colunas %}{{ coluna }}::text as {{ coluna }},{% endfor %}
        cod_ibge::text as cod_ibge,
        'repositorio_comprasgov' as origem_dado
    from {{ source('raw_comprasgov', tabela) }}
{% endmacro %}

{# Município (portal_slug e empresa_id) de uma linha do repositório, pelo cod_ibge do cadastro comparado com lpad 7. #}
{% macro pncp_portais_por_ibge() %}
    select
        portal_slug,
        trim(empresa_padrao) as empresa_id,
        lpad(trim(cod_ibge::text), 7, '0') as cod_ibge
    from {{ ref('seed_portais') }}
    where nullif(trim(cod_ibge::text), '') is not null
{% endmacro %}
