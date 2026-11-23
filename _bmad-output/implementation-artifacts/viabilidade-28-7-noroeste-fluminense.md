# Relatório de viabilidade: cidades do noroeste fluminense só com dados federais e estaduais

**Status:** esqueleto. Preencher depois da rodada local (ver `docs/rodada-cidades-sem-provedor.md`). Nada aqui foi medido ainda.
**Banco:** local (5544), Regra 15. **Rodada:** início `____`, fim `____`. **Lote 1:** `____`. **Lote 2:** `____`.
**Fonte dos números:** `data/rodadas/fontes-nacionais.jsonl` (tempo, linhas, falhas por cidade e fonte) e as consultas abaixo (só `SELECT`; rodar com um usuário somente leitura ou no `psql` local).

Convenção das células: número = linhas carregadas; `sem dado` = a fonte respondeu vazia (não é erro); `erro:<código>` = falha da coleta; `n/a` = fonte não se aplica à cidade. `parcial` = carga feita, mas com requests que falharam (motivo na seção 11).

## 1. Resumo

- Cidades cadastradas: `__` de `__` esperadas (conflitos pulados: `__`).
- Fontes que carregaram para todas: `____`. Fontes com lacuna ou erro: `____`.
- Tempo total da rodada: `__`. Fonte mais lenta: `____`.
- Achados que viram Open Question: `____` (seções 7 e 8).
- Veredito: a extração e as páginas `semProvedorMunicipal` `aguentam / não aguentam` cidades dos perfis encontrados. `____`

## 2. Cadastro

Saída do `--dry-run` confirmada pelo Julio (colar a tabela): slug, nome, `cod_ibge`, população, brasão, status.

| Slug previsto | cod_ibge | Status | Brasão | Observação |
|---|---|---|---|---|
| `aperibe-rj` | 3300159 | | | |
| `bom-jesus-do-itabapoana-rj` | 3300605 | | | |
| `cambuci-rj` | 3300902 | | | |
| `italva-rj` | 3302056 | | | |
| `itaocara-rj` | 3302106 | | | |
| `laje-do-muriae-rj` | 3302304 | | | |
| `miracema-rj` | 3303005 | | | |
| `santo-antonio-de-padua-rj` | 3304706 | | | |
| `sao-jose-de-uba-rj` | 3305133 | | | |
| `varre-sai-rj` | 3306156 | | | |

Os slugs são previsão da spec; vale o que o `--dry-run` imprimiu.

## 3. Cidade × fonte

Última coleta por cidade e fonte (consulta A). `linhas / anos cobertos / defasagem` na mesma célula, quando couber.

| Cidade | SIOPS | SIOPE | CNES e produção | Siconfi RGF | Siconfi MSC | ObrasGov | Emendas federais | Farmácia | TCE-RJ contratos | TCE-RJ licitações |
|---|---|---|---|---|---|---|---|---|---|---|
| `aperibe-rj` | | | | | | | | | | |
| `bom-jesus-do-itabapoana-rj` | | | | | | | | | | |
| `cambuci-rj` | | | | | | | | | | |
| `italva-rj` | | | | | | | | | | |
| `itaocara-rj` | | | | | | | | | | |
| `laje-do-muriae-rj` | | | | | | | | | | |
| `miracema-rj` | | | | | | | | | | |
| `santo-antonio-de-padua-rj` | | | | | | | | | | |
| `sao-jose-de-uba-rj` | | | | | | | | | | |
| `varre-sai-rj` | | | | | | | | | | |

**CNES e produção:** o log da rodada não traz linhas dessa fonte (`rows` nulo, script próprio); usar as consultas A (`saude_rede` e `saude_producao`) e J. A fonte roda uma vez por UF (não por cidade) e o tempo no log é o da execução da UF.

**Notas por fonte:** `____` (ex.: farmácia sem estoque na base federal é "sem dado", nunca erro; Hórus vira e-SUS AF por volta de 15/12/2026).

## 4. Volume do raw

Estimativa da spec (extrapolação de 3 cidades, não medida): ~250 mil linhas novas. Medido: `____` (consulta B). Tabela maior: `____`.

## 5. Tempo por fonte

Do log da rodada (consulta C). O lote 1 dá a medida; o lote 2 confirma.

| Fonte | Mínimo (s) | Mediana (s) | Máximo (s) | Cidades com falha |
|---|---|---|---|---|
| `obrasgov` | | | | |
| `emendas_federais` | | | | |
| `siops` | | | | |
| `siope` | | | | |
| `siconfi_rgf` | | | | |
| `tce_estadual` | | | | |
| `farmacia_sus` | | | | |
| `siconfi_msc` | | | | |
| `saude_datasus` | | | | |

