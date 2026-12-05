{#
  Chave normalizada da modalidade: sem acento, minuscula e sem pontuacao, hifen ou espaco ('Pregão - Eletrônico' e
  'PREGÃO ELETRÔNICO' viram 'pregaoeletronico'; o codigo snake_case das derivadas tambem). Nula quando o texto e vazio.
  Duas modalidades so conflitam quando as duas chaves existem e sao diferentes; se uma for nula o casamento fica so
  pelo numero. O espelho em TypeScript e chaveModalidadeLicitacaoSql (packages/db/src/queries/licitacao-empenhos.ts).
#}
{% macro chave_modalidade_licitacao(expressao) %}nullif(regexp_replace(lower({{ target.schema }}.unaccent(trim({{ expressao }}))), '[^a-z0-9]+', '', 'g'), ''){% endmacro %}
