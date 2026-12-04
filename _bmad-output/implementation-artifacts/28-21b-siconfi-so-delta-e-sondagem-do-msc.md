---
title: 'Story 28.21b: SICONFI só com o Delta e Sondagem do MSC'
type: 'feature'
created: '2026-12-03'
status: 'ready-for-dev'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '_bmad-output/implementation-artifacts/28-21-fontes-em-lote-uma-leitura-para-todas-as-cidades.md'
  - '_bmad-output/planning-artifacts/research/technical-bases-em-lote-fontes-nacionais-2026-12-02/research.md'
  - 'docs/atualizacao-de-fontes-e-copia-raw.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** a rodada de atualização relê o RGF do ano anterior e do corrente para toda cidade (extrato + períodos já carregados), o cliente do SICONFI ignora `Retry-After` e usa recuo fixo, e a MSC roda serial por uma estimativa (~100 s por cidade-ano) nunca sondada acima de 1 a 8 simultâneas. Para o Brasil inteiro (5.569 municípios) isso custa ~50 mil chamadas por ano no RGF e ~155 h seriais na carga anual da MSC.

**Approach:** (1) RGF só com o delta, com teto de paralelismo e `Retry-After`; (2) plano de sondagem com volume mínimo e parada ao primeiro bloqueio, **executado só depois da aprovação do Julio**, cujo resultado decide o desenho da MSC (concorrência, carga histórica única); (3) fechar as lacunas de pesquisa SIOPE Olinda e BNAFAR e dar baixa nas que perderam o sentido.

**Decisão (Julio, 2026-12-02):** divisão da 28.21 em a e b; esta é a **b**, na mesma branch. Banco só o local (Regra 15).

**Decisões (Julio, 2026-12-03):**
1. Delta do RGF **pelo extrato**: baixa só as entregas ausentes do raw (1 chamada por cidade e ano).
2. Teto de workers do RGF **em 3**; sobe para 5 só se os passos 2 ou 3 da sondagem saírem limpos (sem 429 nem 5xx).
3. MSC **serial**; liberar 3 a 5 simultâneas só se os passos 2 e 3 saírem limpos, e então em nova decisão. Qualquer parada mantém serial.
4. Carga histórica da MSC: janela e conjunto de cidades decididos **depois** do custo medido no passo 1 (hipótese de trabalho: cadastro por onda, de 2021 em diante).
5. Sondagem: passos 0 a 3 aprovados, **começando só pelo passo 1**; o passo 4 (acima de 8) exige aprovação separada, depois do resultado dos anteriores.
6. SIOPE Olinda e BNAFAR: só documentação e metadados (6 GETs no total); sem sondagem de volume e sem apostar em carga em lote do BNAFAR (troca para o e-SUS AF ~15/12/2026).

## Boundaries & Constraints

**Always:** raw igual ao atual (mesmas tabelas, colunas e chaves; dbt e telas não mudam); sem slug, UF ou ano fixo (Regra 23); `curl`/`requests` com user agent de navegador desde o primeiro pedido; MSC e ComprasGov nunca em paralelo com outras fontes pesadas; sondagem só com o plano aprovado, com log JSONL por pedido (status, latência, cabeçalhos de limite, `Retry-After`); identificadores novos em inglês, domínio fiscal em português.

**Never:** pedido real à API antes da aprovação do plano; insistir depois de 429, bloqueio ou corte de conexão; repetir a sondagem no mesmo dia após parada; rodar a carga histórica da MSC dentro da rotina recorrente; mexer em produção ou apagar dados; assumir o resultado da sondagem no código (concorrência da MSC fica em 1 até a decisão).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Delta sem novidade | todos os períodos entregues já estão no raw | só o extrato é consultado; cidade `sem_novidade` | extrato 404 propaga como erro (como hoje) |
| Período novo | extrato lista um período ausente no raw | só esse período é baixado e carregado | falha em um período não carrega parcial |
| 429 com `Retry-After` | cabeçalho em segundos ou data HTTP | espera o indicado (com teto), 1 nova tentativa | acima do teto: pausa a rodada e registra a retomada |
| Teto de paralelismo | `--workers` acima do teto do RGF | usa o teto e avisa | N/A |
| Sondagem: bloqueio | 429, 403, `000`/reset ou 2 timeouts | para na hora, grava o passo e o motivo | sem nova tentativa no dia |

</frozen-after-approval>

## Code Map

