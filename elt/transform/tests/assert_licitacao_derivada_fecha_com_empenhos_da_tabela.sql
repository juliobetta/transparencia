-- O card da licitacao derivada (int_licitacoes) e a tabela "Empenhos do processo" do modal (getEmpenhosDoProcesso)
-- precisam somar o mesmo valor: mesmo portal, entidade, ano do processo (2000+YY), formato 'NNNNNN/YY', chave numerica e modalidade compativel.
-- Devolve as licitacoes derivadas cujo card diverge da soma dos empenhos que a tabela lista.
select
    l.portal_slug,
    l.ano,
    l.empresa_id,
    l.licitacao_numero,
    l.valor_empenhado_liquido as valor_card,
    t.valor_tabela
from {{ ref('fct_licitacoes') }} l
left join lateral (
    select sum(d.empenhado_liquido) as valor_tabela
    from {{ ref('fct_despesas') }} d
    where d.portal_slug = l.portal_slug
      and d.empresa_id = l.empresa_id
      and d.licitacao_numero ~ '^[0-9]{6}/[0-9]{2}$'
      and 2000 + split_part(d.licitacao_numero, '/', 2)::integer = l.ano
      and {{ chave_numero_licitacao('d.licitacao_numero') }} = {{ chave_numero_licitacao('l.licitacao_numero') }}
      and (
          {{ chave_modalidade_licitacao('d.licitacao_modalidade') }} is null
          or {{ chave_modalidade_licitacao('l.modalidade') }} is null
          or {{ chave_modalidade_licitacao('d.licitacao_modalidade') }} = {{ chave_modalidade_licitacao('l.modalidade') }}
      )
) t on true
where l.fonte_objeto = 'empenhos_do_portal'
  and l.valor_empenhado_liquido is distinct from t.valor_tabela
