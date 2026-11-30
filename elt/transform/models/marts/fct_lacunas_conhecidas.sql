-- Fato: lacunas e divergencias conhecidas do portal (seed_lacunas_conhecidas), repetidas por portal.
-- texto_cidadao nasce no catalogo; {ano_inicial_historico} vira o ano inicial configurado, sem ano fixo no texto.
-- vigencia_fim nulo = lacuna ainda vigente.
-- rgf_ausente nasce por cidade: o Siconfi nao traz o RGF do periodo que ja deveria existir (periodo_no_prazo falso).
{{ config(
    materialized = 'view' if var('test_mode', false) else 'table'
) }}

with lacunas_do_catalogo as (
    select
        {{ dbt_utils.generate_surrogate_key(['p.portal_slug', 'l.codigo']) }} as id_registro,
        p.portal_slug,
        l.codigo,
        l.fonte,
        l.tipo,
        replace(l.texto_cidadao, '{ano_inicial_historico}', '{{ var("ano_inicial_historico", 2021) }}') as texto_cidadao,
        l.vigencia_inicio::date as vigencia_inicio,
        nullif(l.vigencia_fim::text, '')::date as vigencia_fim
    from {{ ref('dim_portais') }} p
    cross join {{ ref('seed_lacunas_conhecidas') }} l
),

lacunas_de_rgf_ausente as (
    select
        {{ dbt_utils.generate_surrogate_key(['c.portal_slug', "'rgf_ausente'"]) }} as id_registro,
        c.portal_slug,
        'rgf_ausente' as codigo,
        c.fonte,
        'lacuna' as tipo,
        'O Siconfi, onde as prefeituras enviam o Relatório de Gestão Fiscal (RGF), não traz o RGF depois do período encerrado em '
            || to_char(c.periodo_mais_recente_fim, 'DD/MM/YYYY')
            || '. Por isso, as telas de dívida e de pessoal mostram os períodos até essa data e ainda não têm o mais recente.' as texto_cidadao,
        c.periodo_mais_recente_fim as vigencia_inicio,
        null::date as vigencia_fim
    from {{ ref('fct_coletas_por_fonte') }} c
    where c.fonte = 'siconfi_rgf'
        and c.periodo_mais_recente_fim is not null
        and not c.periodo_no_prazo
)

select * from lacunas_do_catalogo
union all
select * from lacunas_de_rgf_ausente
