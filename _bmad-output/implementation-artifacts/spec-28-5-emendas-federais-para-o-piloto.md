---
title: 'Emendas federais para o piloto'
type: 'feature'
created: '2026-11-20'
status: 'ready-for-dev'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-28-context.md'
  - '{project-root}/_bmad-output/implementation-artifacts/spec-28-4-contratos-e-licitacoes-do-tce-rj.md'
  - '{project-root}/_bmad-output/planning-artifacts/spike-emendas-fonte-federal.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** o piloto (`itaperuna-rj`, sem portal municipal) não mostra quanto dinheiro de emendas parlamentares federais chegou à cidade. A fonte `emendas_federais` está `nao_configurada` desde a 28.2; o loader e os modelos antigos foram removidos (Story 25.5 `not-planned`).

**Approach:** extrator e carregador novos levam o zip aberto de emendas da CGU para `raw_emendas_federais` (chave `portal_slug`), com a parcela do município lida de `PorFavorecido` e do arquivo principal só quando a localidade é o município (nunca o total de emenda `Múltiplo`). Staging e mart dbt expõem origem `federal`, empenhado, liquidado e pago nos nomes da Regra 9; a query em `@transparencia/db` entrega o DTO com a regra "só o valor pago diz que chegou", o aviso "sem conferência com o município" e a nota de conciliação. A fonte passa a `ativa`.

## Boundaries & Constraints

**Always:** só banco local (`localhost:5544`, Regra 15), `make db/backup` antes da primeira carga; `portal_slug` na chave, nos `JOIN` e no `GROUP BY` (Regra 23); nenhum literal de município, UF ou ano; `empenhado_emenda`, `liquidado_emenda`, `pago_emenda`, `recebido_favorecido`; tipo de emenda e origem em snake_case sem acento (`federal`, `individual_finalidade_definida`, `transferencia_especial`, `comissao`, `relator`, `bancada`); raw em TEXT; identificadores e logs novos em inglês; só de 2021 em diante; ente vinculado por UF e nome normalizado do cadastro (como `fct_emendas_estaduais`), ambíguo ou sem correspondência não carrega e vai ao log; cobertura via seed e `fct_cobertura_secao`; método do spike 25.1a, sem copiar código do `target/` nem do histórico git.

**Never:** não usar `Valor Empenhado/Pago` do arquivo principal de emenda `Múltiplo` como valor do município; não ratear por proporção; não somar estágios (empenhado, liquidado, pago) nem emenda federal com estadual; não tratar vazio como zero; não dizer "descumpre", "omissão", "irregular"; não exibir favorecido pessoa física; não mexer em `fct_emendas` municipal, `fct_emendas_estaduais` nem nos portais com provedor; não criar schema por município; não carregar Transferegov por API.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Carga normal | zip da CGU, portais do cadastro | raw substituído por `portal_slug` em transação; log traz data do arquivo, tamanho e colunas | N/A |
| Emenda `Múltiplo` | principal com município `Múltiplo` | parcela só de `PorFavorecido` (`recebido_favorecido`); empenhado e liquidado do município ficam nulos ("não informado por município") | N/A |
| Emenda com localidade no município | principal com código IBGE do município | entra com empenhado, liquidado e pago do arquivo principal | N/A |
| Mesma emenda nas duas partes | código de emenda em principal e `PorFavorecido` | uma linha por (`portal_slug`, código da emenda); nada somado duas vezes | teste de unicidade |
| Plano IMPEDIDO duplicado | plano de trabalho com mesmo valor de outro `CIENTE` | não soma valor de plano; pagamento vem de `PorFavorecido` | N/A |
| Favorecido pessoa física | `Tipo Favorecido` != pessoa jurídica | fora do mart (decisão 3) | contagem no log |
| Sem portal municipal | `base_host` vazio | DTO traz `conferencia_municipal = nao_disponivel` (derivado do cadastro, sem literal) | N/A |
| Arquivo mudou de formato | coluna ausente ou codificação diferente | `formato_mudou`, nada carregado | falha só da fonte |
| Zip indisponível | HTTP != 200, sem User-Agent | retry com espera, 4xx falha direto | exit 1 só pela fonte |

