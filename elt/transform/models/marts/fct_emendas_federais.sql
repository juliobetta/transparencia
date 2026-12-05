-- Fato: emendas parlamentares federais do município, uma linha por (portal_slug, codigo_emenda). Origem federal;
-- nunca somada à estadual nem à municipal, e os estágios (empenhado, liquidado, pago) nunca são somados entre si.
-- empenhado/liquidado/pago_emenda vêm do arquivo principal só quando a localidade da emenda é o município; emenda
-- Múltipla (o principal traz o total de vários municípios) fica nula ("não informado por município"), sem rateio.
-- codigo_funcao/nome_funcao (função orçamentária, ex.: 10 Saúde) vêm só do arquivo principal: emenda Múltipla ou com
-- mais de uma função fica sem função.
-- recebido_favorecido é o que as entidades públicas municipais receberam (data do pagamento em PorFavorecido);
-- recebido_outros_favorecidos é o que foi pago na cidade a empresas e entidades privadas.
{{ config(
    materialized = 'view' if var('test_mode', false) else 'table'
) }}

-- Linha sem codigo de emenda de 12 digitos (ex.: "Sem informação") fica fora: nao da para dizer de qual emenda e, e nunca entra na soma de outra.
with principal as (
    select
        portal_slug,
        codigo_emenda,
        min(tipo_emenda) as tipo_emenda,
        min(ano_emenda) as ano_emenda,
        -- Emenda com mais de uma função nas linhas do município fica sem função ("outras"), sem escolher uma.
        -- Autor (parlamentar, bancada ou comissão que indicou a emenda; não é quem recebeu). Mais de um autor na
        -- mesma emenda: todos os nomes distintos, em ordem alfabética, separados por "; ".
        string_agg(distinct nome_autor_emenda, '; ' order by nome_autor_emenda) as nome_autor_emenda,
        -- Finalidade registrada pela União: com mais de uma na mesma emenda, todas, em ordem alfabética, separadas por "; ".
        string_agg(distinct nome_subfuncao, '; ' order by nome_subfuncao) as nome_subfuncao,
        string_agg(distinct nome_programa, '; ' order by nome_programa) as nome_programa,
        string_agg(distinct nome_acao, '; ' order by nome_acao) as nome_acao,
        case when count(distinct codigo_funcao) = 1 then min(codigo_funcao) end as codigo_funcao,
        case when count(distinct codigo_funcao) = 1 then min(nome_funcao) end as nome_funcao,
        sum(empenhado_emenda) as empenhado_emenda,
        sum(liquidado_emenda) as liquidado_emenda,
        sum(pago_emenda) as pago_emenda,
        max(data_arquivo) as data_arquivo
    from {{ ref('stg_emendas_federais__principal') }} as principal_linha
    where codigo_emenda_identificado
        -- O ano do pagamento decide: emenda antiga so entra se foi paga no periodo (existe em PorFavorecido).
        and (
            coalesce(ano_emenda, substring(codigo_emenda from '^[0-9]{4}')::integer) >= {{ var('ano_inicial_historico') }}
            or exists (
                select 1
                from {{ ref('stg_emendas_federais__por_favorecido') }} as pagamento
                where pagamento.portal_slug = principal_linha.portal_slug
                    and pagamento.codigo_emenda = principal_linha.codigo_emenda
            )
        )
    group by portal_slug, codigo_emenda
),

favorecido as (
    select
        portal_slug,
        codigo_emenda,
        min(tipo_emenda) as tipo_emenda,
        sum(recebido_favorecido) filter (where favorecido_ente_municipal) as recebido_favorecido,
        sum(recebido_favorecido) filter (where not favorecido_ente_municipal) as recebido_outros_favorecidos,
        min(mes_pagamento) as primeiro_mes_recebimento,
        max(mes_pagamento) as ultimo_mes_recebimento,
        max(data_arquivo) as data_arquivo
    from {{ ref('stg_emendas_federais__por_favorecido') }}
    where codigo_emenda_identificado
    group by portal_slug, codigo_emenda
),

plano as (
    select
        portal_slug,
        codigo_emenda,
        count(distinct plano_acao) filter (where situacao_plano_acao <> 'impedido') as quantidade_planos,
        min(objeto_plano) filter (where situacao_plano_acao <> 'impedido') as objeto_plano,
        max(data_arquivo) as data_arquivo
    from {{ ref('stg_emendas_federais__plano_transferencia_especial') }}
    where codigo_emenda_identificado
    group by portal_slug, codigo_emenda
)

select
    coalesce(principal.portal_slug, favorecido.portal_slug) as portal_slug,
    coalesce(principal.codigo_emenda, favorecido.codigo_emenda) as codigo_emenda,
    'federal' as origem,
    coalesce(principal.tipo_emenda, favorecido.tipo_emenda) as tipo_emenda,
    coalesce(principal.ano_emenda, left(coalesce(principal.codigo_emenda, favorecido.codigo_emenda), 4)::integer) as ano_emenda,
    principal.nome_autor_emenda,
    principal.nome_subfuncao,
    principal.nome_programa,
    principal.nome_acao,
    principal.codigo_funcao,
    principal.nome_funcao,
    principal.codigo_emenda is not null as valor_informado_por_municipio,
    principal.empenhado_emenda,
    principal.liquidado_emenda,
    principal.pago_emenda,
    favorecido.recebido_favorecido,
    favorecido.recebido_outros_favorecidos,
    favorecido.primeiro_mes_recebimento,
    favorecido.ultimo_mes_recebimento,
    plano.quantidade_planos,
    plano.objeto_plano,
    greatest(principal.data_arquivo, favorecido.data_arquivo, plano.data_arquivo) as data_arquivo
from principal
full outer join favorecido
    on principal.portal_slug = favorecido.portal_slug and principal.codigo_emenda = favorecido.codigo_emenda
left join plano
    on plano.portal_slug = coalesce(principal.portal_slug, favorecido.portal_slug)
    and plano.codigo_emenda = coalesce(principal.codigo_emenda, favorecido.codigo_emenda)
