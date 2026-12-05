-- Fato: licitacoes consolidadas de todos os portais

with licitacoes as (
    select
        portal_slug,
        ano,
        empresa_id,
        licitacao_numero,
        modalidade,
        objeto,
        discriminacao,
        valor,
        valor_estimado,
        valor_homologado,
        situacao,
        situacao_codigo,
        data_abertura,
        carona,
        fonte_objeto,
        link_sistema_origem,
        valor_empenhado_liquido,
        valor_liquidado,
        valor_pago
    from {{ ref('int_licitacoes') }}
)

select
    {{ dbt_utils.generate_surrogate_key(['portal_slug', 'ano', 'empresa_id', 'licitacao_numero']) }} as licitacao_id,
    portal_slug,
    ano,
    empresa_id,
    licitacao_numero,
    modalidade,
    objeto,
    discriminacao,
    valor::numeric(15, 2) as valor,
    valor_estimado::numeric(15, 2) as valor_estimado,
    valor_homologado::numeric(15, 2) as valor_homologado,
    situacao,
    situacao_codigo,
    data_abertura,
    carona,
    fonte_objeto,
    link_sistema_origem,
    valor_empenhado_liquido::numeric(15, 2) as valor_empenhado_liquido,
    valor_liquidado::numeric(15, 2) as valor_liquidado,
    valor_pago::numeric(15, 2) as valor_pago
from licitacoes
