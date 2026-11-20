-- Fato: licitações que a Prefeitura declara ao TCE-RJ. Dado declarado pelo município, nunca somado ao PNCP.
{{ config(
    materialized = 'view' if var('test_mode', false) else 'table'
) }}

select
    portal_slug,
    ano,
    id_registro,
    unidade_gestora,
    mes,
    modalidade,
    tipo_licitacao,
    processo_licitatorio,
    numero_edital,
    veiculo_publicacao,
    data_publicacao_oficial,
    data_homologacao,
    data_publicacao_edital,
    objeto,
    valor_estimado,
    adiada_sem_data,
    orcamento_sigiloso,
    percentual_recursos_uniao,
    quantidade_linhas_repetidas,
    carregado_em
from {{ ref('stg_tcerj__licitacoes') }}
