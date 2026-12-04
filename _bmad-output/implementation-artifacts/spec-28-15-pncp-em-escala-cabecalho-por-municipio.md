---
title: 'PNCP em escala: só o cabeçalho das compras, por município'
type: feature
created: '2026-11-24'
status: draft
story_key: 28-15-pncp-em-escala-cabecalho-por-municipio
context:
  - _bmad-output/implementation-artifacts/epic-28-context.md
  - _bmad-output/implementation-artifacts/spike-pncp-escala.md
  - docs/runbook-fallbacks-de-tenant-pncp-e-deploy.md
---

<intent>

**Problema:** o PNCP por cidade leva 38 a 71 min (85% das requisições são resultados por item) e varre sequenciais às cegas. Para cobrir as 92 cidades do RJ é preciso um extrator barato, serial e retomável.

**Abordagem:** trocar a extração do PNCP por cabeçalhos da consulta por município (`consulta/v1/contratacoes/publicacao` e `atualizacao`), uma requisição por vez, com fila e retomada por cidade. Sem itens e sem resultados. Primeira carga de 12 meses, depois incremental. Decisão do Julio (2026-11-24, opção A); paralelismo refutado no spike (429 com 4 em voo, sem `Retry-After`).

</intent>

## Fora do escopo

- MG: só registrar no runbook o plano por UF (consulta com `uf`, ~10 h para 12 meses, NÃO MEDIDO). Nenhum código.
- Fundos, Câmara, consórcios e compras sob CNPJ do Estado (só registrar contagem no log).
- Visual e DTO da tela (28.14); aviso "só Prefeitura" na tela (28.14).
- Apagar dados já carregados de itens e resultados; Compras.gov.br (descartada).
- Rodar em produção (Regra 15): tudo validado só no 5544/5545 locais.

## Code Map

- `elt/extract/pncp.py` — `PncpExtractor` (`_request`, `fetch_*`), `extract_and_load_pncp` (varredura por sequencial, `settled`); base da API é `/api/pncp`, a consulta é `/api/consulta` (outra base).
- `elt/load/pncp.py` — `ensure_pncp_tables`, `load_pncp_compras`, `read_settled_compras` (lê `raw_pncp.itens`).
- `elt/extract/run.py:228-267` — fiação do PNCP e do `--incremental`.
- `elt/scripts/run_national_sources.py` — `Source("pncp")`, `run_source`, `Attempt`, log JSONL, `read_cnpj_prefeitura` (yml do portal).
- `elt/core/host_rate_limit.py` — limitador compartilhado por host (intervalo vale para a máquina).
- `elt/transform/models/staging/pncp/stg_pncp__compras.sql` e `marts/fct_pncp_compras.sql` (join por `cnpj_orgao` → `portal_slug`; mart filtra `ano >= 2021`).
- Consumidores: `int_licitacoes.sql` (objeto do PNCP enriquece cidades com provedor), `fct_licitacoes_itens.sql`, `compras-pncp.ts`.

## Tasks

