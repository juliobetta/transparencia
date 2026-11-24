---
title: 'Fallbacks e literais de tenant no código (Regra 23)'
type: 'refactor'
created: '2026-11-23'
status: 'draft'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/CLAUDE.md'
  - '{project-root}/.claude/rules/typescript.md'
  - '{project-root}/.claude/rules/web.md'
  - '{project-root}/_bmad-output/implementation-artifacts/spec-28-7-mais-cidades-do-rj-so-com-dados-federais-e-estaduais.md'
  - '{project-root}/_bmad-output/implementation-artifacts/spec-28-11-migracao-dos-slugs-de-porciuncula-e-natividade-para-nome-uf.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Com 13 cidades no ar, o código de produção ainda tem fallbacks silenciosos para Porciúncula (`?? "porciuncula_prefeitura"`, `FALLBACK_PORCIUNCULA`, CNPJ e IBGE padrão, `else 'PORCIUNCULA'` em SQL). Quando um dado falta, a tela, o e-mail, a publicação social ou o mart mostram a cidade errada em vez de falhar ou ficar neutro.

**Approach:** Varrer apps/web, packages, bin, elt, Makefile e workflows; remover cada fallback silencioso (falha explícita ou estado neutro, nunca outra cidade); mover o que é dado (apelidos de slug, CNPJ→cidade, órgãos) para cadastro/seeds. Textos de SEO e llms passam a ser gerados do cadastro. Fica **antes** da 28.11.

## Boundaries & Constraints

**Always:** Regra 23 (sem slug, UF, cidade, ano ou média regional fixos em produção); checklist "se fosse MG/SP e a série começasse em 2017 ou acabasse em 2027, continua certo?"; Regra 9 e 10 em colunas novas; Regra 15 (só banco local); identificadores novos em inglês, domínio e UI em português; commit só pelo orquestrador.

**Never:** tocar em testes, fixtures sintéticas, seeds e `elt/portals/*.yml` como "literal" (são dados); renomear slugs ou migrar dados (28.11); trocar um fallback de Porciúncula por um fallback de outra cidade; esconder o erro com string vazia onde a tela precisa de dado.

## I/O & Edge-Case Matrix

| Cenário | Entrada / Estado | Saída esperada | Erro |
|---|---|---|---|
| Rota sem slug válido | `portalSlug` ausente ou inexistente | `notFound()`/estado neutro "Municípios Integrados" | sem cair em outra cidade |
| Newsletter/push sem município | modal sem `portalSlug` | não renderiza o formulário | log de erro, nada enviado |
| Script de CLI sem `--portal` | `bin/*.ts`, `make social/...` | falha com uso correto | exit 1, nenhuma publicação |
| CNPJ de órgão desconhecido | `stg_pncp__*` | linha com `portal_slug` nulo, excluída do mart e contada em teste | teste dbt `not_null` falha o build |
| Município sem nome de e-mail | `municipioNome` vazio | assunto/rodapé genéricos ("seu município") | sem nome de cidade fixo |
| Cidade de outra UF | cadastro com uf=MG | sem "RJ", "Média RJ" nem hashtag fixa | N/A |

</frozen-after-approval>

## Open Questions

