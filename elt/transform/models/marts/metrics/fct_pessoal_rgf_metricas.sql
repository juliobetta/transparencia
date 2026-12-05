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
        plausivel.valor_num as percentual_pessoal_maximo_plausivel,
        minimo.valor_num as periodos_minimos_na_serie
    from publicada p
    left join {{ ref('seed_constantes_fiscais') }} variacao
        on variacao.dominio = 'qualidade_dado'
        and variacao.chave = 'variacao_maxima_receita_vizinhos_percentual'
        and p.ano between coalesce(variacao.ano_inicio, p.ano) and variacao.ano_fim
    left join {{ ref('seed_constantes_fiscais') }} plausivel
        on plausivel.dominio = 'qualidade_dado'
        and plausivel.chave = 'percentual_pessoal_maximo_plausivel'
        and p.ano between coalesce(plausivel.ano_inicio, p.ano) and plausivel.ano_fim
    left join {{ ref('seed_constantes_fiscais') }} minimo
        on minimo.dominio = 'qualidade_dado'
        and minimo.chave = 'periodos_minimos_serie_vizinhos'
        and p.ano between coalesce(minimo.ano_inicio, p.ano) and minimo.ano_fim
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
,

-- Marcado só pelas regras primárias acima (sem cascata: uma passada). Posição contínua do período na série (ano e período
-- viram um contador) para exigir vizinhos imediatos, sem lacuna.
com_posicao as (
    select
        *,
        receita_destoa_dos_vizinhos or despesa_pessoal_acima_do_plausivel as marcado_pelas_regras_primarias,
        ano * case periodicidade when 'quadrimestral' then 3 else 2 end + periodo as posicao_na_serie
    from com_conferencia
),

com_vizinhos as (
    select
        *,
        count(*) over (partition by portal_slug, periodicidade) as periodos_na_serie,
        lag(marcado_pelas_regras_primarias) over janela as anterior_marcado,
        lead(marcado_pelas_regras_primarias) over janela as seguinte_marcado,
        lag(posicao_na_serie) over janela as posicao_anterior,
        lead(posicao_na_serie) over janela as posicao_seguinte
    from com_posicao
    window janela as (partition by portal_slug, periodicidade order by ano, periodo)
),

-- Período cujos DOIS vizinhos imediatos já foram marcados: o valor isolado entre dois erros também não merece veredito.
-- Não vale para as pontas (um só vizinho) nem para série com menos de 3 períodos.
com_marcacao_dos_vizinhos as (
    select
        *,
        not marcado_pelas_regras_primarias
            and periodos_na_serie >= periodos_minimos_na_serie
            and coalesce(anterior_marcado, false)
            and coalesce(seguinte_marcado, false)
            and posicao_na_serie - posicao_anterior = 1
            and posicao_seguinte - posicao_na_serie = 1 as vizinhos_a_conferir
    from com_vizinhos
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
        when vizinhos_a_conferir then 'vizinhos_a_conferir'
    end as motivo_dado_a_conferir,
    case
        when marcado_pelas_regras_primarias or vizinhos_a_conferir then 'dado_a_conferir'
        else 'consistente'
    end as qualidade_dado
from com_marcacao_dos_vizinhos
