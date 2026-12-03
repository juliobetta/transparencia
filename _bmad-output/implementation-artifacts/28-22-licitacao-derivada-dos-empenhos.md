---
title: 'Story 28.22: Licitação derivada dos empenhos para processos fora da lista'
type: 'feature'
created: '2026-12-02'
status: 'draft'
route: 'dispatch'
review_loop_iteration: 0
context:
  - 'DESIGN.md'
  - 'EXPERIENCE.md'
  - '_bmad-output/implementation-artifacts/deferred-work.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** com a API do PNCP desligada, a lista `fct_licitacoes` não cobre todo processo que recebeu empenho (Porciúncula: 456 de 1.731 processos, R$ 7,4 mi; Natividade: 31 de 766, R$ 3,0 mi). O cidadão não encontra a compra na tela nem na busca global. Além disso, `int_licitacoes` duplica compras quando a numeração difere entre portal e outra origem (pendência b do deferred-work).

**Approach:** criar em `int_licitacoes` uma licitação derivada para cada (`portal_slug`, ano, processo) com empenho e sem registro na lista, com origem `empenhos_do_portal`, valor somado dos empenhos e texto na tela dizendo que é derivado, não homologado. Uma chave normalizada de número+ano (sem zeros à esquerda, `NNNNNN/YY` vira ano 2000+YY) serve ao cruzamento e ao anti-join de `pncp_exclusivas`.

## Boundaries & Constraints

**Always:** `portal_slug` em todo join e group by (Regra 23), sem literal de cidade/UF; códigos em lowercase snake_case (Regra 10) e rótulos só na UI; nomes de métrica explícitos (Regra 9); texto da tela passa pelo editor-cidadao (Regra 27); somente banco local (Regra 15); só processos no formato `NNNNNN/YY`, ignorando o resíduo vazio.

**Never:** inventar valor estimado ou homologado para a derivada; rotular o valor como "homologado"; reativar a API do PNCP; mexer na 28.21b; cruzar só por número sem `portal_slug` e ano.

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

## Open Questions

1. Os totais de `fct_licitacoes_metricas` (tipo `licitacao_propria`) devem incluir a derivada? — options: incluir com `licitacao_valor` = empenhado líquido (recomendado: a lacuna de R$ 10,4 mi aparece nos totais; o rótulo da tela explica que é empenhado) / excluir e mostrar a derivada só na lista e na busca (totais seguem só com o que a lista registra, mas ficam abaixo da realidade).
2. Processos de `dispensa` e `inexigibilidade` (maioria dos 456 de Porciúncula) entram na lista como licitação derivada? — options: sim, como a lista já traz dispensas (recomendado: coerente com o que existe) / não, só modalidades com disputa (lista fica menor, dispensas sem empenho ficam fora da busca).

## Code Map

- `elt/transform/models/intermediate/int_licitacoes.sql` -- onde entram a CTE `empenhos_derivados` (a partir de `fct_despesas`), o `union all` em `licitacoes_unificadas` e a chave normalizada; `pncp_exclusivas` (anti-join por `numero_compra`/`processo`/`edital`) é a origem da duplicação.
- `elt/transform/models/marts/fct_licitacoes.sql` e `_fct_licitacoes.yml`, `intermediate/_int_licitacoes.yml` -- novas colunas `valor_empenhado_liquido`, `valor_liquidado`, `valor_pago` (nulas fora da derivada) e valor `empenhos_do_portal` em `fonte_objeto`.
- `elt/transform/models/marts/fct_despesas.sql` -- fonte: `licitacao_numero`, `licitacao_modalidade`, `descricao`, `data_empenho`, `empenhado_liquido`, `liquidado`, `pago`; não alterar.
- `elt/transform/models/marts/metrics/fct_licitacoes_metricas.sql` (`licitacoes_proprias`, filtros `%adesa%`) e `fct_licitacoes_modalidades_metricas.sql` (hoje só `fct_contratos`) -- conferir efeito; snake_case da modalidade derivada continua casando com `%adesa%`.
- `packages/db/src/queries/licitacoes-metrics.ts` (~l.700-960, filtro `fonte_objeto = 'pncp'`) e `licitacoes-contratos-search.ts` (~l.125-175, tsvector sobre `objeto`/`discriminacao`) -- expor `fonteObjeto` e os valores; a busca precisa achar a descrição concatenada.
- `packages/db/tests/fixtures/seed.ts` (~l.1004-1056) e `elt/tests/test_db.py` -- fixtures e paridade das colunas novas.
- `apps/web/app/[portalSlug]/licitacoes/` e componentes em `packages/ui` que usam `fonteObjeto` -- texto "derivado da soma dos empenhos" e rótulo "empenhado"; link PNCP pelo número do processo.

