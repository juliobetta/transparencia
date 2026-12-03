---
title: 'Story 28.22: Licitação derivada dos empenhos para processos fora da lista'
type: 'feature'
created: '2026-12-02'
status: 'ready-for-dev'
route: 'dispatch'
review_loop_iteration: 0
context:
  - 'DESIGN.md'
  - 'EXPERIENCE.md'
  - '_bmad-output/implementation-artifacts/deferred-work.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** com a API do PNCP desligada, a lista `fct_licitacoes` não cobre todo processo que recebeu empenho (Porciúncula: 456 de 1.731 processos, R$ 7,4 mi; Natividade: 31 de 766, R$ 3,0 mi). O cidadão não encontra a compra na tela nem na busca global. Além disso, `int_licitacoes` ainda duplica compras do ComprasGov quando a numeração difere do portal (`10` contra `000010`; 13 grupos em Natividade e Porciúncula no banco local, pendência b). A API do PNCP foi lenta e o Julio decidiu removê-la do pipeline.

**Approach:** (1) tirar a API do PNCP dos modelos dbt, do TS, dos testes e do cadence, deixando como únicas origens `raw_comprasgov`, o portal e `empenhos_do_portal`; (2) criar em `int_licitacoes` uma licitação derivada para cada (`portal_slug`, ano, processo) com empenho e sem registro na lista, origem `empenhos_do_portal`, valor somado dos empenhos e texto na tela dizendo que é derivado, não homologado; (3) uma chave normalizada de número+ano (sem zeros à esquerda, `NNNNNN/YY` vira ano 2000+YY) serve só ao anti-join da derivada contra a lista municipal; o `numero_compra` do ComprasGov é o número da modalidade, não do processo, e cruzar por ele deu falso positivo, então o ComprasGov fica fora da chave (revisão da 28.22, aprovada pelo Julio).

## Boundaries & Constraints

**Always:** `portal_slug` em todo join e group by (Regra 23), sem literal de cidade/UF; códigos em lowercase snake_case (Regra 10) e rótulos só na UI; nomes de métrica explícitos (Regra 9); texto da tela passa pelo editor-cidadao (Regra 27); somente banco local (Regra 15); só processos no formato `NNNNNN/YY`, ignorando o resíduo vazio.

**Decisões (Julio, 2026-12-02):** a derivada entra nos totais de `fct_licitacoes_metricas` (tipo `licitacao_propria`) com o valor empenhado líquido, rotulado como "empenhado"; dispensas e inexigibilidades também entram como licitação derivada. Remoção do PNCP (alcance do Julio): sai a origem `api_pncp` e a var `usar_api_pncp` (macros `pncp_origens`, `pncp_origem_principal`, `pncp_compras_da_api`), com os registros e a união nos modelos dbt (staging, `int_licitacoes`, marts, métricas), o que lê `api_pncp` no TS e os testes/fixtures dependentes; os alertas `desagio_extremo_inexequibilidade` e `desconto_nulo_pregao` saem junto (código dbt, TS e catálogo da UI), pois não têm mais fonte e o histórico git guarda o código.

**Never:** inventar valor estimado ou homologado para a derivada; rotular o valor como "homologado"; reativar a API do PNCP; apagar tabelas `raw_pncp*` ou qualquer dado, nem DDL/DML destrutivo; apagar o código de extração do PNCP (`elt/extract/pncp.py`, `elt/load/pncp.py`, alvo `make elt/pncp` e seus testes), que fica por enquanto; remover o ComprasGov (`stg_pncp__compras` segue lendo `raw_comprasgov`); mexer na 28.21b; cruzar só por número sem `portal_slug` e ano.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Processo fora da lista | empenhos `000121/26`, lista sem ele | 1 linha `empenhos_do_portal`, valor = soma de `empenhado_liquido`, com liquidado e pago | N/A |
| Processo na lista | lista tem `000121` ano 2026 | nenhuma derivada | N/A |
| Mesmo número, outro portal | `000121/26` em duas cidades | duas linhas independentes, sem mistura de valores | N/A |
| Numeração diferente | PNCP `121/2026` e empenho `000121/26` | uma linha só | N/A |
| Centenas de empenhos | processo com muitas descrições | descrição = distintas por `data_empenho` asc, separadas por `; `, truncada | corta em fronteira de descrição |
| Resíduo | `      /` ou vazio | ignorado | N/A |

