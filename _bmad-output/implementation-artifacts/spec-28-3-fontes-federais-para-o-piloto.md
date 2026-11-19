---
title: 'Fontes federais para o piloto (SIOPS, SIOPE, CNES, obras, Siconfi e farmácia)'
type: 'feature'
created: '2026-11-19'
status: 'review'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-28-context.md'
  - '{project-root}/_bmad-output/implementation-artifacts/spec-28-2-nivel-de-cobertura-por-secao-camada-de-dados.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** o portal do piloto (`itaperuna-rj`, `provider: ''`) não tem provedor municipal, e os alvos `make elt/*` e os CLIs `extract/run.py` e `load/run.py` importam o módulo do provedor e leem o seed de órgãos; sem isso, as fontes nacionais (que só precisam do código IBGE) nem rodam.

**Approach:** o extrator e o carregador passam a ignorar o provedor quando ele é vazio e rodam só as fontes nacionais; SIOPS, SIOPE, CNES, ObrasGov, Siconfi (RREO/MSC e RGF) e farmácia carregam no banco local do Docker, sem tabela ou schema novo por município. Um indicador da camada de dados mostra quantos municípios da UF têm estoque na base por `sigla_sistema_origem`, com alerta no log da carga.

## Boundaries & Constraints

**Always:** só banco local (`localhost:5544`, Regra 15); `make db/backup` antes da primeira carga; `portal_slug`/código IBGE na chave (Regras 23 e Epic 26); nenhum literal de município, UF ou ano; cálculo do indicador em `@transparencia/db`/dbt (Regra 2); códigos em snake_case (Regra 10); identificadores e logs novos em inglês; commits sem story/task (Regra 19).

**Never:** não mexer nos portais `porciuncula_prefeitura` e `natividade_prefeitura`; não criar schema por município; não rodar nada contra produção; não afirmar obrigatoriedade ou "descumpre" sobre farmácia; não tratar ausência de estoque como falha ou apagão.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Portal sem provedor | `provider: ''`, sem seed de órgãos, `--only farmacia_sus` | extrai e carrega só a fonte nacional | N/A |
| Sem `--only` | portal sem provedor | roda as fontes nacionais; pula portal municipal com log informativo | N/A |
| Farmácia sem estoque | API devolve vazio para o código de 6 dígitos | coleta registrada como `sem_dado`, estoque anterior preservado | nunca falha nem apagão |
| Código de 7 dígitos | `3302205` | `codigo_ibge6` → `330220`; teste cobre os dois formatos | N/A |
| Fonte falha | HTTP/timeout | `fonte_indisponivel` via `registro_coletas`; demais fontes seguem | exit 1 só pela fonte |
| Queda de `HORUS` | contagem de municípios com estoque em `HORUS` cai entre duas cargas sem subida correspondente em `SI_BNAFAR` (inclui queda dos dois) | `WARNING` no log da carga | N/A |

</frozen-after-approval>

## Decisões (Julio, 2026-11-19)

1. **Universo do indicador de farmácia por sistema:** opção (c), coleta estadual leve só com a contagem por município e `sigla_sistema_origem`, em tabela própria e sem cadastrar portais (sem criar tenants). Exige extrator e tabela novos.
2. **Limiar da "queda brusca":** queda de `HORUS` sem subida correspondente de `SI_BNAFAR`; a queda simultânea dos dois também dispara.
3. **Alcance do CNES:** ambos (estabelecimentos que a farmácia já traz e `make elt/saude-datasus` do município), com as competências limitadas aos últimos 12 meses; roda só no Docker local (Regra 15).

4. **Pós-implementação, falha da coleta estadual:** cadastrar a fonte `farmacia_sus_uf` no catálogo (`seed_fontes_coleta`) e registrar a falha em `registro_coletas`, sem afetar a coleta da farmácia do portal.
5. **Pós-implementação, amostra por município:** a coleta estadual passa a paginar por completo, para um município com `HORUS` e `SI_BNAFAR` não aparecer com um só sistema.
6. **Pós-implementação, saúde `parcial` no piloto:** investigar se `periodos_candidatos` (28.2) precisa estender para o SIOPS e corrigir se a seção estiver `parcial` indevidamente.