</frozen-after-approval>

## Decisões (Julio, 2026-11-20)

**Aprovadas:** D1 a D6 conforme a recomendação (R) de cada uma. Antes do fim da story, validação do `contador-publico` (conciliação CGU x Transferegov e valores) e do `jurista-fiscal`/`editor-cidadao` (texto sobre o dinheiro que chegou).

Recomendações marcadas com (R). Nada é implementado até a resposta. "Dado" diz o que já sustenta a opção (zip da CGU e API do Transferegov, 2026-11-20).

**D1. Empenhado e liquidado de emenda `Múltiplo` (o principal traz o total de vários municípios).**
- (a) (R) Nulo, com "não informado por município"; o recebido vem de `PorFavorecido`. Implica que a tela não mostra "reservado" para essas emendas.
- (b) Ratear por proporção. Inventa número; o contador (spike 25.1a, item 8) já vetou.
- (c) Mostrar o total da emenda. Contradiz o AC ("nunca pelo total do arquivo principal") e infla o valor.
- Dado: sustenta (a). `202543110016` é R$ 8,6 mi no principal contra R$ 396.000 de Itaperuna; `202541580008` é R$ 555,9 mil contra R$ 352.425,15; `202543120004` é R$ 4,9 mi contra R$ 396.000.

**D2. O que significa "chegou".**
- (a) Só o recebido pela Prefeitura ou pelos fundos municipais (valor pago).
- (b) Tudo o que foi pago na cidade, inclusive a hospitais e empresas.
- (c) (R) (a) em destaque e (b) numa linha à parte, "aplicado na cidade por outros". Implica um campo a mais no DTO e uma frase a mais na tela.
- Dado: das 11 emendas do principal com localidade em Itaperuna (2021+), 5 não aparecem em `PorFavorecido` com o município (`202139300005`, `202139420012`, `202140540003`, `202240130003`, `202692190003`): o pagamento foi a outro favorecido. Só (a) as esconderia.

**D3. Favorecido pessoa física.**
- (a) (R) Fora do mart, com contagem no log.
- (b) Entra só como pessoa jurídica (equivale a (a) hoje).
- (c) Entra tudo; exige parecer de LGPD, que está NÃO VERIFICADO no spike 25.1a.
- Dado: as 162 linhas de Itaperuna em 2021+ são todas pessoa jurídica; não há caso real de pessoa física para testar, então a regra é preventiva e vira teste com fixture.

**D4. Fornecedores (pessoa jurídica) em `PorFavorecido`.**
- (a) (R) O mart guarda todos; a tela mostra entes públicos municipais e deixa os fornecedores atrás de "Ver detalhes" (Regra 27).
- (b) Mostrar todos de início.
- Dado: das 162 linhas, 43 são do fundo de saúde, 35 da Prefeitura e 13 do fundo de assistência; o resto são empresas (Sol Radiante 20, Surgicor 10, Instituto Taiwan 9 etc.). A tela da 28.6 decide o destaque; esta story só entrega o campo `tipoFavorecido`/natureza jurídica.

**D5. Fonte dos planos de transferência especial (objeto, situação).**
- (a) (R) O CSV `EmendasParlamentares_PlanodeTrabalhoTransferenciasEspeciais.csv` do mesmo zip, sem API nem cadência extra.
- (b) Carregar a API do Transferegov. Segunda fonte, segunda cadência, sem ganho comprovado.
- Dado: o CSV tem os 6 planos de Itaperuna com `Plano de Ação`, situação e objeto; a API devolve os mesmos 6 (`09032024-074976`, `09032025-2-086476`, `09032025-2-087194`, `09032025-084557`, `09032025-081014`, `09032025-079343`). A API aberta funciona (HTTP 200); fica só como conferência documentada.