1. **Ordem 28.13 antes da 28.11?** Evidência: os apelidos (`PORTAL_ALIASES`, duplicados em `packages/db/src/queries/metadata.ts:49` e `packages/ui/src/utils/nav.ts:32`), `FALLBACK_PORCIUNCULA`, `next.config.js:35-39`, o mapeamento CNPJ→slug (`stg_pncp__compras.sql:75`) e os `ref('seed_<slug>_orgaos')` (`dim_orgao.sql`, `fct_saldo_caixa_siconfi.sql`) seriam reescritos duas vezes. Opções: (a) 28.13 antes, em branch própria (recomendado: a 28.11 vira só dados + redirect); (b) mesma branch (um PR gigante, reversão ruim).
2. **Onde ficam os apelidos de slug?** (a) campo `slugs_legados` no `elt/portals/*.yml` → seed → consulta em `@transparencia/db` (recomendado, fonte única; a 28.11 só preenche); (b) arquivo JSON à parte (duas fontes).
3. **CNPJ do órgão por cidade (PNCP).** (a) coluna `cnpj_prefeitura` no cadastro/seed de portais, e o staging junta por CNPJ (recomendado); (b) manter CASE (viola Regra 23). Precisa dos CNPJs das 13 cidades (só os dois atuais estão no código).
4. **Fallback de `metadata.ts` (`FALLBACK_PORCIUNCULA`, usado quando o banco falha/vem vazio).** (a) remover e lançar erro tipado (recomendado: erro visível, sem cidade errada); (b) fallback neutro sem nome/brasão (pior para SEO inicial).
5. **llms.txt/llms-full.txt.** (a) gerar em build a partir de `getAllPortais()` (recomendado; hoje o `llms-full.txt:16` traz IBGE `3303203` para Natividade, e o cadastro diz `3303104`: dado errado exposto a robôs); (b) só corrigir o texto à mão (volta a envelhecer).
6. **Aviso de extração e metadados (`layout.tsx:98` palavra-chave "porciúncula").** (a) tirar a palavra-chave da raiz e gerar por portal (recomendado); (b) manter "município" genérico.

## Classificação das ocorrências (varredura de 2026-11-23, só código de produção)

Classes: **A** fallback silencioso que mostra dado de outra cidade; **B** padrão de CLI/operação que age na cidade errada; **C** texto/SEO; **D** caminho/módulo nomeado pelo slug (28.11); **E** teste/fixture/dado (fora). Não há outros slugs `-rj` fixos em código de produção.

