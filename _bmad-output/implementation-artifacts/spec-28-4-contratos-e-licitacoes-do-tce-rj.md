---
title: 'Contratos e licitações do TCE-RJ'
type: 'feature'
created: '2026-11-19'
status: 'ready-for-dev'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-28-context.md'
  - '{project-root}/_bmad-output/implementation-artifacts/spec-28-3-fontes-federais-para-o-piloto.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** o piloto (`itaperuna-rj`, sem portal municipal) não mostra com quem a Prefeitura contrata. O PNCP traz 10 a 22 contratos por ano; o TCE-RJ publica de 118 a 339 por ano na API aberta `dados.tcerj.tc.br/api/v1`, mas a fonte `tce_estadual` está `nao_configurada` desde a 28.2.

**Approach:** um extrator e um carregador novos levam `contratos_municipio` e `licitacoes` para `raw_tcerj` (chave `portal_slug`, carga por ente e ano, só de 2021 em diante). Staging e marts dbt expõem valores e modalidades nos nomes da Regra 9 e códigos da Regra 10, e a query em `@transparencia/db` entrega o dado com o aviso de que é declarado pelo município. A fonte passa a `ativa` e o spike registra o mapa de endpoints e a completude.

## Boundaries & Constraints

**Always:** só banco local (`localhost:5544`, Regra 15), `make db/backup` antes da primeira carga; `portal_slug` na chave, nos `JOIN` e no `GROUP BY` (Regra 23); nenhum literal de município, UF ou ano; `valor_contrato`, `empenhado_contrato`, `liquidado_contrato`, `pago_contrato`; modalidade e tipo em snake_case sem acento; raw em TEXT; identificadores e logs novos em inglês; cobertura via `seed_cobertura_secoes` e `fct_cobertura_secao`; commits sem story/task.

**Never:** não somar TCE-RJ com PNCP; não mexer nos portais `porciuncula_prefeitura` e `natividade_prefeitura` nem em `int_licitacoes`; não criar schema por município; não tratar o dado declarado como fato auditado; não afirmar irregularidade; MG, SP e ES ficam fora; não carregar ano antes de 2021.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Carga normal | ente e anos >= 2021 | raw substituído por (`portal_slug`, ano) em transação | N/A |
| Linhas repetidas | API repete o mesmo registro | staging deduplica linha idêntica; contagem bruta e distinta no log | N/A |
| Ente ambíguo ou sem correspondência | nome do cadastro não bate uma vez | não carrega, não cruza | `fonte_indisponivel` com motivo no log |
| Resposta vazia | ano sem contratos | `sem_dado` em `registro_coletas` | nunca falha |
| API lenta ou 5xx | timeout | retry com espera; falha só da fonte | exit 1 só pela fonte |
| Valor fora da escala | pago muito acima do valor do contrato | linha entra marcada, sem corrigir o dado | sinalizada na query |

</frozen-after-approval>

## Decisões (Julio, 2026-11-19)

1. **Totais e linhas repetidas:** opção (c). Deduplicar a linha idêntica, mostrar o total e manter os valores fora da escala com o selo "valor a conferir"; o texto do selo passa pelo `editor-cidadao` e não pode soar como acusação.
2. **Completude em Itaperuna:** opção (b). Se as unidades gestoras dos contratos forem menos que as das licitações no mesmo ano, a seção fica `parcial` e a tela diz "estimativa de completude" (dado derivado, Regra 27).
3. **Convivência com PNCP:** opção (a). Duas listas separadas, cada uma com sua fonte, sem cruzar.
4. **Obras paralisadas:** opção (a). Só registrar no mapa de endpoints, sem carregar.
5. **Onde o texto aparece:** opção (a). A story entrega o DTO com `fonte`, `declarado_pelo_municipio` e a explicação de completude; a Story 28.6 renderiza.