</frozen-after-approval>

## Code Map

- `elt/transform/models/intermediate/int_licitacoes.sql` -- onde entram a CTE `empenhos_derivados` (a partir de `fct_despesas`), o `union all` em `licitacoes_unificadas` e a chave normalizada; `pncp_exclusivas` (anti-join por `numero_compra`/`processo`/`edital`) é a origem da duplicação.
- `elt/transform/models/marts/fct_licitacoes.sql` e `_fct_licitacoes.yml`, `intermediate/_int_licitacoes.yml` -- novas colunas `valor_empenhado_liquido`, `valor_liquidado`, `valor_pago` (nulas fora da derivada) e valor `empenhos_do_portal` em `fonte_objeto`.
- `elt/transform/macros/pncp_origens.sql` e `dbt_project.yml` (var `usar_api_pncp`) -- remover o ramo `api_pncp`, `pncp_compras_da_api` e a var; `pncp_origem_principal` deixa de existir (usos: `int_licitacoes`, `fct_anomalias_fiscais_metricas`).
- `elt/transform/models/staging/pncp/` (`stg_pncp__compras`, `stg_pncp__itens`, `stg_pncp__itens_resultados`, `_sources.yml` sem `raw_pncp`), `marts/fct_pncp_compras.sql`, `fct_pncp_cobertura_compras.sql` (`total_compras_api_pncp`, `pncp_completo`), `fct_licitacoes_itens.sql`, `fct_coletas_por_fonte.sql`, `fct_lacunas_conhecidas.sql`, ymls, seeds `seed_fontes_coleta.csv`/`seed_lacunas_conhecidas.csv` -- tirar `origem_dado = 'api_pncp'` e o que só existia por ela; testes singulares `assert_pncp_*` conferir.
- `elt/transform/models/marts/metrics/fct_anomalias_fiscais_metricas.sql` (~l.350-365, CTE por `api_pncp`) e `_fct_anomalias_fiscais_metricas.yml` (~l.189-229, linhas `api_pncp`, `accepted_values`) -- remover os alertas de preço.
- `packages/db/src/queries/compras-pncp.ts` (l.277 `where origem_dado = 'api_pncp'`, l.507; tipo `OrigemDadoCompraPncp`), `radar-civico-alertas.ts`, `apps/web/app/[portalSlug]/view-model.tsx` e specs -- ajustar ao caminho único e tirar os dois alertas.
- `elt/conftest.py:195` (`usar_api_pncp: true`), `elt/tests/test_pncp_desligado.py`, `test_fct_pncp_compras.py`, `test_fct_licitacoes_itens.py`, `test_fct_coletas_por_fonte.py`, `test_fct_lacunas_conhecidas.py` -- reescrever sem a var. Manter `elt/extract/pncp.py`, `elt/load/pncp.py`, `elt/tests/test_pncp_orgaos_por_cnpj.py`, `extract/__tests__/test_pncp.py` e `make elt/pncp`.
- `elt/core/cadence.py` (`UNSCHEDULED_SOURCES["pncp"]`) -- não há arquivo de workflow do PNCP em `.github/workflows` (só `ingestion-comprasgov.yml` e `ingestion-weekly.yml`, sem PNCP; a 28.21 já tirou); remover a entrada só se nenhum teste de cobertura de cadence exigir a chave, senão reescrever o texto.
- `docs/atualizacao-de-fontes-e-copia-raw.md` (alertas de preço vazios) e `_bmad-output/implementation-artifacts/deferred-work.md` (pendências b e c, ~l.604) -- atualizar.
- `elt/transform/models/marts/fct_despesas.sql` -- fonte: `licitacao_numero`, `licitacao_modalidade`, `descricao`, `data_empenho`, `empenhado_liquido`, `liquidado`, `pago`; não alterar.
- `elt/transform/models/marts/metrics/fct_licitacoes_metricas.sql` (`licitacoes_proprias`, filtros `%adesa%`) e `fct_licitacoes_modalidades_metricas.sql` (hoje só `fct_contratos`) -- conferir efeito; snake_case da modalidade derivada continua casando com `%adesa%`.
- `packages/db/src/queries/licitacoes-metrics.ts` (~l.700-960, filtro `fonte_objeto = 'pncp'`) e `licitacoes-contratos-search.ts` (~l.125-175, tsvector sobre `objeto`/`discriminacao`) -- expor `fonteObjeto` e os valores; a busca precisa achar a descrição concatenada.
- `packages/db/tests/fixtures/seed.ts` (~l.1004-1056) e `elt/tests/test_db.py` -- fixtures e paridade das colunas novas.
- `apps/web/app/[portalSlug]/licitacoes/` e componentes em `packages/ui` que usam `fonteObjeto` -- texto "derivado da soma dos empenhos" e rótulo "empenhado". Link "Consultar no PNCP" pelo número do processo e ano (`pncpSearchUrlByProcess`, busca `?q=NNN/AAAA`, sem zeros à esquerda). O bloco "Itens Licitados" não aparece na derivada, que não tem itens.

