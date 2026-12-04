{#
    O periodo mais recente publicado ainda e o esperado na data de referencia: o prazo e o fim do periodo + a duracao do
    periodo + os dias de prazo. Duracao em meses de calendario por granularidade (unica ocorrencia, estrutura da
    periodicidade): dia 0, mes 1, bimestre 2, quadrimestre 4, semestre 6. Os dias de prazo vem de quem chama, na ordem
    prazo_regua_dias, defasagem_publicacao_dias, tolerancia_dias (seed_fontes_coleta); a defasagem exibida nas telas
    nao muda. Sem folga para periodo do ano corrente; granularidade desconhecida ou fim nulo nunca esta no prazo.
#}
{% macro periodo_no_prazo(periodo_fim, granularidade, prazo_dias, data_referencia='current_date') %}
coalesce(
    {{ data_referencia }} <= (
        {{ periodo_fim }} + make_interval(
            months => case {{ granularidade }}
                when 'dia' then 0
                when 'mes' then 1
                when 'bimestre' then 2
                when 'quadrimestre' then 4
                when 'semestre' then 6
            end
        )
    )::date + {{ prazo_dias }},
    false
)
{% endmacro %}
