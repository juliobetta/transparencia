---
title: 'Story 28.21c: Teto do RGF em 5 e MSC com 3 Simultâneas'
type: 'feature'
created: '2026-12-03'
status: 'ready-for-dev'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '_bmad-output/implementation-artifacts/28-21b-siconfi-so-delta-e-sondagem-do-msc.md'
  - 'docs/atualizacao-de-fontes-e-copia-raw.md'
  - 'docs/rodada-cidades-sem-provedor.md'
---

## Intent

**Problema:** a sondagem do SICONFI de 2026-12-03 (28.21b) passou limpa com a MSC em 3 e em 5 simultâneas (40 pedidos, todos 200, sem 429, 403 nem 5xx, sem cabeçalho de limite nem `Retry-After`; latência média 1,70 s e 1,95 s contra 1,76 s serial). O teto do RGF segue em 3 e a MSC segue serial.

**Decisões do Julio (2026-12-03):**
1. RGF: `SICONFI_RGF_MAX_CONCURRENCY` sobe de 3 para 5.
2. MSC: 3 simultâneas na rotina recorrente (não 5). Fica em 3 até a carga histórica rodar sem 429/5xx; subir a 5 só em decisão futura com essa evidência.
3. SIOPE Olinda e BNAFAR: lacuna dada por documentada com o que a sondagem trouxe; sem nova sondagem.
4. Carga histórica do MSC: **fora desta story** (custo e Regra 15); só com autorização explícita do Julio.

Passo 4 da sondagem (10 e 12 simultâneas) não foi aprovado e segue fora de escopo.

## Achados do código (verificados em 2026-12-03)

- Teto por fonte: `Source.max_concurrency` (`elt/scripts/run_national_sources.py:86`, padrão 1) vira um `BoundedSemaphore` por fonte em `run_round` (l.~641). Só fontes de escopo `city` entram. O aviso "acima do teto da fonte" (l.~647) só dispara quando `workers > teto > 1`.
- RGF: `SICONFI_RGF_MAX_CONCURRENCY = 3` (l.95), usada em `Source("siconfi_rgf", ...)` (l.124).
- MSC: `Source("siconfi_msc", ..., supports_months=True)` (l.~137) não declara `max_concurrency`, então herda 1. **Além disso**, a fase 5 de `elt/scripts/atualizar_fontes_nacionais.py` (l.~215-226) chama `national.run_round(...)` sem `workers`, e o padrão de `run_round` é 1. Só `round_of(PHASE_CHEAP, workers=workers)` repassa `--workers`. Mudar apenas o teto da fonte não liberaria nada: é preciso também repassar `workers` nas duas chamadas da MSC.
- Fases da rotina são sequenciais: a fase 5 (MSC) roda depois de baratas, lote, UF, estaduais, ComprasGov e PNCP, e antes do INEP. Nenhuma outra fonte roda junto com a MSC. A concorrência é só entre cidades da própria MSC. Isso respeita a regra da 28.21b ("MSC e ComprasGov nunca em paralelo com outras fontes pesadas").
- `Retry-After`: já tratado (28.21b). `SiconfiApiClient` em `elt/extract/siconfi_msc.py` espera o indicado até `MAX_RETRY_AFTER_SECONDS` (120 s); acima disso levanta `RetryAfterExceededError`, a cidade vira `partial` com `retry_after=NNNs`, e `run_city_task` adiciona a fonte a `paused_sources`, deixando as cidades restantes pendentes (vale para chaves `siconfi*`, incluindo a MSC). Coberto por `test_siconfi_delta_e_retry_after.py` e `test_retry_after_acima_do_teto_pausa_a_fonte...`. 429 sem cabeçalho mantém o recuo fixo. Com 3 em voo, um 429 pausa a fonte e as cidades que já estavam em voo terminam; nenhuma é perdida (ficam sem registro `ok` e a retomada as pega).

## Mudanças

Poucos arquivos; raw, dbt e telas não mudam.

1. `elt/scripts/run_national_sources.py`
   - `SICONFI_RGF_MAX_CONCURRENCY = 5`.
   - Nova constante `SICONFI_MSC_MAX_CONCURRENCY = 3`, ao lado da do RGF, com comentário: sobe a 5 só com decisão futura baseada na carga histórica sem 429/5xx. Voltar ao valor anterior = trocar a constante (RGF 3, MSC 1).
   - `Source("siconfi_msc", ..., max_concurrency=SICONFI_MSC_MAX_CONCURRENCY)`.
   - Comentário de `max_concurrency` (l.~84-86): trocar o trecho "O RGF sobe para 3 (...só passa de 3 depois de sondagem limpa e nova decisão)" por: o RGF tem teto 5 e a MSC 3 (decisão de 2026-12-03, após sondagem limpa de 3 e 5 simultâneas); acima disso só com nova sondagem e decisão.
   - Ajustar `--workers` help se citar o teto (l.~789), se necessário.
