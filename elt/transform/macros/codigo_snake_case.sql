{# Texto de exibição -> código lowercase snake_case sem acento (Regra 10). Tira o ano da lei "(LEI 14.133/2021)" e os pontos do número. #}
{% macro codigo_snake_case(coluna) %}
nullif(
    trim(both '_' from regexp_replace(
        replace(
            regexp_replace({{ target.schema }}.unaccent(lower(trim({{ coluna }}))), '(lei [0-9.]+)/[0-9]{4}', '\1'),
            '.',
            ''
        ),
        '[^a-z0-9]+',
        '_',
        'g'
    )),
    ''
)
{% endmacro %}