| Classe | Onde | Correção proposta |
|---|---|---|
| A | `apps/web/app/components/sidebar-wrapper.tsx:98` | sem slug → estado neutro, sem `||` |
| A | `apps/web/components/newsletter-modal.tsx:30-32` (slug, "Porciúncula", `stateUF = "RJ"`) | props obrigatórias; sem valor, não renderiza |
| A | `apps/web/components/extraction-notification-banner.tsx:63-64,93` (nome e slug padrão; compara com o literal) | props obrigatórias; condição por presença |
| A | `apps/web/app/[portalSlug]/previdencia/loader.ts:41-42` | apelido via cadastro (Q2) |
| A | `packages/db/src/queries/metadata.ts:49-56,61-70,213,226,244,248` e `packages/ui/src/utils/nav.ts:32-39` (apelidos duplicados, slug padrão, `FALLBACK_PORCIUNCULA` com brasão e CAPREM) | uma `resolvePortalSlug` só, sem padrão; cadastro dá apelidos; erro tipado (Q4) |
| A | `apps/web/components/emails/newsletter-confirmation.tsx:28`, `emails/radar-digest.tsx:113`, `lib/resend.ts:57` (`municipioNome = "Porciúncula"`) | nome obrigatório vindo do cadastro; texto genérico se ausente |
| A | `apps/web/lib/x-bot.ts:176,219` (hashtag `"Porciuncula"`) | sem nome, sem hashtag de cidade |
| A | `elt/extract/pncp.py:17,105,245,302,336,371,494` (`DEFAULT_CNPJ_PORCIUNCULA` como CNPJ de qualquer item sem CNPJ) | CNPJ obrigatório; item sem CNPJ é rejeitado e contado |
| A | `elt/extract/siconfi_msc.py:20,316` (IBGE e `--portal` padrão) | `--portal` obrigatório; IBGE vem do cadastro |
| A | `elt/extract/fiorilli/porciuncula_prefeitura/extractor.py:19-33` (IBGE e slug padrão) | extrator genérico guiado por yml (renome na 28.11) |
| A | `elt/transform/models/staging/pncp/stg_pncp__compras.sql:75-79`, `stg_pncp__itens.sql:65-69` (`else 'porciuncula_prefeitura'`, empresa 6/7 por CNPJ) | join com cadastro de CNPJ (Q3); sem `else` de cidade |
| A | `elt/transform/models/marts/metrics/fct_despesas_fornecedores_metricas.sql:12` (`else 'PORCIUN…'`) | nome vem de `dim_portais.cidade_clean` |
| A | `elt/transform/models/marts/dim_orgao.sql:10,20`, `marts/financeiro/fct_saldo_caixa_siconfi.sql:9-20` (união de seeds por cidade) | seed único com `portal_slug` e join com predicado de tenant (união de fontes só em `int_*`) |
| A | `elt/extract/fiorilli/receitas_downloader.py:562`, `elt/load/fiorilli/receitas_loader.py:123` (`== "porciuncula_prefeitura"` e caminho legado) | caminho por portal, sem exceção de cidade |
| B | `elt/core/config.py:79`, `elt/core/constants.py:6`, `elt/orchestrator.py:309`, `elt/Dockerfile:50`, `elt/conftest.py:19` | sem padrão em produção (`PORTAL_SLUG` obrigatório); `conftest` fica por ser teste |
| B | `apps/web/bin/dispatch-digest.ts:5`, `dispatch-push.ts:6`, `publish-social.ts:34`; `Makefile:253-268`; `.github/workflows/revalidate-cache.yml:9` | `--portal` obrigatório; `all` explícito onde fizer sentido |
| B | `Makefile:54-171` (texto de uso com slug) | texto com `<slug>` |
| C | `apps/web/app/layout.tsx:98`, `public/llms.txt:15-24,149-150`, `public/llms-full.txt:15-16,279,589-591` | Q5, Q6 |
| C/D | `apps/web/next.config.js:35-39` (redirecionamentos fixos) | gerados do cadastro (Q2); renome na 28.11 |
| D | `elt/extract/fiorilli/<slug>/`, `elt/load/fiorilli/<slug>/`, `elt/migrations/manual/*`, seeds `seed_<slug>_*.csv` | 28.11 |
| E | specs, `elt/tests`, `elt/spikes`, `packages/db/tests`, `*_metricas.yml` (unit tests), `test-helpers.ts` | fora; mudam mecanicamente na 28.11 |

## Code Map

- `packages/db/src/queries/metadata.ts` -- `resolvePortalSlug`, `PORTAL_ALIASES`, `getPortalConfig`, `getAllPortais`; centraliza e perde o fallback.
- `packages/ui/src/utils/nav.ts` -- cópia de `resolvePortalSlug`; passa a importar da camada de dados ou receber a lista por prop.
- `elt/portals/*.yml` + `analytics.seed_portais` (colunas hoje: slug, nome, uf, ibge, previdência, plano de saúde, brasão) -- ganham `cnpj_prefeitura` e `slugs_legados` (Regra 5/22: manter `conftest.py` e `_sources.yml` em sincronia).
- `apps/web/app/sitemap.ts` -- já usa `getPortalSlugs()`: modelo a copiar.
- `apps/web/app/[portalSlug]/educacao/view-model.ts:533,264` -- exemplo certo (`portalConfig.uf`, "Média da rede pública (UF)").
- Não mudar: `elt/portals/*.yml` existentes além dos campos novos, seeds de cadastro, testes existentes (só ajustar o que quebrar pela obrigatoriedade).

## Tasks & Acceptance