`saude_datasus`: tempo **por UF** (execução única, compartilhada pelas cidades; no lote 1, por cidade, eram ~19 a 20 minutos cada): `__`. Tempo total por cidade das demais fontes (média): `__`. Limite de taxa ou erro de API visto: `____`.

## 6. Periodicidade do RGF

Quais cidades publicam por quadrimestre (`Q`) e quais por semestre (`S`), e se alguma troca ao longo dos anos (consulta D). O texto da tela não pode tratar semestre como atraso (28.10).

| Cidade | Periodicidade (por ano) | Troca de Q para S? | Último período | Anexo 02 (dívida) no período? |
|---|---|---|---|---|
| | | | | |

Revisão pendente do **jurista-fiscal**: população usada para a opção semestral (art. 63 da LRF) e texto "publica a cada seis meses" sem afirmar obrigatoriedade.

## 7. Contratos do TCE-RJ sem área (corte de 30%)

Decisão do Julio: só medir por cidade. Acima de **30%** dos contratos da cidade sem área reconhecida pelos padrões do seed global, o caso vira Open Question; só padrão genérico entra no seed global, nunca linha por cidade (consulta E).

| Cidade | Contratos | Com área (saúde/educação) | Sem área | % sem área | Acima do corte? | Padrões frequentes sem área |
|---|---|---|---|---|---|---|
| | | | | | | |

Open Question (se houver): `____`.

## 8. Reconferência da regra de sanidade da RCL

Regra (28.10): `dado_a_conferir` quando a RCL ajustada foge de mais de 30% dos **dois** vizinhos da mesma série (`portal_slug` + periodicidade). **Não alterar o seed.** Falso positivo vira achado; reabrir o 30% só se **duas ou mais cidades** tiverem período legítimo marcado (decisão do Julio, caso a caso com o contador-publico).

### 8.1 Períodos marcados (consultas F e G)

| Cidade | Periodicidade | Ano | Período | RCL ajustada | Vizinhos (anterior; seguinte) | Classe: (a) erro na fonte, (b) variação real, (c) indeterminado | Como conferiu |
|---|---|---|---|---|---|---|---|
| | | | | | | | |

### 8.2 O que a regra não marca mas parece suspeito (consulta H)

Limitações aceitas: dois períodos seguidos com o mesmo erro, série de um período só, ponta de série.

| Cidade | Situação | Por que suspeito | Anotar como |
|---|---|---|---|
| | | | |

### 8.3 Pontos novos a olhar

1. Cidade que troca de Q para S parte a série em duas (poucos vizinhos): `____`
2. Cidade pequena, RCL baixa e volátil, tende a falso positivo: `____`
3. Pontas de série têm um só vizinho: `____`

### 8.4 Resultado

Falsos positivos: `__` em `__` cidades. Reabrir o 30%? `sim / não` (critério acima). Revisão do **contador-publico**: `____`.

## 9. Carga órfã de `cod_ibge`

O teste dbt `assert_raw_siconfi_cod_ibge_no_cadastro_do_slug` acusa linhas do raw do Siconfi com `cod_ibge` fora do cadastro do slug (consulta I). Conhecido: `3303401` sob o slug de uma das cidades antigas (12.311 linhas em `siconfi_msc_patrimonial`; não contamina os marts porque eles ligam por `cod_ibge`). Novos achados da rodada: `____`. Limpeza: decisão do Julio depois da rodada; conferir se a produção tem o mesmo resíduo só com autorização (Regra 15).

## 10. Perfis para a validação da UI

Preencher com o que o dado mostrou. Lacuna de eixo = registrar, não inventar fixture com nome.

| Eixo | Cidade que cobre | Lacuna? |
|---|---|---|
| Com estoque de farmácia na base federal | | |
| Sem estoque de farmácia | | |
| Muitas emendas e obras | | |
| Poucas (ou zero) emendas e obras | | |
| RGF trimestral (Q) | | |
| RGF semestral (S) | | |
| Com Anexo 02 (dívida) no período | | |
| Sem Anexo 02 no período | | |
| População abaixo de 10 mil | | |
| Contratos do TCE com unidade gestora reconhecida | | |
| Contratos do TCE sem unidade gestora reconhecida | | |
| Série curta de RCL | | |

## 11. Falhas e erros da rodada

Incluir aqui as tentativas `partial` (carga ok com requests falhos, conta como concluída) e as `failed` (carga não ocorreu), com o `error` do log.

| Cidade | Fonte | Status | Erro | Causa e tratamento |
|---|---|---|---|---|
| | | | | |

Cidade sem contratos no TCE-RJ: o nome do ente vem do cadastro (`cidade_clean`, hífen preservado). Listar a causa se houver.

## 12. Revisões pendentes