2. `elt/scripts/atualizar_fontes_nacionais.py`: passar `workers=workers` nas duas chamadas de `run_round` da MSC (com e sem raw). Atualizar o docstring/plano (`plan_phases`: "fase 5: msc, serial") para "msc, até 3 cidades ao mesmo tempo" e o texto de `--workers` (hoje "na fase 1") para cobrir a fase da MSC. Padrão de `--workers` é 3, então a rotina passa a usar 3 na MSC sem flag nova.
3. Testes (hoje travam os valores):
   - `elt/tests/test_run_national_sources_workers.py:110`: `siconfi_rgf` com `workers=5` afirma `<= SICONFI_RGF_MAX_CONCURRENCY == 3` e o aviso "acima do teto". Passa a `== 5` e `workers` maior que 5 (ex.: `MAX_WORKERS`, 8) para o aviso e o teto continuarem exercitados; renomear o teste ("cinco").
   - `elt/tests/test_atualizar_fontes_nacionais.py:142`: `max_concurrency == 1` da MSC passa a `== SICONFI_MSC_MAX_CONCURRENCY == 3`; renomear `..._e_serial`. Esse teste usa `workers=3`; manter.
   - Novos: (a) MSC limitada a 3 mesmo com `workers=8` (`ConcurrentRunner`, `sources=("siconfi_msc",)`, `1 < max_running <= 3` e aviso de teto); (b) `run_update` repassa `workers` à MSC (runner concorrente na fase 5 chega a mais de 1 em voo com `workers=3`, e a 1 com `workers=1`); (c) a MSC não roda junto com outra fonte (com `ConcurrentRunner` registrando a fonte de cada comando em voo, nenhuma fase mistura `siconfi_msc` com outra); (d) um `Retry-After` acima do teto na MSC pausa a fonte e deixa as cidades seguintes pendentes (espelho do teste existente do RGF).
4. Documentação
   - `docs/atualizacao-de-fontes-e-copia-raw.md`: linha "Teto do RGF" (l.18) passa a "até 5 cidades (RGF) e 3 (MSC)", sem "A MSC segue serial"; linha SIOPE/BNAFAR (l.21) vira registro final da sondagem (abaixo).
   - `docs/rodada-cidades-sem-provedor.md:176`: "MSC e PNCP nunca em paralelo" passa a "PNCP nunca em paralelo; MSC até 3 cidades ao mesmo tempo (nunca junto com outra fonte)". Revisar também o "~95 s por cidade" (a sondagem mediu ~21 s por cidade-ano só de latência serial).
   - `docs/runbook-fallbacks-de-tenant-pncp-e-deploy.md:166`: a frase "fontes fora do PNCP: uma cidade por vez" já está desatualizada desde o RGF; ajustar para citar os tetos por fonte.
   - `_bmad-output/implementation-artifacts/deferred-work.md` (entrada da 28.21b, l.~600): trocar "SIOPE Olinda e BNAFAR aguardam" por documentadas, e na entrada do final (l.~612) remover "Seguem abertas na 28.21b: SIOPE Olinda e BNAFAR".
   - Registro da sondagem no spec da 28.21b: uma linha apontando a 28.21c.

## Lacunas SIOPE Olinda e BNAFAR (como documentar)

- SIOPE Olinda: raiz do serviço `DADOS_ABERTOS_SIOPE/versao/v1/` e tutorial do FNDE responderam 200. `$metadata` devolveu 500 duas vezes (30 s entre elas); URL era deduzida, então o 500 pode ser da URL e não de limite. Sem cabeçalho de limite visto. Sem sondagem de volume; sem carga em lote.
- BNAFAR: não sondado (3 GETs não saíram); a fonte vira e-SUS AF por volta de 15/12/2026, então a pesquisa perdeu o sentido. Raiz do BNAFAR respondeu 200 na descoberta.
- Ambas ficam documentadas como "resposta parcial, sem decisão que dependa delas". Sem repetir sondagem.

## Ressalvas e riscos aceitos

- A sondagem durou ~1 min (29 s e 31 s de relógio por passo; 15 e 25 pedidos). Não prova carga sustentada de horas. O teto da MSC em 3 (e não 5) e a decisão de só subir depois da carga histórica sem 429/5xx existem por isso. Risco aceito pelo Julio.
- A MSC com 3 simultâneas abre 3 conexões com o Postgres local; dentro do limite (`MAX_WORKERS` = 8, padrão de 100 conexões).
- Falha em 429/5xx: `Retry-After` até 120 s é esperado; acima disso a fonte pausa e a retomada (mesmo comando no mesmo dia) continua. Sem `Retry-After`, recuo fixo. Para voltar ao comportamento anterior, basta trocar as constantes (`SICONFI_RGF_MAX_CONCURRENCY = 3`, `SICONFI_MSC_MAX_CONCURRENCY = 1`).

## Boundaries

**Always:** raw igual ao atual; sem slug, UF ou ano fixo (Regra 23); identificadores novos em inglês, domínio fiscal em português (Regra 26); só banco local do Docker, sem `db/test/build` (Regra 15); commits convencionais sem número de story (Regra 19); sem push, sem PR.

**Never:** rodar a carga histórica do MSC; subir a MSC a 5; passos 4 da sondagem (10 e 12 simultâneas); sondar de novo SIOPE ou BNAFAR; mexer em dbt, raw ou telas.

## Próximo passo (fora desta story)

Carga histórica única do MSC (5.569 municípios x 12 meses por ano; ~32 h só de latência serial; a 3 simultâneas, ~18 h pelo ganho de 1,8x medido, sem contar pausas), só com autorização explícita do Julio por causa do custo e da Regra 15. Ela é a evidência que decide uma eventual subida para 5.

## Verificação

`make test` (teste de `elt/`), `make check`. Sem tela afetada, então sem `pnpm test`/`typecheck` além do que o CI já roda.

## Dúvidas para o Julio

1. `--workers` padrão da rotina é 3. Isso já dá 3 simultâneas na MSC sem flag nova. Ok? (alternativa: parâmetro separado só para a MSC, descartado por mais código.)
2. A MSC nunca roda junto com outra fonte porque as fases são sequenciais; manter essa ordem como regra travada por teste (item 3c)?