7. **Review, D1:** criar `raw_farmacia_sus.municipios_por_sistema` em `ensure_farmacia_sus_tables`, para `make elt/farmacia-sus` não quebrar em banco novo.
8. **Review, D2:** `sem_dado` da farmácia tem tratamento próprio e sai da lista de "vazio suspeito"; antes de corrigir, confirmar o filtro de `coletas.json`.
9. **Review, D3:** o estoque preservado e visível vale sobre `sem_dado_na_fonte` na cobertura; alinhar `docs/fontes-federais-piloto.md` ao SQL e à spec.
10. **Review, D4:** alarme de `HORUS` ganha limiar mínimo de queda e distingue resposta vazia de erro; continua só em log.
11. **Review, D5:** renomear `total_municipios_com_estoque` (conta municípios sem estoque na linha `sem_estoque`, Regra 9) e ajustar o contrato do DTO.
12. **Review, patches 1 a 10:** testes de `load/run.py` com `provider=""` e do `SystemExit` de `pipeline.py`; testes do caminho de sucesso da coleta estadual; `municipios_por_sistema.json` fora da pasta `farmacia_sus/` (falha isolada); `rows_loaded["farmacia_sus_uf"]` pelo retorno do loader, com log no pulo; `sistema_nao_informado`; filtro de `data_hora_coleta` nula; testes dbt (`not_null`, `accepted_values`); validação do slug em `farmacia.ts`; comparação de data do alarme como data; retry na chamada de municípios do IBGE.

## Code Map

- `elt/extract/run.py` -- importa `elt.extract.{provider}.{slug}.api_endpoints` e `portal.load_orgaos()` (seed `seed_<slug>_orgaos.csv`, inexistente no piloto); fontes nacionais já chaveiam por `cod_ibge` (siconfi 106-137, obrasgov 168, farmacia 184, siope/siops 224+).
- `elt/load/run.py` -- linha 230 importa o módulo do provedor; `resolve_raw_schema` (linha 232) levanta erro sem provedor; linha 455 `raw_{provider}`; ramos de siconfi, siope, siops, obrasgov, farmácia já usam schema próprio.
- `elt/core/config.py` -- `resolve_raw_schema`, `PortalConfig.load_orgaos`; `provider` vazio é válido desde a 28.1.
- `elt/core/pipeline.py` -- importa o provedor no import do módulo; verificar se `make pipeline*` precisa do mesmo tratamento.
- `Makefile:76-123` -- `elt/siconfi`, `siconfi-rgf`, `siope`, `siops`, `farmacia-sus` (percorre `elt/portals/*.yml`; `elt/farmacia-sus` roda dbt no fim); `elt/saude-datasus` já iterava portais sem provedor.
- `elt/extract/farmacia_sus.py` -- `codigo_ibge6`, `coleta_com_falha`, `sigla_sistema_origem`; `elt/load/farmacia_sus.py` -- carga e coleta.
- `elt/extract/siops.py:49-64` -- `INDICADORES_TELA` (2.1, 3.1, 3.2) e `INDICADOR_MINIMO = "3.2"`; `consulta_ano` lê a mesma tela do SIOPS.
- `elt/scripts/register_municipio.py` -- cadastra o portal sem provedor (28.1); reaproveitar nos testes.
- `elt/transform/models/marts/fct_farmacia_estoque*.sql`, `fct_cobertura_secao.sql` (28.2) -- onde o indicador e a cobertura se apoiam; `packages/db/src/queries/{farmacia,cobertura-secao}.ts`.
- Testes: `elt/extract/__tests__/test_run_siope_siops.py`, `test_farmacia_sus.py`, `elt/load/__tests__/test_farmacia_sus_loader.py`, `elt/tests/test_multitenant_integrity.py`.

## Tasks & Acceptance

**Execution:**
- [ ] `elt/core/config.py`, `elt/extract/run.py`, `elt/load/run.py`, `elt/core/pipeline.py` -- ignorar provedor e seed de órgãos quando `provider` é vazio; pular só o ramo municipal -- destrava as fontes nacionais
- [ ] `Makefile` -- conferir cada `elt/*` federal com portal sem provedor; `elt/farmacia-sus` sem quebrar no loop -- AC do `make`
- [ ] `elt/extract/__tests__/test_run_portal_sem_provedor.py` -- portal sem provedor para siope, siops, siconfi, obrasgov e farmácia -- evita regressão
- [ ] `elt/extract/__tests__/test_farmacia_sus.py` -- 6 dígitos ao lado de `codigo_ibge6`; vazio vira `sem_dado`; nota da data de vencimento do Hórus (~15/12/2026) -- AC de farmácia
- [ ] `elt/transform/models/marts/fct_farmacia_municipios_por_sistema.sql`, yml, `packages/db/src/queries/farmacia.ts` -- municípios da UF com estoque por `sigla_sistema_origem` (universo conforme Questão 1) -- camada de dados
- [ ] `elt/load/farmacia_sus.py` -- `WARNING` quando a contagem cai além do limiar (Questão 2) -- sinal da migração
- [ ] `elt/extract/__tests__/test_siops.py` e nota em `docs/` -- conferir os 3 indicadores contra a tela do SIOPS e registrar a conclusão sobre o mínimo de saúde -- AC do SIOPS
- [ ] Execução local das cargas para o município do piloto e registro em Implementation Notes (linhas por fonte e cobertura da 28.2) -- prova do AC