- [ ] `elt/extract/pncp.py`: adicionar `fetch_consulta(endpoint, codigo_municipio_ibge, codigo_modalidade, janela, pagina)` com base `CONSULTA_BASE_URL`, página 50, timeout 90 s, intervalo 1 s (`PNCP_CONSULTA_MIN_INTERVAL_SECONDS`), 204 = vazio. Em 429: esperar 30 s e repetir; **segundo 429 seguido** levanta `PncpRateLimited` (a rodada pausa, ver runner). Paginar por `totalPaginas`.
- [ ] `normalize_compra_consulta`: mapear o cabeçalho (processo, modalidade id/nome, datas inclusive abertura, valores, situação, `srp`, link com `strip` vazio→nulo, `numeroControlePNCP`). Filtrar `orgaoEntidade.cnpj` (só dígitos) == `cnpj_prefeitura` do cadastro; as demais viram só contagem por (esfera, poder) no log. Nunca atribuir a outro tenant.
- [ ] Nova `extract_compras_por_municipio(cnpj, cod_ibge, modo, ...)`: `modo=completo` = 1 janela de 365 dias × modalidades; `modo=incremental` = `atualizacao` desde a última carga ok da cidade menos 2 dias (máximo 365). Substituir a varredura por sequencial e remover `fetch_itens`, `fetch_item_resultados`, `fetch_arquivos`, `settled`, `read_settled_compras` e a escrita de `itens.json` e `itens_resultados.json`. `ensure_pncp_tables` continua criando `itens` e `itens_resultados` (dados existentes ficam).
- [ ] `elt/load/pncp.py` e `_sources.yml` de `staging/pncp` (Regra 5): colunas novas em `raw_pncp.compras` (`razao_social_orgao`, `nome_unidade_orgao`, `data_atualizacao_global`) via `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`, tipo `TEXT`. Passar pelo staging e pelo mart sem renomear nada existente.
- [ ] Ler `cod_ibge` do cadastro da cidade (como `read_cnpj_prefeitura`); sem `cod_ibge` ou sem CNPJ a cidade fica `no_data` com motivo, sem chamada.
- [ ] Log de requisições por cidade: contadores (`requests`, `retries`, `responses_429`, `timeouts`, `imposed_wait_seconds`, `server_seconds`, `discarded_other_organ` por esfera/poder) gravados em `pncp/requests.json` no run_dir; `run_source` copia para o `Attempt` (campo novo) e para o JSONL.
- [ ] `run_national_sources.py`: PNCP vira `max_concurrency=1` e `workers` não se aplica a ele; `PncpRateLimited` → `Attempt` `partial` com `retry_after` e **encerra a rodada do PNCP** (as demais cidades ficam pendentes e a retomada pega); `--incremental` passa a significar `atualizacao`; `no_data` distingue "sem publicação no período" de "CNPJ do cadastro não confere" (outros órgãos presentes, Prefeitura ausente).
- [ ] Runbook (`docs/runbook-fallbacks-de-tenant-pncp-e-deploy.md`): nova seção com a rodada serial, retomada, 429, casos sem publicação (Cambuci sob CNPJ do Estado, Italva, Laje do Muriaé) e o plano por UF do MG (só registro).
- [ ] Testes: `elt/extract/__tests__/test_pncp.py` (paginação, 204, 429 simples e duplo, filtro por CNPJ, descarte por esfera/poder, mesmo cabeçalho duas vezes = upsert sem duplicar), `test_run_national_sources.py` (pausa da rodada, retomada, `no_data` por motivo), `test_fct_pncp_compras.py` (colunas novas; objeto oficial). Rodar `make test` e `make check`; TS não muda, `make test/ts` só se um DTO mudar.

## Acceptance Criteria

- Given a Prefeitura com compras no município, when a carga completa roda, then `raw_pncp.compras` recebe só linhas com `cnpj_orgao` igual ao `cnpj_prefeitura`, com `processo`, modalidade real, `data_abertura_proposta` quando existir e valores do cabeçalho, e nenhuma linha de itens ou resultados é gravada.
- Given duas cidades com o mesmo `sequencial_compra` e CNPJs distintos, when ambas carregam, then cada compra fica no seu `portal_slug` (sem vazamento entre tenants).
- Given um 429 isolado, when a consulta repete após 30 s e passa, then a cidade termina `ok`; given dois 429 seguidos, then a rodada do PNCP pausa, a cidade fica `partial` e a retomada recomeça nela sem refazer as cidades `ok`.
- Given uma cidade já carregada, when roda o incremental, then só as compras atualizadas desde a última carga são gravadas (upsert por `numero_controle_pncp`).
- Given o log da rodada, then cada cidade traz requisições, retentativas, 429, timeouts e segundos de espera imposta, separados de segundos de servidor.
- Given Cambuci, Italva e Laje do Muriaé, when rodam, then terminam `no_data` com motivo próprio e nada de outra cidade entra.
- Given dados de itens e resultados já no raw, then continuam intactos e `fct_licitacoes_itens` produz as mesmas linhas de antes.

## Verification

- `make test`, `make check`; `dbt test` no banco de testes.
- Medição local (leitura de rede leve, gravação só em 5544): 2 cidades (Varre-Sai, Aperibé), registrar tempo, requisições e 429 no log. Comparar contagem de compras da Prefeitura com a varredura cega anterior (Varre-Sai 265, Aperibé 64, Itaperuna 236): diferença esperada zero.

## Open Questions

