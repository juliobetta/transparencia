---
title: 'Story 28.21a: Fontes em Lote: Uma Leitura para Todas as Cidades'
type: 'feature'
created: '2026-12-02'
status: 'in-review'
baseline_commit: '6bc4c480e7b72530f0796a730e0a02fee9fe8fb5'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '_bmad-output/planning-artifacts/research/technical-bases-em-lote-fontes-nacionais-2026-12-02/research.md'
  - 'docs/rodada-cidades-sem-provedor.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** o alvo é o Brasil inteiro (5.569 municípios, decisão do Julio em 2026-12-02), mas as fontes nacionais ainda são lidas por cidade. `emendas_federais` baixa o zip uma vez (cache do dia) e o reabre e varre por cidade; o `.part` do download leva só o PID, sem trava entre workers; o CNES dos estabelecimentos vem da API por cidade; o ObrasGov consulta por `cod_ibge`.

**Approach:** contrato de "fonte em lote" (baixa uma vez, lê uma vez, filtra pelo conjunto de `cod_ibge` do cadastro), provado por teste de paridade que conta downloads e leituras (N cidades => 1 e 1); aplicado a emendas federais, CNES ST e ObrasGov.

**Decisão (Julio, 2026-12-02): a 28.21 se divide em 28.21a e 28.21b.** Esta é a **28.21a** (contrato em lote, emendas federais, CNES ST, ObrasGov). A **28.21b** (SICONFI só com o delta, sondagem do MSC e do limite acima de 8, MSC opção 2 com `MONTHS` e carga histórica única, lacunas de pesquisa) é planejada à parte. As duas ficam na branch `feature/epic28-story-28-21` e nas mesmas sessões, com merge em `feature/epic28` só quando as duas terminarem (mesmo modelo da 28.6).

## Boundaries & Constraints

**Always:** banco local (Regra 15; nenhum agente roda contra produção); sem slug, UF ou ano fixos (Regra 23); fonte em lote roda uma vez por rodada, fora do laço por cidade; filtro pelo conjunto de `cod_ibge` do cadastro; MSC e PNCP nunca em paralelo; o raw resultante fica igual ao atual (mesmas tabelas, colunas e chaves), então dbt e telas não mudam; identificadores novos em inglês, domínio fiscal em português.

**Never:** SICONFI/MSC e lacunas de pesquisa (28.21b), TCEs por estado (spike de 1 dia por UF quando a UF entrar), SIOPE em lote (não existe para 2021+), mexer no `raw_fiorilli`, rodar a carga histórica do MSC dentro da rotina recorrente, adotar CNES ST se faltar campo que `raw_farmacia_sus.estabelecimentos_cnes` usa (nesse caso a API fica e o motivo é registrado).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Paridade | rodada em lote com N cidades (N = 1, 3, 10) | 1 download e 1 leitura de cada arquivo, qualquer N | teste falha se a contagem cresce com N |
| Corrida de workers | 2 processos pedem o zip do dia ao mesmo tempo | só um baixa; o outro espera a trava e reaproveita | trava órfã (processo morto) é liberada; zip inválido é baixado de novo |
| Cidade sem linha na fonte | cod_ibge do cadastro ausente no arquivo | cidade `no_data`, as demais seguem | nunca derruba a rodada |
| ObrasGov interrompido | varredura cai na página 400 de 783 | retoma da última página gravada | sem duplicar linhas (upsert por PK) |

</frozen-after-approval>

## Code Map

- `elt/extract/emendas_federais.py` -- `fetch_zip` (cache do dia, `.part` com PID, l.214-241), `extract` (reabre o zip e varre CSV por cidade, l.128+), `_filtered_rows` (streaming com filtro por cidade, l.90). Reuso: `download_zip`, validação do zip. Mudar: leitura única com filtro por conjunto de IBGE e trava de arquivo.
- `elt/extract/run.py` (l.313-322) -- chama `extract_to_directory` por portal; vira consumidor do resultado da fase em lote.
- `elt/scripts/run_national_sources.py` -- `SOURCES` (l.95-114), `Source(scope=SCOPE_CITY|SCOPE_STATE)`; ganha `SCOPE_BATCH` (executa uma vez, escreve por cidade a partir de uma leitura).
- `elt/scripts/atualizar_fontes_nacionais.py` -- `PHASE_CHEAP`, `PHASE_STATE`, `plan_phases`, `run_update` (l.46-182); ganha a fase "em lote" antes da por cidade, com relatório e `DRY_RUN`.
- `elt/fontes/saude_datasus.yml` + `elt/extract/saude_datasus.py` -- LT, PF, SIA já lidos por UF e mês; falta o grupo ST (`/dissemin/publicos/CNES/200508_/Dados/ST/STUFAAMM.dbc`, ~40 MB nas 27 UFs). `contrato_ftp_datasus.py` confere cabeçalho e codificação.
- `elt/extract/farmacia_sus.py` (`_mapear_estabelecimento`, l.148) e `elt/load/farmacia_sus.py` (l.101, 293) -- hoje alimentam `raw_farmacia_sus.estabelecimentos_cnes` pela API; campos: nome, endereço, telefone, latitude, longitude. Consumidor: `fct_farmacia_estoque.sql`.
- `elt/extract/obrasgov.py` -- `ObrasGovExtractor` (retry já trata 429/5xx), `extract_geometrias_por_ibge`; 5 endpoints paginam sem filtro (200 por página). Carga em `elt/load/run.py` l.414-429.
- `elt/tests/test_atualizar_fontes_nacionais.py`, `elt/extract/__tests__/test_emendas_federais.py` -- onde o teste de paridade entra.