6. **Pós-implementação, completude no nível da seção:** `fct_cobertura_secao` passa a marcar `contratos_licitacoes` como `parcial` quando as unidades gestoras dos contratos forem menos que as das licitações no mesmo ano (alinhado à decisão 2), além do DTO.
7. **Pós-implementação, escopo da coleta:** restringir `tce_estadual` a portais sem provedor municipal (o piloto), sem tocar `porciuncula_prefeitura` e `natividade_prefeitura`; manter a fonte no agendamento semanal (`ingestion-weekly.yml` e `cadence.py`) com esse escopo.
8. **Pós-implementação, selo:** fator `tcerj_fator_valor_a_conferir` = 10x, provisório; calibrar com os dados reais depois da carga. A explicação da completude e o código `valor_a_conferir` passam pelo `editor-cidadao`.

9. **Review, A1:** o grão do contrato ignora campos de rótulo (ano, número, unidade, contratado e valores), com teste de variantes; o total só é exibido com esse grão.
10. **Review, A2:** a fonte `tce_estadual` é "não aplicável" a portal com provedor municipal, lido de dados do portal (sem literal de tenant); a cobertura de `natividade_prefeitura` e `porciuncula_prefeitura` volta a depender só do PNCP; ajustar modelo, seed e o teste que fixava `parcial`.
11. **Review, M1:** o Julio roda a extração e a carga do PNCP de Itaperuna e refaz o dbt depois dos ajustes, para a cobertura refletir só a completude.
12. **Review, patches:** M3 (JSON sem a chave esperada vira `formato_mudou`), B1 (4xx falha direto, sem retry), B2 (sinalizar truncamento do DTO), B3 (datas nulas por último) e as lacunas de teste do relatório; o fator 10x só é calibrado depois do A1.

## Code Map

- `elt/extract/pncp.py`, `elt/load/pncp.py` -- molde: classe de extração com retry, `ensure_*_tables` em TEXT, upsert; copiar o padrão, não o conteúdo; PNCP chaveia por CNPJ, o TCE-RJ por nome do ente.
- `elt/extract/run.py:196` -- bloco `pncp_keys`; adicionar `tcerj_keys` no mesmo desenho (roda sem `--only`, ignora provedor vazio como a 28.3). `elt/load/run.py:170-182` -- `_SOURCE_BY_TABLE` recebe `tcerj_contratos` e `tcerj_licitacoes` -> `tce_estadual`; ramo de carga como o de `pncp` (linha 351).
- `elt/load/coletas.py` -- `record_collections`/`record_failures` e `empty_response_is_suspicious`; `elt/transform/seeds/seed_fontes_coleta.csv` -- nova linha `tce_estadual` (decidido: `semanal`, `monitorado`, tolerância 10, `esfera_fonte` `estadual`, `resposta_vazia_e_suspeita` false).
- `elt/transform/seeds/seed_cobertura_secoes.csv:10` -- trocar `nao_configurada` por `ativa`; `elt/tests/test_fct_cobertura_secao.py:180` espera `["tce_estadual"]` não configurada e deve ser atualizado. `fct_cobertura_secao.sql` não muda.
- `elt/transform/models/staging/pncp/` -- molde de staging e `_sources.yml`; criar `staging/tcerj/` (`stg_tcerj__contratos`, `stg_tcerj__licitacoes`); marts novos em `models/marts/` com `portal_slug` no grão; seguir `.claude/rules/dbt-sql.md` e `typescript.md`.
- `elt/transform/seeds/seed_portais.csv` -- `cidade_clean` (maiúsculas, sem acento, `ITAPERUNA`) e `cod_ibge` dão o nome do ente; `packages/db/src/queries/` -- query nova de contratos e licitações do TCE-RJ; não mexer em `int_licitacoes.sql`.
- Testes: `elt/extract/__tests__/test_pncp.py` e `elt/load/__tests__/test_coletas_loader.py` como molde; criar `test_tcerj.py` (extract e load) e testes dbt (`not_null`, `accepted_values`, unicidade da chave).

## Tasks & Acceptance