- `elt/extract/siconfi_msc.py` -- `SiconfiApiClient._get_json` (l.49-120): recuo fixo 2 s dobrado, `max_retries=4`, `min_interval_seconds=1.0`; **não lê `Retry-After`**; `http_requests` conta tentativas (reaproveitar na medição). `extract_competencias` (l.215): MSC por meses, já existe.
- `elt/extract/siconfi_rgf.py` -- `entregas_rgf` (l.79, extrato), `extract_ano` (l.203, lê todos os períodos entregues), `KEY_COLS` (l.35). Ponto de entrada do delta: filtrar `entregas_rgf` pelo que já está em `raw_siconfi.siconfi_rgf`.
- `elt/extract/run.py` (l.199-213) -- laço por cidade e ano do RGF; recebe o modo delta.
- `elt/scripts/atualizar_fontes_nacionais.py` -- `PHASE_CHEAP` (l.47), `compute_window` (l.112), fase MSC (l.215-222) já usa `months=window.closed_months` e `--meses-msc` padrão 3: **opção 2 da MSC já está ligada** (confirmar e travar por teste; sem mudança de desenho).
- `elt/scripts/run_national_sources.py` -- `Source("siconfi_rgf")`/`siconfi_msc` (l.118,129), `max_concurrency=1`, `MAX_WORKERS=8`, `retry_after` tratado só para o PNCP (l.239, 428): generalizar para SICONFI.
- `docs/atualizacao-de-fontes-e-copia-raw.md`, `docs/rodada-cidades-sem-provedor.md` (l.176) -- onde documentar delta, teto e resultado da sondagem.
- `_bmad-output/implementation-artifacts/deferred-work.md` (l.599-605) -- entrada da 28.21b; dar baixa em "ComprasGov x PNCP" e "PNCP por data" (API do PNCP saiu na 28.22).

## Tasks & Acceptance

**Execution:**
- [ ] `elt/extract/siconfi_msc.py` -- ler `Retry-After` (segundos ou data HTTP) em 429/503, com teto de espera; registrar no cliente -- respeito à API
- [ ] `elt/extract/siconfi_rgf.py`, `elt/extract/run.py` -- modo delta: extrato → só períodos ausentes do raw; carga como hoje -- fim da releitura
- [ ] `elt/scripts/atualizar_fontes_nacionais.py`, `elt/scripts/run_national_sources.py` -- RGF em modo delta por padrão na rodada, teto de workers próprio do RGF (3), pausa da rodada por `Retry-After` -- teto e retomada
- [ ] `elt/tests/` -- delta (sem novidade, período novo, falha parcial), `Retry-After` (segundos, data, acima do teto), teto de workers, MSC `--meses-msc` -- as linhas da matriz
- [ ] `elt/scripts/sondar_siconfi.py` (novo, **só implementado e rodado após aprovação**) -- executa os passos abaixo, log JSONL, parada no primeiro bloqueio -- evidência para a decisão
- [ ] `docs/` e `deferred-work.md` -- documentar delta, teto e resultado; dar baixa nos dois itens do PNCP; registrar SIOPE Olinda e BNAFAR -- fechamento

**Plano de sondagem (limite de volume e critério de parada por passo; pausa de 60 s entre passos):**

| Passo | O que faz | Volume máximo | Pausa entre pedidos |
|-------|-----------|---------------|---------------------|
| 0 | `curl -A` navegador nas páginas de documentação e swagger do SICONFI/MSC, procurando limite de taxa | 3 GETs | 5 s |
| 1 | MSC serial, 1 cidade de cadastro, meses distintos; mede s por cidade-mês, linhas e `http_requests` | 12 pedidos | 2 s |
| 2 | MSC com 3 simultâneas, cidades e meses distintos (sem cache) | 5 rodadas × 3 = 15 | 5 s entre rodadas |
| 3 | MSC com 5 simultâneas | 5 rodadas × 5 = 25 | 5 s entre rodadas |
| 4 | **Acima de 8**: 10 e depois 12 simultâneas (**só com aprovação separada**) | 3 × 10 + 3 × 12 = 66 | 10 s entre rodadas |
| 5 | SIOPE Olinda e BNAFAR: só documentação e metadados | 6 GETs no total | 10 s |

Total até o passo 3: 55 pedidos; com o 4, 121 + 6. **Parada imediata e definitiva no dia:** HTTP 429, 403, `000`/reset/recusa de conexão, 2 timeouts seguidos, ou 2º 5xx no mesmo passo (um 5xx isolado repete 1 vez após 30 s). Cabeçalhos `Retry-After` e de limite entram no log. Parou, o passo e o motivo vão para o spec e o Julio decide.