## Tasks & Acceptance

**Execution:**
- [x] `elt/core/` (novo módulo de trava de arquivo) -- `flock` no arquivo `.lock` ao lado do alvo; quem perde espera e reaproveita -- fecha a corrida entre workers; substitui o `.part` só com PID
- [x] `elt/extract/emendas_federais.py` -- `extract_all(zip_path, cidades)` lê cada CSV uma vez e devolve linhas por `cod_ibge`; `extract` por cidade vira fina sobre ela -- invariante de uma leitura
- [x] `elt/scripts/run_national_sources.py`, `elt/extract/run.py` -- `SCOPE_BATCH`; emendas federais roda uma vez e grava por cidade -- fim da varredura por cidade
- [x] `elt/scripts/atualizar_fontes_nacionais.py` -- fase "em lote" separada da fase por cidade; relatório e `DRY_RUN` -- visibilidade
- [x] `elt/tests/` -- teste de paridade com contadores de download e de abertura de CSV, N = 1, 3, 10, e teste de corrida de trava -- o requisito explícito do Julio
- [x] `elt/fontes/saude_datasus.yml`, `elt/extract/saude_datasus.py` -- grupo ST, conferindo campos contra `estabelecimentos_cnes`; se cobrir, substitui a API por cidade -- escala
- [x] `elt/extract/obrasgov.py`, `elt/load/run.py` -- varredura nacional paginada e retomável, filtro por `cod_ibge` (geometria) e por `id_projeto_investimento` (demais), nested seguem o raw atual -- ~2.900 páginas, ~1 h

**Acceptance Criteria:**
- Given N cidades do cadastro, when a fonte em lote roda, then há 1 download e 1 leitura de cada arquivo, igual para N = 1, 3 e 10.
- Given dois workers simultâneos, when ambos pedem o zip do dia, then só um baixa.
- Given o raw antes e depois, when a fonte migra para lote, then tabelas, colunas e chaves não mudam e `make test` e `make check` passam.
- Given uma UF e um ano de início diferentes dos atuais, when a rodada roda, then nada depende de slug, UF ou ano fixo.

## Implementation Notes

- Trava: `elt/core/file_lock.py` (`flock` em `<alvo>.lock`, solta sozinha se o processo morre); `fetch_zip` das emendas a usa e o `.lock` fica no cache.
- Emendas federais: `extract_all(zip, cidades)` lê cada CSV uma vez (`_scan_rows` roteia a linha para a cidade dona); `extract` virou fina sobre ela. Lote em `elt/extract/emendas_federais_lote.py` (relatório `{"por_cidade": ...}`).
- Runner: `SCOPE_BATCH` executa uma vez para todas as cidades pendentes (reaproveita `run_state_source`); `atualizar-fontes` ganhou a fase 1b (obrasgov, emendas_federais).
- CNES ST: **não adotado**. Arquivo real (STRJ2610) não tem nome, endereço, telefone, latitude nem longitude; a API fica. Decisão em `cnes_st` no `saude_datasus.yml`, travada por `elt/tests/test_cnes_st_decisao.py`.
- ObrasGov: `obrasgov_nacional.scan_national` varre os 5 endpoints (200 por página, ~2.900 páginas) filtrando por `cod_ibge` (geometria) e por `id_projeto_investimento`; estado retomável por dia e por conjunto de cidades em `data/cache/obrasgov/`. `build_project_rows` é compartilhada com a extração por cidade, então o raw não muda. Diferença: falha ao buscar execução/histórico/empenho de um projeto, antes, deixava só a linha do projeto; agora o projeto inteiro é pulado (só vale no caminho por cidade).
- Testes que usavam `obrasgov` como fonte por cidade genérica passaram a usar `siconfi_rgf`.
- Não validado ao vivo: a varredura nacional completa do ObrasGov (1 h) e a carga em banco local; só testes com API falsa.

## Verification

**Commands:**
- `make test` -- expected: suíte Python verde, incluindo a paridade
- `make check` -- expected: lint e tipos sem erro
- `make elt/atualizar-fontes DRY_RUN=1` -- expected: plano com a fase em lote, sem rede nem banco