## Tasks & Acceptance

**Execution:**
- [ ] `elt/transform/models/intermediate/int_licitacoes.sql` -- CTE de derivadas (grão `portal_slug`, ano, `empresa_id`, número; anti-join por `portal_slug`+ano+número normalizado, sem `empresa_id`); aplicar a chave normalizada também em `pncp_exclusivas` -- fecha a lacuna e a duplicação
- [ ] `elt/transform/models/intermediate/_int_licitacoes.yml`, `marts/fct_licitacoes.sql`, `marts/_fct_licitacoes.yml` -- colunas novas e testes (`accepted_values` de `fonte_objeto`, unicidade de `licitacao_id`)
- [ ] `elt/transform/models/marts/metrics/fct_licitacoes_metricas.sql` -- decisão da Open Question 1; modalidade em snake_case
- [ ] `packages/db/src/queries/licitacoes-metrics.ts`, `licitacoes-contratos-search.ts` -- DTOs com nomes explícitos, busca pela descrição
- [ ] `packages/db/tests/fixtures/seed.ts`, `elt/tests/test_db.py` e testes de query -- cenários da matriz (inclui tenant duplicado e numeração diferente)
- [ ] `apps/web/app/[portalSlug]/licitacoes/*` e `packages/ui` -- texto de estimativa pelo editor-cidadao, rótulo "empenhado", mapeamento do código de modalidade para rótulo
- [ ] `_bmad-output/implementation-artifacts/deferred-work.md` -- baixar pendências (b) e (c)

**Acceptance Criteria:**
- Given Porciúncula e Natividade no banco local, when `int_licitacoes` roda, then não há processo com empenho `NNNNNN/YY` sem linha em `fct_licitacoes`, e o total das derivadas fecha com a soma de `empenhado_liquido` por processo.
- Given `000121/26` nas duas cidades, when consultado, then cada portal mostra só os próprios valores (Porciúncula R$ 143.721,96 empenhado líquido, 96.200,00 liquidado, 0 pago).
- Given uma licitação derivada, when exibida, then a tela diz que o valor vem da soma dos empenhos, nunca "homologado", e a busca global a encontra por palavra da descrição de um empenho.
- Given qualquer portal de outro estado ou ano 2017/2027, when o modelo roda, then nada depende de literal de cidade, UF ou ano.

## Implementation Notes

## Design Notes

Decisões minhas (sem impacto visível além do descrito): `situacao_codigo` da derivada = `nao_informada` (não entra em "em andamento"); descrição limitada a 2.000 caracteres; derivadas só para `ano >= 2021` (mart já filtra); o anti-join ignora `empresa_id` porque o mesmo processo pode ser registrado por outra entidade; a derivada mantém uma linha por `empresa_id` para não quebrar `licitacao_id`.

## Verification

**Commands:**
- `make test` e `make check` -- expected: verdes
- `pnpm test` e `pnpm typecheck` -- expected: verdes
- `dbt build --select int_licitacoes+ fct_licitacoes+` só contra o Docker local (5544) -- expected: testes passam; conferir contagem de lacuna = 0 em Porciúncula e Natividade
