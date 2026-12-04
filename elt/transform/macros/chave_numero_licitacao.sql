{#
  Chave normalizada do numero de uma licitacao: so o numero, sem zeros a esquerda e sem o ano ('000121', '121',
  '000121/26' e '121/2026' viram '121'). Nulo quando o texto nao e so numero (ex.: 'PE 099/2025'). O ano e sempre
  comparado a parte, junto com portal_slug.
#}
{% macro chave_numero_licitacao(expressao) %}(regexp_match(trim({{ expressao }}), '^0*([0-9]+)(?:/[0-9]{2,4})?$'))[1]{% endmacro %}
