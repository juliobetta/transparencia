with rgf as (
    select * from {{ ref('stg_siconfi__rgf') }}
),

portais as (
    select portal_slug, cod_ibge from {{ ref('dim_portais') }}
),

por_periodo as (
    select
        r.portal_slug,
        r.ano,
        r.periodicidade,
        r.periodo,
        -- max() colapsa linhas repetidas do mesmo período (ex.: retificação com a mesma chave); o ente entrega só um tipo de RGF.
        max(r.valor) filter (where r.cod_conta = 'DespesaComPessoalTotal' and r.coluna = 'Valor') as despesa_pessoal_12_meses,
        max(r.valor) filter (where r.cod_conta = 'ReceitaCorrenteLiquidaAjustada' and r.coluna = 'Valor') as receita_corrente_liquida_ajustada,
        max(r.valor) filter (where r.cod_conta = 'DespesaComPessoalTotal' and r.coluna = '% sobre a RCL Ajustada') as percentual_despesa_pessoal
    from rgf r
    inner join portais p
        on p.portal_slug = r.portal_slug
        and p.cod_ibge = r.cod_ibge
    group by r.portal_slug, r.ano, r.periodicidade, r.periodo
),

publicada as (
    select * from por_periodo
    where despesa_pessoal_12_meses is not null
        and receita_corrente_liquida_ajustada is not null
        and percentual_despesa_pessoal is not null
),

com_parametros as (
    select
        p.*,
        variacao.valor_num as variacao_maxima_receita_percentual,
        plausivel.valor_num as percentual_pessoal_maximo_plausivel
    from publicada p
    left join {{ ref('seed_constantes_fiscais') }} variacao
        on variacao.dominio = 'qualidade_dado'
        and variacao.chave = 'variacao_maxima_receita_vizinhos_percentual'
        and p.ano between coalesce(variacao.ano_inicio, p.ano) and variacao.ano_fim
    left join {{ ref('seed_constantes_fiscais') }} plausivel
        on plausivel.dominio = 'qualidade_dado'
        and plausivel.chave = 'percentual_pessoal_maximo_plausivel'
        and p.ano between coalesce(plausivel.ano_inicio, p.ano) and plausivel.ano_fim
),

com_conferencia as (
    select
        *,
        {{ receita_destoa_dos_vizinhos('receita_corrente_liquida_ajustada', 'variacao_maxima_receita_percentual') }} as receita_destoa_dos_vizinhos,
        -- Gasto com pessoal acima do teto de plausibilidade da receita (100%: gastar mais que a própria receita): o erro de
        -- lançamento pode durar vários períodos seguidos, e então a regra dos vizinhos não o enxerga. `>` deixa 100% exato passar.
        coalesce(percentual_despesa_pessoal > percentual_pessoal_maximo_plausivel, false) as despesa_pessoal_acima_do_plausivel
    from com_parametros
)

select
    {{ dbt_utils.generate_surrogate_key(['portal_slug', 'ano', 'periodicidade', 'periodo']) }} as pessoal_rgf_metricas_id,
    portal_slug,
    ano,
    periodicidade,
    periodo,
    despesa_pessoal_12_meses,
    receita_corrente_liquida_ajustada,
    percentual_despesa_pessoal,
    -- Receita que foge dos vizinhos ou gasto acima do plausível é erro do ente na fonte: o percentual sai oficial, mas
    -- sem veredito. Os dois motivos podem coexistir; vale o primeiro (o dos vizinhos, que já existia).
    case
        when receita_destoa_dos_vizinhos then 'receita_destoa_dos_vizinhos'
        when despesa_pessoal_acima_do_plausivel then 'despesa_pessoal_acima_do_plausivel'
    end as motivo_dado_a_conferir,
    case
        when receita_destoa_dos_vizinhos or despesa_pessoal_acima_do_plausivel then 'dado_a_conferir'
        else 'consistente'
    end as qualidade_dado
from com_conferencia