**D6. Escopo do raw.**
- (a) (R) Filtrar na carga pelos portais do cadastro, com `portal_slug` na chave (Epic 26 e 28.4). Município novo exige nova carga, o que acontece de qualquer forma porque o zip é rebaixado toda semana.
- (b) Guardar o arquivo nacional, com código IBGE. Cerca de 255 MB só no zip principal e `PorFavorecido` (185 MB) sem filtro, para um piloto de uma cidade.
- Dado: `PorFavorecido` não tem código IBGE; o vínculo é por UF e nome normalizado (como `fct_emendas_estaduais`), então o filtro precisa existir na carga de qualquer jeito. O principal tem `Código Município IBGE`.

**Conciliação CGU x Transferegov (não é decisão, é achado a validar).** Os 6 planos são 4 emendas; os planos "não batem" porque foram comparados ao total `Múltiplo` do principal. Pela parcela de `PorFavorecido` fecha: `202444350008` R$ 1.000.000 (2024-07), `202543110016` R$ 396.000 (2025-12), `202541580008` R$ 352.425,15 (2025-12), `202543120004` R$ 396.000 (2025-09). Os planos `IMPEDIDO` repetem o valor de um `CIENTE`. Falta o parecer do `contador-publico`.

**Já decidido (spike 25.1a, 2026-11-05), sem pergunta:** cadência semanal (grupo da 23.8); ano pela data do pagamento em `PorFavorecido` (o filtro do principal é o ano da emenda, que não é o ano do pagamento).

## Decisões da revisão (Julio, 2026-11-20)

1. **"Chegou":** `chegouComBaseNoPago` passa a usar só `recebido_favorecido > 0`; o `pagoEmenda` do arquivo principal é exibido como "pago segundo a União". Pago do principal e recebido de `PorFavorecido` nunca são somados.
2. **Filtro de ano:** o que decide é o ano do pagamento; remover o filtro por ano da emenda no principal e no plano (conferir contra o zip se alguma das 20 emendas de 2017 a 2020 tem localidade no município).
3. **Empresário individual:** o código do favorecido é CNPJ (conferido no arquivo da CGU); o CPF de pessoa física vem mascarado (`***.999.999-**`) e pessoa física segue fora do raw. Nome e CNPJ do favorecido pessoa jurídica, inclusive empresário individual, podem ser exibidos como a fonte publica (parecer do `jurista-fiscal`: LGPD art. 7º, §3º, LRF art. 48-A, I, LAI art. 8º, §1º, II e III; sem cruzar com outras bases; pendências não verificadas registradas no parecer).
4. **Correções do review:** incluir `federal` no tipo `esferaFonte` e tratar o ramo de forma explícita; baixar o zip uma vez por execução e filtrar em streaming; `quantidade_planos` sem planos `IMPEDIDO`; alinhar o texto da nota à regra do "chegou"; o mart por favorecido (D4) fica para a 28.6.
5. **Textos (`editor-cidadao`):** "Pago a empresas e entidades da cidade" no lugar de "aplicado na cidade por outros"; "não informado por município" com a frase "a União não separa quanto cabe a cada cidade"; aviso de conferência sem tom de acusação ("o portal não conseguiu comparar", com data do arquivo e fonte); manter os 5 termos extras do glossário.
6. **Re-review:** a regra "raw só de 2021 em diante" vale só para o `PorFavorecido` (ano do pagamento); o principal e o plano entram sem corte de ano e o mart mantém emenda antiga apenas com pagamento em `PorFavorecido`. O campo `chegouComBaseNoPago` foi renomeado para `chegouComBaseNoRecebido`, e o zip da CGU é validado antes de entrar no cache diário.

## Code Map

