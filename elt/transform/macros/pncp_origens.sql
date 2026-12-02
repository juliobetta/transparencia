{#
  Origens das compras do PNCP com as mesmas colunas do raw: `repositorio_comprasgov` (raw_comprasgov, por município,
  todas as cidades) e, só com `usar_api_pncp: true`, `api_pncp` (raw_pncp, por CNPJ da Prefeitura). A API está desligada
  por padrão (lenta demais); com as duas ligadas, `prioridade_origem` menor vence (a API é a fonte direta).
  `cod_ibge` só existe no repositório; na API é nulo.
#}
{% macro pncp_origem_principal() %}{{ "'api_pncp'" if var('usar_api_pncp', false) else "'repositorio_comprasgov'" }}{% endmacro %}

{% macro pncp_origens(tabela, colunas) %}
    {% if var('usar_api_pncp', false) %}
    select
        {% for coluna in colunas %}{{ coluna }}::text as {{ coluna }},{% endfor %}
        null::text as cod_ibge,
        'api_pncp' as origem_dado,
        0 as prioridade_origem
    from {{ source('raw_pncp', tabela) }}

    union all
    {% endif %}

    select
        {% for coluna in colunas %}{{ coluna }}::text as {{ coluna }},{% endfor %}
        cod_ibge::text as cod_ibge,
        'repositorio_comprasgov' as origem_dado,
        1 as prioridade_origem
    from {{ source('raw_comprasgov', tabela) }}
{% endmacro %}

{#
  Compras que a API já cobre, por (CNPJ, ano, sequencial): o item/resultado do repositório dessa compra é descartado
  para a API vencer por compra inteira, sem misturar itens das duas origens.
#}
{% macro pncp_compras_da_api() %}
    {% if not var('usar_api_pncp', false) %}
    select null::text as cnpj_clean, null::text as ano_compra, null::text as sequencial_compra where false
    {% else %}
    select distinct
        regexp_replace(coalesce(cnpj_orgao, ''), '[^0-9]', '', 'g') as cnpj_clean,
        nullif(trim(ano_compra::text), '') as ano_compra,
        nullif(trim(sequencial_compra::text), '') as sequencial_compra
    from {{ source('raw_pncp', 'compras') }}
    union
    select distinct
        regexp_replace(coalesce(cnpj_orgao, ''), '[^0-9]', '', 'g'),
        nullif(trim(ano_compra::text), ''),
        nullif(trim(sequencial_compra::text), '')
    from {{ source('raw_pncp', 'itens') }}
    {% endif %}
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