**Acceptance Criteria:**
- Given o portal do piloto, when as cargas rodam no Docker local, then SIOPS, SIOPE, CNES (conforme Questão 3), ObrasGov, Siconfi (RREO/MSC e RGF) e farmácia carregam sem tabela ou schema novo por município.
- Given `make elt/farmacia-sus PORTAL=<piloto>`, when o portal não tem provedor, then conclui sem erro de importação.
- Given um segundo portal com os mesmos códigos internos, when se consulta um, then nada do outro aparece.
- `make test`, `make check`, `make test/ts` e `pnpm typecheck` passam.

## Implementation Notes

Cargas locais (Docker 5544, `make db/backup` antes: `docker/backups/raw-20261119-124925.dump`), portal `itaperuna-rj`, sem tabela ou schema novo por município:

| Fonte | Linhas |
|-------|--------|
| siconfi_msc | 13.854 (2021–2026) |
| siconfi_rgf | 2.866 |
| siope | 36 |
| siops | 48 (3 indicadores; ver `docs/fontes-federais-piloto.md`) |
| obrasgov | 450 (65 projetos) |
| farmacia_sus | estoque 0 (`sem_dado`), CNES 691 estabelecimentos |
| farmacia_sus_uf (RJ) | 63 municípios em HORUS, 5 em SI_BNAFAR, 26 sem estoque, de 92 |
| CNES/DATASUS (12 competências, 202511–202610) | leitos 72, profissionais 12; SIA até 202608 e SIH até 202609 (meses seguintes ainda não publicados) |

Cobertura (28.2) do piloto: educação `completa`, obras `completa`, despesas/receitas/saúde `parcial`, farmácia `sem_dado_na_fonte`, contratos e emendas `fonte_nao_configurada`.

Decisões de implementação:
- `sem_dado` é um terceiro `status_coleta`; conta como coleta da fonte, com `total_linhas` só do estoque (CNES não conta), e `fct_cobertura_secao` mostra `sem_dado_na_fonte` em vez de `fonte_indisponivel`.
- Coleta estadual `farmacia_sus_uf` só roda quando nomeada (`make elt/farmacia-sus-uf`), por código IBGE e sem `portal_slug` (não é de nenhum tenant); falha dela é registrada como fonte `farmacia_sus_uf` (catálogo, `sob_demanda`) sem afetar a farmácia do portal, e a coleta pagina por completo.
- SIOPE/SIOPS do piloto: o 2026 chega só pela consulta, no bimestre 4 (SIOPS) — educação (SIOPE) saiu `completa`; saúde saiu `parcial` por `saude_producao` (última coleta local de 0 linhas), não pelo SIOPS (`completa`); `periodos_candidatos` não precisa estender.
- A 12ª competência de SIA/SIH ainda não existe nas fontes; a execução de `saude-datasus` foi morta uma vez por memória (137) e refeita mês a mês.

## Spec Change Log

## Review Triage Log

Decisões 7 a 12 aplicadas: tabela estadual criada em `ensure_farmacia_sus_tables`; `sem_dado` fora do vazio suspeito (o filtro de `coletas.json` já existia, mas CNES vazio ainda zerava a contagem); cobertura prioriza estoque visível e falha mais recente; alarme com mínimo de 3 municípios e só log; coluna renomeada para `total_municipios_no_sistema`; arquivo estadual em `farmacia_sus_uf/`.

## Design Notes

`epic-28-context.md` é anterior à última edição de `epics.md`; o conteúdo da 28.3 não mudou, então foi usado sem recompilar. A 28.2 deixou a escolha de período para SIOPE/SIOPS (nível decidido pela coleta); com o dado do piloto, registrar aqui se `periodos_candidatos` precisa estender.

## Verification

**Commands:**
- `make test` e `make check` -- expected: passam
- `make test/ts` e `pnpm typecheck` -- expected: passam
- `make elt/farmacia-sus PORTAL=itaperuna-rj` (banco local) -- expected: conclui; coleta `sem_dado` ou com estoque, nunca falha por provedor