- `elt/extract/pncp.py`, `elt/extract/tcerj.py`, `elt/load/tcerj.py` -- molde mais recente (28.4): classe com retry, `ensure_*_tables` em TEXT, substituição por `portal_slug` em transação; copiar o padrão. Criar `elt/extract/emendas_federais.py` (download do zip em pasta própria, `latin1`, `;`, decimal com vírgula, CRLF) e `elt/load/emendas_federais.py`; ligar em `elt/extract/run.py` e `elt/load/run.py` (`_SOURCE_BY_TABLE`) como a 28.4.
- `elt/extract/emendas_estaduais.py` e `elt/load/emendas_estaduais.py` -- molde para vincular município por UF e nome normalizado e para `formato_mudou`.
- `elt/transform/seeds/seed_fontes_coleta.csv` -- nova linha `emendas_federais` (`semanal`, `monitorado`, `esfera_fonte` `federal`, tolerância 10, `resposta_vazia_e_suspeita` false); entrar no grupo semanal de `cadence.py` e `ingestion-weekly.yml`.
- `elt/transform/seeds/seed_cobertura_secoes.csv:12` -- `nao_configurada` -> `ativa` (`aplica_a` continua `todos`: fonte federal vale para qualquer portal); `elt/tests/test_fct_cobertura_secao.py:189` espera `["emendas_federais"]` não configurada e muda. `fct_cobertura_secao.sql` não muda.
- `elt/transform/models/staging/emendas_federais/` (`stg_emendas_federais__principal`, `__por_favorecido`, `__plano_transferencia_especial`) e `marts/fct_emendas_federais.sql` -- grão (`portal_slug`, `codigo_emenda`); seguir `.claude/rules/dbt-sql.md`.
- `packages/db/src/queries/emendas-federais.ts` -- DTO tipado (Regra 2), ao lado de `emendas-estaduais.ts`; `emendas-parlamentares.ts` (municipal) não muda.
- Testes: `elt/extract/__tests__/test_emendas_federais.py`, `elt/load/__tests__/`, `elt/tests/test_fct_emendas_federais.py` (fixtures com `Múltiplo`, localidade própria, plano duplicado, pessoa física), paridade TS.

## Tasks & Acceptance

**Execution:**
- [ ] `_bmad-output/planning-artifacts/spike-conciliacao-cgu-transferegov.md` -- registrar a conciliação (Design Notes) com parecer do `contador-publico` -- AC da conciliação
- [ ] `elt/extract/emendas_federais.py` + `elt/extract/run.py` -- baixar o zip, validar colunas e codificação, `formato_mudou` -- a URL não tem contrato de estabilidade
- [ ] `elt/load/emendas_federais.py` + `elt/load/run.py` -- `raw_emendas_federais_principal`, `_por_favorecido`, `_plano_transferencia_especial`, com `portal_slug`, `data_arquivo`, `carregado_em`; substituição por `portal_slug` em transação
- [ ] `elt/transform/` -- staging, `fct_emendas_federais`, seeds de fonte e cobertura, testes dbt (`not_null`, `accepted_values`, unicidade, relacionamento com `dim_portais`)
- [ ] `packages/db/src/queries/emendas-federais.ts` -- DTO com `origem`, `empenhadoEmenda`, `liquidadoEmenda`, `pagoEmenda`, `recebidoFavorecido`, `chegouComBaseNoPago`, `conferenciaMunicipal`, `dataArquivo`, `periodo` (anoMin–anoMax calculado)
- [ ] `docs/glossario-cidadao.md` e `editor-cidadao` -- termos do spike (seção 6.5); a tela é da 28.6
- [ ] testes Python e TS -- `make test`, `make check`, `make test/ts`, `pnpm typecheck`