| Revisor | O quê | Quando |
|---|---|---|
| jurista-fiscal | população da opção semestral (art. 63 LRF); texto "publica a cada seis meses"; volta ao prazo quadrimestral (art. 63 §2º) | antes da validação da UI |
| contador-publico | classificação dos períodos marcados na seção 8; leitura das colunas Q e S; resíduo de carga (seção 9); zero em RGF de cidade pequena é "sem movimento" ou ausência | depois da rodada |
| editor-cidadao | textos que a validação da UI revelar como "presumem dado presente" | durante a validação |
| Sally | buracos de layout com perfis extremos (sem emendas, sem obras, série curta, nome longo, 13 cidades na lista da home e na sidebar) | durante a validação |

Sem revisão humana: risco aceito conforme a orientação do projeto; registrar aqui o que ficou sem parecer.

---

## Consultas (somente `SELECT`)

Cidades da rodada = portais sem portal municipal (`base_host` vazio em `analytics.dim_portais`).

### A. Última coleta por cidade e fonte

```sql
select distinct on (coleta.portal_slug, coleta.fonte)
  coleta.portal_slug,
  coleta.fonte,
  coleta.coletado_em,
  coleta.resultado,
  coleta.total_linhas,
  coleta.erro_codigo
from raw_coletas.registro_coletas as coleta
join analytics.dim_portais as portal
  on portal.portal_slug = coleta.portal_slug
where portal.base_host = ''
order by coleta.portal_slug, coleta.fonte, coleta.coletado_em desc;
```

### B. Volume do raw (linhas estimadas por tabela e por cidade nas tabelas grandes)

```sql
select schemaname, relname, n_live_tup as linhas_estimadas
from pg_stat_user_tables
where schemaname like 'raw%'
order by n_live_tup desc
limit 30;

select 'siconfi_msc_patrimonial' as tabela_raw, portal_slug, count(*) as linhas
from raw_siconfi.siconfi_msc_patrimonial
group by portal_slug
union all
select 'siconfi_rgf', portal_slug, count(*) from raw_siconfi.siconfi_rgf group by portal_slug
union all
select 'tcerj_contratos', portal_slug, count(*) from raw_tcerj.contratos group by portal_slug
union all
select 'farmacia_estoque', portal_slug, count(*) from raw_farmacia_sus.estoque_medicamentos group by portal_slug
order by tabela_raw, portal_slug;
```

### J. Linhas da CNES, produção e população por cidade

```sql
select 'leitos_competencia' as tabela_raw, portal_slug, count(*) as linhas
from raw_saude_rede.leitos_competencia
group by portal_slug
union all
select 'profissionais_competencia', portal_slug, count(*) from raw_saude_rede.profissionais_competencia group by portal_slug
union all
select 'populacao_residente', portal_slug, count(*) from raw_saude_rede.populacao_residente group by portal_slug
union all
select 'sia_competencia', portal_slug, count(*) from raw_saude_rede.sia_competencia group by portal_slug
union all
select 'sih_competencia', portal_slug, count(*) from raw_saude_rede.sih_competencia group by portal_slug
order by tabela_raw, portal_slug;
```

### C. Tempo por fonte (do log da rodada, não do banco)

```bash
jq -s 'map(select(.shared_run | not)) + (map(select(.shared_run)) | unique_by([.source, .started_at])) | group_by(.source) | map({source: .[0].source, execucoes: length, minimo: (map(.duration_seconds) | min), maximo: (map(.duration_seconds) | max), falhas: (map(select(.status == "failed")) | length)})' data/rodadas/fontes-nacionais.jsonl
```

A mediana sai da planilha (ou de `jq` com `sort`); o log tem um registro por tentativa, então uma cidade repetida conta duas vezes. Linhas com `shared_run: true` (CNES) repetem o tempo da execução da UF para cada cidade; a consulta as conta uma vez por execução.

### D. Periodicidade do RGF por cidade e ano

```sql
select
  portal_slug,
  ano,
  periodicidade,
  count(distinct periodo) as periodos,
  max(periodo) as ultimo_periodo,
  bool_or(anexo like '%02%') as tem_anexo_02
from raw_siconfi.siconfi_rgf
group by portal_slug, ano, periodicidade
order by portal_slug, ano, periodicidade;
```

Conferir no resultado o formato real da coluna `anexo` (o filtro `like '%02%'` assume que o código do anexo contém `02`).

### E. Contratos do TCE-RJ sem área, por cidade

Mesma regra de `fct_tcerj_licitacoes` (padrões do seed global; sem padrão = sem área).

