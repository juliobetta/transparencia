-- Fato: texto de busca de cada licitacao, calculado uma vez para a busca global (indice GIN em busca_fts).
-- Junta o que a busca consulta: o objeto da licitacao, o orgao, o fornecedor dos itens homologados e, dos empenhos
-- do processo, fonte, programa, acao e o texto da descricao (onde aparece o que foi comprado quando nao ha itens).

{{ config(
    indexes=[
        {'columns': ['licitacao_id'], 'unique': true},
        {'columns': ['portal_slug', 'ano']},
        {'columns': ['busca_fts'], 'type': 'gin'}
    ]
) }}

with itens_por_licitacao as (
    select
        portal_slug,
        ano,
        licitacao_numero,
        string_agg(distinct fornecedor_nome, '; ') as fornecedor_nome,
        string_agg(distinct fornecedor_cpf_cnpj, ' ') as fornecedor_cpf_cnpj
    from {{ ref('fct_licitacoes_itens') }}
    where fornecedor_nome is not null
      and (
        situacao_item is null
        or situacao_item in ('homologado', 'adjudicado', '2', '1')
        or situacao_item not in ('5', 'cancelado', 'fracassado', 'deserto')
      )
    group by portal_slug, ano, licitacao_numero
),

empenhos_por_processo as (
    -- o ano do processo vem do sufixo do numero ('000480/26' e '480/2026' viram 2026); sem sufixo vale o ano do empenho
    select
        portal_slug,
        empresa_id,
        split_part(licitacao_numero, '/', 1) as licitacao_numero_limpo,
        coalesce(
            case
                when split_part(licitacao_numero, '/', 2) ~ '^[0-9]{2}$' then 2000 + split_part(licitacao_numero, '/', 2)::int
                when split_part(licitacao_numero, '/', 2) ~ '^[0-9]{4}$' then split_part(licitacao_numero, '/', 2)::int
            end,
            ano
        ) as ano_processo,
        (array_agg(fonte_recurso_desc order by empenhado_liquido desc) filter (where fonte_recurso_desc is not null and trim(fonte_recurso_desc) != ''))[1] as fonte_principal,
        string_agg(distinct fonte_recurso_desc, '; ') filter (where fonte_recurso_desc is not null and trim(fonte_recurso_desc) != '') as fontes_recursos,
        (array_agg(programa_nome order by empenhado_liquido desc) filter (where programa_nome is not null))[1] as principal_programa,
        (array_agg(projeto_atividade_nome order by empenhado_liquido desc) filter (where projeto_atividade_nome is not null))[1] as principal_acao,
        string_agg(distinct regexp_replace(trim(descricao), '[[:space:]]+', ' ', 'g'), ' ') filter (where descricao is not null and trim(descricao) != '') as descricoes_empenhos
    from {{ ref('fct_despesas') }}
    where licitacao_numero is not null
    group by 1, 2, 3, 4
),

base as (
    select
        l.licitacao_id,
        l.portal_slug,
        l.ano,
        l.licitacao_numero,
        i.fornecedor_nome,
        i.fornecedor_cpf_cnpj,
        o.orgao_nome,
        e.fonte_principal,
        e.fontes_recursos,
        e.principal_programa,
        e.principal_acao,
        e.descricoes_empenhos,
        coalesce(l.objeto, '') as objeto,
        coalesce(l.discriminacao, '') as discriminacao
    from {{ ref('fct_licitacoes') }} l
    left join {{ ref('dim_orgao') }} o
        on o.portal_slug = l.portal_slug
       and o.empresa_id = l.empresa_id
    left join itens_por_licitacao i
        on i.portal_slug = l.portal_slug
       and i.ano = l.ano
       and i.licitacao_numero = l.licitacao_numero
    left join empenhos_por_processo e
        on e.portal_slug = l.portal_slug
       and e.empresa_id = l.empresa_id
       and e.licitacao_numero_limpo = split_part(l.licitacao_numero, '/', 1)
       and e.ano_processo = l.ano
)

select
    licitacao_id,
    portal_slug,
    ano,
    licitacao_numero,
    fornecedor_nome,
    fornecedor_cpf_cnpj,
    orgao_nome,
    fonte_principal,
    fontes_recursos,
    principal_programa,
    principal_acao,
    to_tsvector('portuguese', {{ target.schema }}.unaccent(
        objeto || ' ' ||
        discriminacao || ' ' ||
        coalesce(licitacao_numero, '') || ' ' ||
        coalesce(fornecedor_nome, '') || ' ' ||
        coalesce(fornecedor_cpf_cnpj, '') || ' ' ||
        coalesce(orgao_nome, '') || ' ' ||
        coalesce(fonte_principal, '') || ' ' ||
        coalesce(fontes_recursos, '') || ' ' ||
        coalesce(principal_programa, '') || ' ' ||
        coalesce(principal_acao, '') || ' ' ||
        coalesce(descricoes_empenhos, '') || ' ' ||
        regexp_replace(regexp_replace(coalesce(fornecedor_nome, ''), '[-./]', ' ', 'g'), '[[:space:]]+', ' ', 'g')
    )) as busca_fts
from base