**Execution:**
- [ ] `packages/db/src/queries/metadata.ts` e `packages/ui/src/utils/nav.ts` -- uma resolução de slug, sem padrão nem `FALLBACK_*` -- fonte única
- [ ] `elt/portals/*.yml`, `seed_portais`, `elt/conftest.py` -- campos `cnpj_prefeitura`, `slugs_legados` (vazio por ora) -- dado no cadastro
- [ ] componentes e e-mails da tabela (classe A web) -- props obrigatórias e estado neutro -- Regra 23
- [ ] `apps/web/bin/*.ts`, `Makefile`, workflow -- `--portal` obrigatório -- evitar publicar na cidade errada
- [ ] `elt/extract/pncp.py`, `siconfi_msc.py`, fiorilli, `stg_pncp__*`, `dim_orgao`, `fct_saldo_caixa_siconfi`, `fct_despesas_fornecedores_metricas` -- remover cidade fixa -- paridade de contagens e totais antes/depois no banco local
- [ ] llms e `layout.tsx` -- gerados do cadastro -- corrige o IBGE de Natividade
- [ ] teste de guarda (script de varredura no CI, `make check`) -- falha se literal de slug/UF/cidade aparecer em código de produção fora de lista de exceções de dados -- impede regressão
- [ ] testes novos por classe A (cidade de outra UF, slug ausente, CNPJ desconhecido)

**Acceptance Criteria:**
- Dado um portal de MG com série de 2017 a 2027, quando qualquer tela, e-mail, rodada ou mart roda, então nada exibe "RJ", "Porciúncula" ou o brasão de outra cidade.
- Dado `--portal` ausente, quando um `bin/*.ts` ou alvo do Makefile roda, então termina com erro e sem efeito externo.
- Dado o banco local antes e depois, então contagens e totais por tenant dos marts alterados são iguais.
- `make test`, `make check`, `make test/ts` e `pnpm typecheck` passam.

## Depende de revisão de especialistas

- **jurista-fiscal:** nenhum texto legal novo; revisar só se mexer em rodapé/aviso de LGPD dos e-mails.
- **contador-publico:** conferir paridade dos marts tocados (`fct_saldo_caixa_siconfi`, `fct_despesas_fornecedores_metricas`, PNCP).
- **editor-cidadao:** texto neutro de estado vazio e e-mails sem cidade.
- **Sally:** estado "Municípios Integrados" e modal/banner sem cidade padrão.
- **Mary:** decisões Q1 a Q6 e ordem das stories.

## Riscos

- CNPJs das 11 cidades novas são desconhecidos; sem eles o PNCP dessas cidades continua sem staging (hoje já é o caso).
- Obrigar props pode quebrar páginas que dependiam do padrão em silêncio: cobrir com testes de página.
- Sem validação humana de jurista/contador (orientação do projeto): risco aceito, registrado.

## Implementation Notes

**Entregue (branch feature/epic28-story-28-13, commits por tema):**
1. `slugs_legados` (yml, `seed_portais`, `dim_portais`, `register`): fonte única dos apelidos; `PORTAL_ALIASES` saiu de `packages/db` e `packages/ui`. A UI usa `findPortalBySegment(portais, segmento)` sobre os `slugsLegados` que vêm do cadastro. Os redirects do `next.config.js` saem da coluna do seed (`lib/legacy-slug-redirects.js`). Porciúncula e Natividade só ganharam os apelidos que já existiam; slug novo é da 28.11.
2. Sem município padrão: `FALLBACK_PORCIUNCULA`, padrões de `sidebar-wrapper`, `newsletter-modal` (não renderiza sem município), banner de extração, loader da previdência, e-mails (texto genérico "seu município", `lib/constants/municipio-generico.ts`), hashtag do `x-bot`, layout raiz sem portal ativo e sem palavra-chave de cidade. `getPortalConfig` devolve `null` para slug desconhecido e deixa a falha do banco propagar; `getAllPortais` idem.
3. `--portal` obrigatório em `bin/*.ts`, alvos `make` (digest, bot, push) e workflow `revalidate-cache`; `pncp.py` exige `--cnpj` e rejeita linha sem CNPJ (contada em `rejeitados_sem_cnpj`); `siconfi_msc.py` exige `--portal`.
4. PNCP: `cnpj_prefeitura` opcional no cadastro; macro `pncp_orgaos_por_cnpj` resolve CNPJ -> (portal, empresa) pelos seeds de órgãos e depois pelo cadastro; CNPJ sem cadastro dá `portal_slug` nulo e a linha fica fora dos marts (teste `not_null` com `severity: warn` nos dois staging). `int_orgaos_consolidadas` e `int_siconfi_orgaos_consolidadas` são o único lugar que lista seeds por cidade (`dim_orgao` e `fct_saldo_caixa_siconfi` consomem). `fct_despesas_fornecedores_metricas` usa `dim_portais.cidade_clean` (ou `NAO_INFORMADO`).
5. `llms.txt` e `llms-full.txt` gerados de templates (`apps/web/llms/`) + cadastro: `pnpm --filter web llms:generate` (fonte `dim_portais` via `getAllPortais()`; `--source=seed` lê o `seed_portais.csv`). O teste `llms-files.spec.ts` falha se o publicado divergir do seed. O IBGE de Natividade agora é 3303104.
6. Palavra-chave "porciúncula" saiu do layout raiz.
7. `elt/scripts/propose_cnpj_prefeitura.py` (só leitura).

