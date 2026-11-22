{# Verdadeiro quando a receita do período destoa, em mais que `variacao_maxima` (% relativo), dos DOIS períodos vizinhos
   da mesma série (portal_slug e periodicidade, em ordem de ano e período). Nas pontas da série vale o único vizinho.
   A receita corrente líquida é soma de 12 meses e muda devagar: um valor que foge dos dois lados é erro de lançamento
   do ente na fonte, não fato. O parâmetro vem de seed_constantes_fiscais (domínio qualidade_dado). #}
{% macro receita_destoa_dos_vizinhos(valor, variacao_maxima) %}
{%- set janela = 'over (partition by portal_slug, periodicidade order by ano, periodo)' -%}
(
    {{ valor }} is not null
    and (lag({{ valor }}) {{ janela }} is not null or lead({{ valor }}) {{ janela }} is not null)
    and coalesce(abs({{ valor }} / nullif(lag({{ valor }}) {{ janela }}, 0) - 1) * 100 > {{ variacao_maxima }}, true)
    and coalesce(abs({{ valor }} / nullif(lead({{ valor }}) {{ janela }}, 0) - 1) * 100 > {{ variacao_maxima }}, true)
)
{% endmacro %}