**Execution:**
- [ ] `_bmad-output/planning-artifacts/spike-tcerj-mapa-de-endpoints.md` -- registrar o mapa (abaixo, em Design Notes), a completude por ano e as lacunas -- AC do spike
- [ ] `elt/extract/tcerj.py` + `elt/extract/run.py` -- extrator `contratos_municipio` e `licitacoes` por ente e ano >= 2021, paginação por `inicio`/`limite`, retry, User-Agent de navegador -- a API é lenta e exige nome do ente
- [ ] `elt/load/tcerj.py` + `elt/load/run.py` -- `raw_tcerj` com `portal_slug`, `ano`, `carregado_em`, hash do conteúdo e substituição por (`portal_slug`, ano) em transação -- a API não tem chave natural única
- [ ] `elt/transform/` -- staging, marts, seeds de fonte e de cobertura, testes dbt -- Regras 9, 10 e 23
- [ ] `packages/db/src/queries/` -- query tipada com `fonte`, `declaradoPeloMunicipio`, selo de valor a conferir e completude derivada -- Regra 2
- [ ] testes Python e TS -- matriz de bordas e paridade (`make test`, `make check`, `make test/ts`, `pnpm typecheck`)

**Acceptance Criteria:**
- Given o piloto, when a carga roda no Docker local, then `raw_tcerj` guarda contratos e licitações de 2021 em diante com `portal_slug` e data da carga, sem tabela por município.
- Given o ente do cadastro ambíguo ou sem correspondência, when a carga roda, then nada é carregado nem cruzado e o motivo vai para o log.
- Given contratos de uma só unidade gestora, when a query roda, then a completude derivada aparece como estimativa, com o cálculo descrito.
- Given a seção de contratos e licitações, when `fct_cobertura_secao` roda, then `tce_estadual` conta como `ativa` e PNCP e TCE-RJ não são somados.

## Implementation Notes

## Spec Change Log

## Review Triage Log

## Design Notes

**Mapa do spike (verificado em 2026-11-19):** a documentação está em `/api/v1/openapi.json` (a rota `/api/v1/openapi` e `/openapi.json` não existem; `/api/v1/docs` é a interface). Municipais: `contratos_municipio`, `licitacoes`, `compras_diretas_municipio`, `compras_covid_municipio`, `licitante_vencedor_municipio`, `licitante_perdedor_municipio`, `empenho_municipio`, `dotacao_municipio`, `receitas_municipio`, `receita_despesa`, `situacao_funcional`, `convenios_municipio`, `concessoes_publicas`, `prestacao_contas_municipio`, `gastos_com_pessoal`, `despesas_saude`, `despesas_educacao`, `obras_paralisadas`. Parâmetros: `municipio` (texto), `ano`, `inicio` (deslocamento), `limite` (padrão 1000). O campo `Count` devolve o tamanho da página, não o total: paginar até vir página menor que `limite`.

**Achados:** contratos de 2021 a 2026 em Itaperuna: 821, 339, 302, 118, 216 e 154 linhas, todos da unidade `24`; licitações têm 4 a 6 unidades por ano. `NumeroContrato` se repete com contratados diferentes, então não é chave. `PossuiRecursoDaUniao` varia entre `S`, `N` e `Outros` e `PercentualRecursosUniao` é nulo em 95 de 148 linhas distintas de 2025. `Modalidade` é nula em 496 de 821 linhas de 2021. O filtro `municipio` é exato e sem diferença de caixa; acento e nome parcial ficaram sem resposta válida (a API estourou o tempo), a conferir no spike.

**Códigos (Regra 10):** `PREGÃO ELETRÔNICO` -> `pregao_eletronico`; `CONCORRÊNCIA ELETRÔNICA (LEI 14.133/2021)` -> `concorrencia_eletronica_lei_14133`; modalidade nula -> `nao_informada`.

## Verification

**Commands:**
- `make test && make check` -- expected: verdes
- `make test/ts && pnpm typecheck` -- expected: verdes
- `make elt/extract` e `make elt/load` só contra `localhost:5544`, depois de `make db/backup` -- expected: `raw_tcerj` populado e `registro_coletas` com `tce_estadual`; nunca `make db/test/build`

**Manual checks:**
- conferir contra a API a contagem distinta por ano e que `fct_cobertura_secao` do piloto mostra `tce_estadual` ativa