## Tasks & Acceptance

**Execution (ordem: primeiro a remoção do PNCP, depois a derivada; commits separados):**
- [ ] macros, staging, marts, métricas, TS, testes e fixtures listados no Code Map -- remover `api_pncp` e `usar_api_pncp`; ComprasGov vira o único caminho; sem DDL/DML destrutivo e sem tocar em `raw_pncp*`
- [ ] `fct_anomalias_fiscais_metricas.sql`, ymls, `radar-civico-alertas.ts`, `view-model.tsx` -- remover os alertas `desagio_extremo_inexequibilidade` e `desconto_nulo_pregao`
- [ ] `elt/core/cadence.py` e docs -- conforme Code Map
- [x] `elt/transform/models/intermediate/int_licitacoes.sql` -- CTE de derivadas (grão `portal_slug`, ano, `empresa_id`, número; anti-join contra a lista municipal por `portal_slug`+ano+número normalizado, sem `empresa_id`, porque os empenhos vêm de várias entidades da mesma cidade); a chave normalizada NÃO se aplica ao ComprasGov (enriquecimento, compras exclusivas e anti-join da derivada seguem como antes) -- fecha a lacuna; a duplicação ComprasGov × portal por numeração (pendência b) segue registrada no `deferred-work.md`
- [ ] `elt/transform/models/intermediate/_int_licitacoes.yml`, `marts/fct_licitacoes.sql`, `marts/_fct_licitacoes.yml` -- colunas novas e testes (`accepted_values` de `fonte_objeto`, unicidade de `licitacao_id`)
- [ ] `elt/transform/models/marts/metrics/fct_licitacoes_metricas.sql` -- derivada entra em `licitacoes_proprias` com `licitacao_valor` = empenhado líquido; modalidade em snake_case
- [ ] `packages/db/src/queries/licitacoes-metrics.ts`, `licitacoes-contratos-search.ts` -- DTOs com nomes explícitos, busca pela descrição
- [ ] `packages/db/tests/fixtures/seed.ts`, `elt/tests/test_db.py` e testes de query -- cenários da matriz (inclui tenant duplicado e numeração diferente)
- [ ] `apps/web/app/[portalSlug]/licitacoes/*` e `packages/ui` -- texto de estimativa pelo editor-cidadao, rótulo "empenhado", mapeamento do código de modalidade para rótulo
- [ ] `_bmad-output/implementation-artifacts/deferred-work.md` e `docs/atualizacao-de-fontes-e-copia-raw.md` -- baixar as pendências (b) e (c) e trocar "alertas de preço vazios" por "alertas de preço removidos"