**Método da tarefa 7:** a API de entes do Tesouro Nacional (`apidatalake.tesouro.gov.br/ords/siconfi/tt/entes`) publica o CNPJ de cada ente municipal junto do código IBGE. O script cruza por `cod_ibge`, classifica (`confere`, `divergente`, `novo`, `sem_proposta`) e não grava no cadastro. Controle: os CNPJs de Porciúncula (28920999000106) e Natividade (28920304000196), buscados à mão nos portais, batem com a fonte. Nas 11 cidades novas o script propôs CNPJ para todas; nenhuma foi gravada.

**Lacunas (não verificado):**
- Fundos e institutos das cidades novas: a fonte do Tesouro só traz o ente. O levantamento exige o cadastro CNPJ da Receita (dados abertos, natureza jurídica de órgão público municipal + razão social "FUNDO MUNICIPAL..."/"INSTITUTO DE PREVIDÊNCIA..."). Não foi consultado e não há script para isso ainda.
- O CNPJ proposto é do ente "Prefeitura" segundo o Tesouro; não conferi se coincide com o CNPJ que a Prefeitura usa no PNCP.
- `make test` tem 8 falhas anteriores a esta story (`test_fct_cobertura_secao`, `test_fct_coletas_por_fonte`): os testes escolhem "os 2 primeiros portais" de `dim_portais`, e hoje caem em cidades sem provedor.
- Não rodei os testes de `packages/db` (banco 5545), nem dbt no 5544, nem build do Next/Vercel. A leitura do seed por `next.config.js` assume que o repositório inteiro está disponível no build da Vercel (`../../elt/transform/seeds`).

