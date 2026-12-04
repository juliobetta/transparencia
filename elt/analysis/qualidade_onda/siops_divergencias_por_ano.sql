-- Anos em que as duas vias do indicador 3.1 do SIOPS divergem acima do limiar da tela (somente leitura), um por linha.
-- Parametro :portais = slugs separados por virgula; vazio = todas as cidades. periodo_recente segue o ano de referencia
-- da cidade (fct_qualidade_por_cidade): so ano recente bloqueia, o antigo fica oculto na tela com o motivo.
select
    s.portal_slug,
    s.ano,
    s.percentual_transferencias_saude as via_consulta_por_ano,
    s.percentual_transferencias_saude_tabnet as via_tabnet,
    abs(s.percentual_transferencias_saude_tabnet - s.percentual_transferencias_saude) as diferenca_pontos,
    coalesce(s.ano >= q.ano_recente_inicial, true) as periodo_recente
from analytics.fct_saude_minimo_constitucional s
left join analytics.fct_qualidade_por_cidade q
    on q.portal_slug = s.portal_slug
where s.divergencia_transferencias_acima_do_limiar
    and (:portais = '' or s.portal_slug = any(string_to_array(:portais, ',')))
order by s.portal_slug, s.ano