**Acceptance Criteria:**
- Given o pipeline dbt sem a var `usar_api_pncp`, when roda no Docker local, then nenhum modelo, teste ou fixture referencia `api_pncp` ou `raw_pncp`, `raw_pncp*` continua intacto no banco e `grep -r "api_pncp\|usar_api_pncp"` nos modelos, TS e testes não acha nada.
- Given `int_licitacoes` após a mudança, when se agrupa por `portal_slug`, ano e número normalizado, then nenhuma derivada repete processo da lista municipal (Natividade 31 derivadas, R$ 2.870.441,84; Porciúncula 456, R$ 7.436.774,25). A duplicação com o ComprasGov por numeração diferente não é tratada aqui (12 grupos locais de número igual, que podem ser compras distintas).
- Given o radar cívico, when carrega, then não lista os alertas de preço e nenhum teste espera `api_pncp`.
- Given Porciúncula e Natividade no banco local, when `int_licitacoes` roda, then não há processo com empenho `NNNNNN/YY` sem linha em `fct_licitacoes`, e o total das derivadas fecha com a soma de `empenhado_liquido` por processo.
- Given `000121/26` nas duas cidades, when consultado, then cada portal mostra só os próprios valores (Porciúncula R$ 143.721,96 empenhado líquido, 96.200,00 liquidado, 0 pago).
- Given uma licitação derivada, when exibida, then a tela diz que o valor vem da soma dos empenhos, nunca "homologado", e a busca global a encontra por palavra da descrição de um empenho.
- Given qualquer portal de outro estado ou ano 2017/2027, when o modelo roda, then nada depende de literal de cidade, UF ou ano.

## Implementation Notes

Desvios aprovados pelo Julio na revisão da 28.22:
- Link do PNCP na derivada: decisão explícita do Julio de continuar exibindo o link para o PNCP pelo número do processo licitatório; se a busca não achar o processo, ele aceita ("paciência"). A derivada não tem CNPJ nem sequencial, então o link é a busca do PNCP por `número/ano` (a busca acrescida do nome do município estreitaria o resultado, mas exige levar o nome até a seção; não feito). Isso substitui a decisão anterior de não implementar o link.
- Selo do cabeçalho do modal da derivada: "Derivada dos empenhos" no lugar de "Não informada" (dado derivado diz que é derivado, Regra 27).
- `elt/tests/test_pncp_orgaos_por_cnpj.py` foi apagado: ele testava o `stg_pncp__compras` resolvendo a cidade pelo CNPJ, e o staging agora resolve por `cod_ibge`. A macro `pncp_orgaos_por_cnpj` segue no repositório e o teste singular `assert_cnpj_prefeitura_unico_e_sem_colisao_com_orgaos` cobre a unicidade do CNPJ.
- `raw_pncp` segue declarado em `models/staging/pncp/_sources.yml` (nenhum modelo dbt o lê), porque `test_copiar_raw` e os testes de extração dependem dele.
- Removidos além do spec, por só existirem por causa da API: `anomaliaDesconto` (DTO, query e modal da compra), o estado de cobertura `pncp_completo` e a lacuna `compras_pncp_e_comprasgov` do `seed_lacunas_conhecidas`.

## Design Notes

Decisões minhas (sem impacto visível além do descrito): `situacao_codigo` da derivada = `nao_informada` (não entra em "em andamento"); descrição limitada a 2.000 caracteres; derivadas só para `ano >= 2021` (mart já filtra); o anti-join ignora `empresa_id` porque o mesmo processo pode ser registrado por outra entidade; a derivada mantém uma linha por `empresa_id` para não quebrar `licitacao_id`.

Riscos: (1) o escopo cresceu (remoção do PNCP + derivada); por isso os dois commits separados, remoção primeiro, e a story fica acima de 1.600 tokens, risco aceito; (2) `fonte_objeto = 'pncp'` hoje designa também as linhas do ComprasGov; manter o valor `pncp` nelas para não reescrever filtros de `licitacoes-metrics.ts` além do necessário; (3) a remoção não pode derrubar `fct_pncp_compras`/cobertura (ComprasGov continua); só `total_compras_api_pncp` e o estado `pncp_completo` perdem sentido; (4) a pendência (c), Porciúncula sem as 43 compras da Licitanet, passa a ser resolvida pela derivada.

## Verification

**Commands:**
- `make test` e `make check` -- expected: verdes
- `pnpm test` e `pnpm typecheck` -- expected: verdes
- `dbt build --select int_licitacoes+ fct_licitacoes+` só contra o Docker local (5544) -- expected: testes passam; conferir contagem de lacuna = 0 em Porciúncula e Natividade