**Correções da review (segunda rodada):**
- ELT sem município padrão: `PortalConfig.load(slug)` exige slug; `PortalConfig.from_env()` exige `PORTAL_SLUG` e só serve ao fluxo legado de um município (`core/db.py`, `core/pipeline.py`). `elt/core/__init__.py` carrega os símbolos pesados sob demanda (importar `elt.core.config` não exige portal nem banco); `core/constants.py` foi removido (ninguém o usava). Orquestrador com `--portal` obrigatório; Dockerfile sem `CMD` padrão e `make docker/elt/run` exige `PORTAL`. Ramos `== "porciuncula_prefeitura"` dos CSVs de receitas removidos (o caminho legado `data/csv/receitas` deixou de ser lido). `sync_inep_ideb_seed` não tem mais UF fixa: usa `--uf` ou a única UF do cadastro (várias UFs exigem `--uf`). Os workflows do CI já passavam `--portal`/`--uf` em todas as chamadas.
- **Fica para a 28.11** (só o renome do diretório resolve): `elt/extract/fiorilli/porciuncula_prefeitura/extractor.py` (`PorciunculaExtractor` com slug e IBGE padrão no construtor) e os diretórios `elt/extract|load/fiorilli/<slug>/`.
- Teste de guarda: `elt/tests/test_tenant_literal_guard.py` varre os arquivos versionados de produção por nome de cidade e slug (lidos do `seed_portais.csv`) e por UF entre aspas, com lista de exceções comentada.
- `cnpj_prefeitura` exige `empresa_padrao` (teste do cadastro e teste singular dbt), porque os marts de licitações são chaveados por `empresa_id` e a macro usa o `empresa_padrao` do portal para a cidade achada só pelo CNPJ da prefeitura. **Decisão pendente do Julio:** as 11 cidades novas têm `empresa_padrao` vazio; antes de gravar os CNPJs propostos é preciso definir o valor para cidade sem entidades cadastradas (ex.: `1`) e conferir que ele não colide com uma entidade real.
- `not_null` de `portal_slug` em `stg_pncp__compras` e `stg_pncp__itens` agora falha o teste (sem `warn`): CNPJ sem cadastro é erro de configuração. Runbook de paridade: `docs/runbook-fallbacks-de-tenant-pncp-e-deploy.md`.
- `PortalNotFoundError`: lançado por `requirePortalConfig`, convertido em 404 na borda do loader da home (`lib/require-portal-config.ts`). Os demais loaders ainda usam `getPortalConfig` (devolve `null`) e tratam o `null` como antes; migrar todos fica como acompanhamento. `getEntidades` não engole mais falha do banco.
- Redirects dos slugs antigos vêm de `apps/web/lib/legacy-slug-redirects.json` (gerado do seed, com teste de sincronia), sem ler fora do root no build.

**Ordem de execução em produção (obrigatória):** a coluna `slugs_legados` (e `cnpj_prefeitura`) só existe em `dim_portais` depois de `dbt seed` + `dbt run` (Regra 15, feito pelo Julio). Se o site subir antes, toda página falha, porque o fallback silencioso foi removido de propósito. Fazer: seed e dbt, depois o deploy.


## Decisões do Julio (2026-11-23, seguindo as recomendações da Mary)

1. Ordem: 28.13 antes da 28.11, em duas branches.
2. Apelidos de slug: campo `slugs_legados` no yml e no seed do cadastro, fonte única (alimenta PORTAL_ALIASES, o redirect e qualquer tradução de slug antigo); sem listas duplicadas em `packages/db` e `packages/ui`.
3. CNPJ por cidade no cadastro para o PNCP: campo opcional `cnpj_prefeitura`; sem ele a cidade fica sem compras do PNCP (nunca dado trocado). O CNPJ da Prefeitura e os das entidades (fundos e institutos) das cidades novas vêm de uma tarefa separada, só leitura e com conferência, a partir de fonte oficial (Receita/dados abertos de CNPJ); Porciúncula e Natividade tiveram os CNPJs buscados à mão nos portais, e esta tarefa é o passo para automatizar isso nas 92 cidades. Itens do PNCP em `stg_pncp__compras` e `stg_pncp__itens` deixam de ter CNPJ escrito no SQL.
4. Remover `FALLBACK_PORCIUNCULA` e lançar erro tipado quando o slug não resolve.
5. `llms.txt` e `llms-full.txt` gerados de `getAllPortais()` (Regra 12); corrige o IBGE errado de Natividade (3303203 contra 3303104 do cadastro).
6. Remover a palavra-chave "porciúncula" do layout raiz.
7. Literais de risco: obrigar `--portal` (sem default) em publicar social, digest e push (CLI e Makefile); sem CNPJ padrão em `pncp.py` e sem IBGE padrão em `siconfi_msc.py` (erro explícito se faltar).
8. Risco aceito: sem revisão humana jurídica/contábil, usando os skills; CNPJs podem ficar para depois sem quebrar nada (cidade sem PNCP).
