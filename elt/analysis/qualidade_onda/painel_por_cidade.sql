-- Painel de qualidade por cidade (somente leitura): insumo da decisao "fica no ar" de cada onda.
-- Parametro :portais = slugs separados por virgula; vazio = todas as cidades. Rode por `relatorio_qualidade_onda.py`
-- (ele recusa banco fora do localhost). "Periodo no prazo": o periodo mais recente publicado ainda e o esperado hoje, ou
-- seja, o proximo periodo (fim + duracao em meses de calendario: bimestre 2, quadrimestre 4, semestre 6) so vence apos a
-- defasagem de publicacao da fonte (defasagem_publicacao_dias de seed_fontes_coleta). So quando o catalogo nao informa
-- a defasagem (hoje o SIOPS) a tolerancia da fonte faz o papel de folga; com defasagem, a tolerancia (frescor de coleta,
-- nao prazo de publicacao) fica fora da regra (revisao do contador-publico).
-- Decisao do Julio: fonte com periodo que termina no ano corrente tambem conta como presente, mesmo fora da janela
-- (a janela continua valendo para o periodo do ano anterior). Ainda nao revisada pelo contador-publico.
-- Granularidade desconhecida nunca esta no prazo (salvo o periodo do ano corrente). O prazo legal de transmissao ao SIOPS nao foi verificado.
-- siops_periodos_com_divergencia_entre_vias: anos RECENTES (a partir de ano_recente_inicial da cidade) em que as duas vias
-- do indicador 3.1 (transferencias do SUS) divergem acima do limiar da tela (fct_saude_minimo_constitucional); a regua
-- exige excecao nesses casos. siops_periodos_antigos_com_divergencia: os anteriores, que nao bloqueiam (a tela os oculta).
with portais as (
    select portal_slug, cod_ibge
    from analytics.dim_portais
    where :portais = '' or portal_slug = any(string_to_array(:portais, ','))
),
fontes as (
    select
        portal_slug,
        fonte,
        situacao_monitoramento,
        ultima_coleta_total_linhas,
        periodo_mais_recente_fim,
        granularidade_periodo,
        periodo_no_prazo
    from analytics.fct_coletas_por_fonte
    where fonte in ('siconfi_rgf', 'siops', 'siope', 'siconfi_msc', 'tce_estadual')
),
outras_fontes_fiscais as (
    select portal_slug, count(*) filter (where periodo_no_prazo) as total_no_prazo
    from fontes
    where fonte in ('siconfi_msc', 'siope', 'tce_estadual') and coalesce(ultima_coleta_total_linhas, 0) > 0
    group by portal_slug
),
divergencia_siops as (
    select
        s.portal_slug,
        count(*) filter (
            where s.divergencia_transferencias_acima_do_limiar and coalesce(s.ano >= q.ano_recente_inicial, true)
        ) as periodos_divergentes,
        count(*) filter (
            where s.divergencia_transferencias_acima_do_limiar and coalesce(s.ano < q.ano_recente_inicial, false)
        ) as periodos_antigos_divergentes
    from analytics.fct_saude_minimo_constitucional s
    left join analytics.fct_qualidade_por_cidade q
        on q.portal_slug = s.portal_slug
    group by s.portal_slug
),
codigos as (
    select portal_slug, cod_ibge, count(*) over (partition by cod_ibge) as portais_com_o_mesmo_codigo
    from analytics.dim_portais
)
select
    p.portal_slug,
    p.cod_ibge,
    (p.cod_ibge is null or c.portais_com_o_mesmo_codigo > 1) as cod_ibge_orfao_ou_repetido,
    coalesce(q.periodos_pessoal_total, 0) as periodos_pessoal_total,
    coalesce(q.periodos_divida_total, 0) as periodos_divida_total,
    coalesce(q.periodos_pessoal_a_conferir, 0) as periodos_pessoal_a_conferir,
    coalesce(q.periodos_divida_a_conferir, 0) as periodos_divida_a_conferir,
    coalesce(q.series_pessoal_curtas, 0) as series_pessoal_curtas,
    coalesce(q.fontes_ausentes, array[]::text[]) as fontes_ausentes,
    coalesce(rgf.situacao_monitoramento, 'sem_registro') <> 'sem_registro'
        and coalesce(q.periodos_pessoal_total, 0) > 0
        and coalesce(q.periodos_divida_total, 0) > 0
        and coalesce(rgf.periodo_no_prazo, false) as rgf_presente,
    coalesce(ofi.total_no_prazo, 0) as outras_fontes_fiscais_no_prazo,
    rgf.periodo_mais_recente_fim as rgf_periodo_mais_recente_fim,
    rgf.granularidade_periodo as rgf_granularidade_periodo,
    coalesce(siops.situacao_monitoramento, 'sem_registro') <> 'sem_registro'
        and coalesce(siops.ultima_coleta_total_linhas, 0) > 0
        and coalesce(siops.periodo_no_prazo, false) as siops_presente,
    siops.periodo_mais_recente_fim as siops_periodo_mais_recente_fim,
    coalesce(d.periodos_divergentes, 0) as siops_periodos_com_divergencia_entre_vias,
    coalesce(d.periodos_antigos_divergentes, 0) as siops_periodos_antigos_com_divergencia,
    q.ano_referencia_rgf,
    q.ano_recente_inicial,
    coalesce(siope.situacao_monitoramento, 'sem_registro') <> 'sem_registro'
        and coalesce(siope.ultima_coleta_total_linhas, 0) > 0 as siope_presente
from portais p
left join codigos c
    on c.portal_slug = p.portal_slug
left join analytics.fct_qualidade_por_cidade q
    on q.portal_slug = p.portal_slug
left join fontes rgf
    on rgf.portal_slug = p.portal_slug and rgf.fonte = 'siconfi_rgf'
left join outras_fontes_fiscais ofi
    on ofi.portal_slug = p.portal_slug
left join fontes siops
    on siops.portal_slug = p.portal_slug and siops.fonte = 'siops'
left join fontes siope
    on siope.portal_slug = p.portal_slug and siope.fonte = 'siope'
left join divergencia_siops d
    on d.portal_slug = p.portal_slug
order by p.portal_slug