1. **Modalidades: 9 ou 13 por janela?** Só 1, 4, 5, 6, 7, 8, 9, 10 e 12 tiveram compras em 2.050 compras de 8 cidades. (a) 13: ~14 requisições/cidade, ~1,9 min, RJ ~2,9 h; (b) 9: ~10, ~1,4 min, ~2,1 h, mas modalidade rara some em silêncio. **Recomendo (a)**: o custo extra é ~0,8 h na primeira carga e o incremental pode usar só as 9 se o Julio aceitar o risco depois.
2. **Cidades com provedor (Porciúncula, Natividade) usam o novo extrator?** Hoje o CNPJ vem do seed de órgãos e o PNCP entra no objeto de `int_licitacoes` (itens e resultados novos deixam de chegar). (a) Todas as cidades no novo caminho, objeto passa a ser o oficial do cabeçalho (melhor, muda texto exibido); (b) manter o extrator antigo para elas. **Recomendo (a)**, com comparação do objeto antes/depois no runbook. Decisão do Julio, porque muda o que o cidadão lê nelas.
3. **Onde roda a rodada de ~2 h e que gatilho?** O workflow semanal do GitHub (`ingestion-weekly`, desligado até `main` ter o código) comporta ~2 h, mas fica sujeito à latência (Aperibé levou 20 min contra 2,7). (a) GitHub Actions com retomada entre execuções; (b) VPS ou servidor próprio. **Recomendo (a)** na primeira carga e reavaliar após a medição real. Autorização de produção fica com o Julio (Regra 15).
4. **Carga sob demanda: nesta story ou separada?** Exige processo servidor que chame o Python (o `apps/web` é serverless e a consulta leva 1 a 2 min), e uma fila única para não violar o 1 req/s. **Recomendo separar numa 28.15b** e entregar aqui só o fallback: a tela de cidade sem cabeçalho mostra o link "Ver compras no PNCP". O formato do link de busca por município no portal do PNCP NÃO foi verificado; verificar antes de fixar o contrato (a tela fica com a 28.14).
5. **Janela do incremental.** (a) desde a última carga ok menos 2 dias; (b) fixa de 30 dias. **Recomendo (a)**: não perde compras se a rodada atrasar; cai em 365 dias se passar disso. Carga completa de 12 meses mensal pega anulações antigas.
6. **Parada no 429.** Recomendo pausar a rodada inteira do PNCP no segundo 429 seguido (limite não documentado, o spike já viu recusa de requisição isolada por ~1,5 min) em vez de pular para a próxima cidade. Alternativa: pular a cidade e seguir; risco de martelar o servidor.
7. **Uma vez por semana ou diária?** O custo é quase fixo por cidade (~1,3 min), então rodar todas as 92 por dia custa ~2 h/dia. Recomendo semanal para o RJ e escalonar por dia só se a latência permitir. Decisão de produto (frescor da seção PNCP).

## Riscos

- Estimativas NÃO MEDIDAS em escala (latência de 5 a 40 s por requisição muda a conta em uma ordem de grandeza); limite oficial do PNCP NÃO VERIFICADO.
- Linhas antigas (extrator por sequencial) e novas (consulta) compartilham a chave `numero_controle_pncp`; conferir no 5544, só com `SELECT`, que o formato coincide antes de confiar no upsert (a nota de fallback do extrator antigo usava outro formato).
- Valores estimados mudam de soma de itens para valor oficial (diferença de ~1,1% medida em Varre-Sai).

## Escalonamento de decisão (Mary e Julio)

Itens 1, 2, 3 e 4 mudam escopo ou infraestrutura; 5 a 7 têm recomendação segura e podem seguir sem resposta.

## Decisões do Julio (2026-11-25, seguindo as recomendações da Mary)

1. **Modalidades:** 13 na carga completa; o incremental pode usar as 9 depois, se o risco for aceito.
2. **Porciúncula e Natividade:** todas as cidades usam o novo extrator; comparar o objeto antes e depois no runbook. Antes de confiar no upsert, conferir no 5544 (só `SELECT`) o formato de `numero_controle_pncp`.
3. **Onde roda:** GitHub Actions com retomada entre execuções na primeira carga; reavaliar após a medição real. Autorização de produção continua com o Julio (Regra 15).
4. **Sob demanda:** fora desta story (28.15b); aqui só o fallback de link "Ver compras no PNCP", com o formato do link de busca verificado antes de fixar o contrato.
5. **Incremental:** desde a última carga ok menos 2 dias; carga completa mensal.
6. **429:** pausar a rodada inteira do PNCP no segundo 429 seguido.
7. **Frequência:** semanal para o RJ.