**Acceptance Criteria:**
- Given um período já no raw, when a rodada roda, then só o extrato é consultado e nenhuma linha é recarregada.
- Given 429 com `Retry-After`, when o cliente recebe, then espera o indicado (até o teto) antes de tentar de novo, sem recuo fixo.
- Given o plano de sondagem aprovado, when um passo recebe 429, bloqueio ou corte de conexão, then a sondagem para e nenhum passo seguinte roda.
- Given o raw antes e depois, when o delta entra, then tabelas, colunas e chaves não mudam e `make test` e `make check` passam.
- Given uma UF e um ano diferentes dos atuais, when a rodada roda, then nada depende de slug, UF ou ano fixo.

## Implementation Notes

**Sondagem 2026-12-03, passos 0 e 1 (limpos, sem parada).** Script `elt/scripts/sondar_siconfi.py`, log em `data/rodadas/sondagem-siconfi-20261203.jsonl` (fora do git). Passo 0: 3 GETs (docs 200, `tt/` 404, open-api-catalog 200); nenhum cabeçalho de limite de taxa nem `Retry-After` em nenhuma resposta. Passo 1: cidade IBGE 3300100 (primeira com raw MSC), 12 meses fechados (2025-12 a 2026-11), serial, pausa de 2 s, 1 página por mês (nenhum `hasMore`), 12 pedidos, todos 200. Custo: latência média 1,76 s (máx. 2,02 s) por cidade-mês; 2.934 linhas no total (245 a 285 por mês, ~100 a 115 KB por resposta); 43,2 s de relógio para os 12 pedidos com pausa. O mês 2026-11 veio vazio (ainda não publicado). Projeção serial só de latência: ~21 s por cidade-ano; 5.569 municípios x 12 meses x 1,76 s ~ 32 h (com pausa de 2 s, ~70 h), abaixo da estimativa anterior (~155 h). Passos 2 a 5 não executados (aguardam aval do Julio).

**Sondagem 2026-12-03, passos 2, 3 e 5 (rodada única, `--passos 2,3,5`).** Passo 2 (limpo): MSC com 3 simultâneas, 5 rodadas x 3 = 15 pedidos, 15 cidades e meses distintos, todos 200, latência média 1,70 s (máx. 2,03 s), 3.680 linhas, 29,2 s de relógio. Passo 3 (limpo): 5 simultâneas, 5 x 5 = 25 pedidos, todos 200, latência média 1,95 s (máx. 2,43 s), 6.217 linhas, 31,3 s de relógio. Em nenhum pedido apareceram cabeçalhos de limite de taxa nem `Retry-After`. Ganho de vazão: 3 simultâneas ~1,8x e 5 simultâneas ~2,3x sobre o serial (latência quase constante). Passo 5 (PARADA): 4 GETs; tutorial Olinda do FNDE 200, raiz do serviço `DADOS_ABERTOS_SIOPE/versao/v1/` 200, `.../odata/$metadata` 500 e repetição após 30 s 500 de novo, então a regra do 2º 5xx parou a sondagem; os 3 GETs do BNAFAR não saíram. O `$metadata` era URL deduzida (não confirmada em documentação), então o 500 pode ser da URL e não de limite. Marcador `.parada` do dia gravado; sem nova tentativa hoje. Passo 4 não aprovado, não rodou. Outros 2 GETs de descoberta (página do tutorial e raiz do BNAFAR, 200) foram feitos antes, fora do orçamento.

**Desfecho (2026-12-03):** teto do RGF em 5, MSC com 3 simultâneas e lacunas SIOPE Olinda e BNAFAR documentadas sem nova sondagem: ver `28-21c-teto-rgf-e-msc-concorrente.md`.

## Spec Change Log

## Review Triage Log

## Design Notes

Registro de lacunas: ComprasGov x PNCP e PNCP por data perderam o sentido com a saída da API do PNCP (28.22). A MSC opção 2 (`MONTHS`, 3 últimos meses) já está em `atualizar_fontes_nacionais.py`; a task é confirmar e travar por teste. O raw atual (`raw_siconfi.siconfi_rgf`, chave `KEY_COLS`) permite o delta por `(ano, periodicidade, periodo)`.

## Verification

**Commands:**
- `make test` -- expected: suíte Python verde
- `make check` -- expected: lint e tipos sem erro
- `make elt/atualizar-fontes DRY_RUN=1` -- expected: plano com RGF em delta, sem rede nem banco