```sql
with contratos as (
  select portal_slug, unidade_gestora
  from analytics.fct_tcerj_contratos
),
classificados as (
  select
    contrato.portal_slug,
    contrato.unidade_gestora,
    exists (
      select 1
      from analytics.seed_unidade_gestora_area as mapeamento
      where contrato.unidade_gestora like mapeamento.padrao_unidade_gestora
    ) as tem_area
  from contratos as contrato
)
select
  portal_slug,
  count(*) as contratos,
  count(*) filter (where tem_area) as com_area,
  count(*) filter (where not tem_area) as sem_area,
  round(100.0 * count(*) filter (where not tem_area) / nullif(count(*), 0), 1) as percentual_sem_area,
  round(100.0 * count(*) filter (where not tem_area) / nullif(count(*), 0), 1) > 30 as acima_do_corte
from classificados
group by portal_slug
order by percentual_sem_area desc nulls last;

-- Padrões frequentes de unidade gestora sem área, para avaliar um padrão genérico no seed global
select portal_slug, unidade_gestora, count(*) as contratos
from analytics.fct_tcerj_contratos as contrato
where not exists (
  select 1
  from analytics.seed_unidade_gestora_area as mapeamento
  where contrato.unidade_gestora like mapeamento.padrao_unidade_gestora
)
group by portal_slug, unidade_gestora
order by contratos desc
limit 50;
```

### F. Série de RCL por cidade e periodicidade, com os períodos marcados (dívida)

```sql
select
  portal_slug,
  periodicidade,
  ano,
  periodo,
  receita_corrente_liquida_ajustada,
  lag(receita_corrente_liquida_ajustada) over janela as rcl_periodo_anterior,
  lead(receita_corrente_liquida_ajustada) over janela as rcl_periodo_seguinte,
  motivo_dado_a_conferir,
  status_divida
from analytics.fct_divida_rgf_metricas
window janela as (partition by portal_slug, periodicidade order by ano, periodo)
order by portal_slug, periodicidade, ano, periodo;
```

### G. Mesma série no gasto com pessoal

```sql
select
  portal_slug,
  periodicidade,
  ano,
  periodo,
  receita_corrente_liquida_ajustada,
  lag(receita_corrente_liquida_ajustada) over janela as rcl_periodo_anterior,
  lead(receita_corrente_liquida_ajustada) over janela as rcl_periodo_seguinte,
  qualidade_dado
from analytics.fct_pessoal_rgf_metricas
window janela as (partition by portal_slug, periodicidade order by ano, periodo)
order by portal_slug, periodicidade, ano, periodo;
```

Só os marcados: acrescentar `where qualidade_dado = 'dado_a_conferir'` (em F, `where motivo_dado_a_conferir is not null`) numa subconsulta, para não perder os vizinhos de `lag` e `lead`.

### H. Suspeitos que a regra não marca (variação grande contra apenas um vizinho, ou série curta)

```sql
with serie as (
  select
    portal_slug,
    periodicidade,
    ano,
    periodo,
    receita_corrente_liquida_ajustada as rcl,
    lag(receita_corrente_liquida_ajustada) over janela as rcl_anterior,
    lead(receita_corrente_liquida_ajustada) over janela as rcl_seguinte,
    count(*) over (partition by portal_slug, periodicidade) as periodos_na_serie
  from analytics.fct_pessoal_rgf_metricas
  window janela as (partition by portal_slug, periodicidade order by ano, periodo)
)
select
  portal_slug,
  periodicidade,
  ano,
  periodo,
  rcl,
  rcl_anterior,
  rcl_seguinte,
  periodos_na_serie,
  round(100 * abs(rcl / nullif(rcl_anterior, 0) - 1), 1) as variacao_anterior_percentual,
  round(100 * abs(rcl / nullif(rcl_seguinte, 0) - 1), 1) as variacao_seguinte_percentual
from serie
where periodos_na_serie < 3
  or abs(rcl / nullif(rcl_anterior, 0) - 1) > 0.3
  or abs(rcl / nullif(rcl_seguinte, 0) - 1) > 0.3
order by portal_slug, periodicidade, ano, periodo;
```

O limiar `0.3` repete o valor do seed (`qualidade_dado.variacao_maxima_receita_vizinhos_percentual`) só para a leitura; o seed não é alterado.

### I. Carga órfã de `cod_ibge` (o mesmo que o teste dbt acusa)

```sql
with cargas as (
  select 'siconfi_msc_patrimonial' as tabela_raw, portal_slug, cod_ibge::text as cod_ibge, count(*) as total_linhas
  from raw_siconfi.siconfi_msc_patrimonial
  group by portal_slug, cod_ibge::text
  union all
  select 'siconfi_rgf', portal_slug, cod_ibge::text, count(*)
  from raw_siconfi.siconfi_rgf
  group by portal_slug, cod_ibge::text
)
select cargas.tabela_raw, cargas.portal_slug, cargas.cod_ibge, cargas.total_linhas
from cargas
left join analytics.seed_portais as portais
  on portais.portal_slug = cargas.portal_slug
  and portais.cod_ibge::text = cargas.cod_ibge
where portais.portal_slug is null;
```