**Acceptance Criteria:**
- Given o zip da CGU, when a carga roda no Docker local, then `raw_emendas_federais_*` guarda só o município do cadastro, de 2021 em diante, com `portal_slug` e data do arquivo, sem tabela por município.
- Given uma emenda `Múltiplo`, when o mart roda, then o valor do município é a soma de `PorFavorecido` e empenhado/liquidado ficam nulos, nunca o total do arquivo principal.
- Given o piloto, when a query roda, then cada emenda traz `origem = federal`, empenhado, liquidado e pago, e `chegouComBaseNoPago` só é verdadeiro com pago maior que zero.
- Given portal sem provedor municipal, when a query roda, then `conferenciaMunicipal = nao_disponivel`.
- Given a seção `emendas`, when `fct_cobertura_secao` roda, then `emendas_federais` conta como `ativa` e federal e estadual não são somadas.
- Given a conciliação, when o spike é lido, then explica por que os 6 planos não batem com o principal e traz o parecer do `contador-publico`.

## Spec Change Log

## Design Notes

**Estado verificado em 2026-11-20 (zip baixado do ambiente de carga, pasta temporária fora do repo):** o zip agora traz 6 CSV, inclusive `EmendasParlamentares_PlanodeTrabalhoTransferenciasEspeciais.csv` (emenda, CNPJ do beneficiário, situação do plano, objeto, valor) e `Parcerias`; o spike 25.1a listava 3. `PorFavorecido` **não tem código IBGE**: só `UF Favorecido` e `Município Favorecido`, mais CNPJ do favorecido. O principal tem `Código Município IBGE`.

**Itaperuna (código lido do cadastro) em 2021+:** principal com a localidade no município: 11 linhas (10 individuais com finalidade definida e 1 transferência especial). `PorFavorecido`: 162 linhas, todas pessoa jurídica (43 do fundo de saúde, 35 da Prefeitura, 13 do fundo de assistência e o resto fornecedores); o "61 linhas" do épico é de uma versão anterior do arquivo. Das 11 do principal, 5 não aparecem em `PorFavorecido` com o município (o pagamento foi a outro favorecido).

**Conciliação CGU x Transferegov (o que o planejamento já achou):** os 6 planos da API são 4 emendas: `202444350008`, `202543110016` (2 planos), `202541580008` (2 planos), `202543120004`. Só a primeira tem o município como localidade no principal (R$ 1.000.000, igual ao plano e ao pagamento de 2024-07). As outras três são `Múltiplo` no principal (R$ 8,6 mi, R$ 555,9 mil, R$ 4,9 mi: total de vários municípios); a parcela de Itaperuna aparece em `PorFavorecido` e **bate com o plano**: R$ 396.000, R$ 352.425,15 e R$ 396.000 (2025-12, 2025-12, 2025-09). Os planos `IMPEDIDO` repetem o valor de um `CIENTE` e não são dinheiro a mais. Conclusão provisória: o "não bate" vem de comparar o plano com o total `Múltiplo` do principal; pela parcela de `PorFavorecido` fecha. Falta o parecer do `contador-publico` e checar se o nome do município no `PorFavorecido` tem ambiguidade entre UFs (a chave inclui UF).

**Régua do "chegou" (contador 11.5):** valor recebido é do mês do pagamento em `PorFavorecido`, não o `Valor Pago` do exercício do principal (que inclui restos a pagar). Textos do spike seção 6 (sem "omissão", sempre com data e fonte) valem; a tela é da 28.6.

## Verification

**Commands:**
- `make test && make check` -- expected: verdes
- `make test/ts && pnpm typecheck` -- expected: verdes
- `make elt/extract` e `make elt/load` só contra `localhost:5544`, depois de `make db/backup` -- expected: `raw_emendas_federais_*` populado e `registro_coletas` com `emendas_federais`; nunca `make db/test/build`

**Manual checks:**
- conferir o piloto contra o zip: contagem de linhas do principal (localidade) e soma de `PorFavorecido` por ano
- conferir que `fct_cobertura_secao` do piloto mostra `emendas_federais` ativa
