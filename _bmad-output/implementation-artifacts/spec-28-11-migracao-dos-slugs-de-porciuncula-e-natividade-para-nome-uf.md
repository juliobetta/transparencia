---
title: 'Migração dos slugs de Porciúncula e Natividade para nome-uf'
type: 'refactor'
created: '2026-11-23'
status: 'draft'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/CLAUDE.md'
  - '{project-root}/.claude/rules/dbt-sql.md'
  - '{project-root}/_bmad-output/planning-artifacts/epics.md'
  - '{project-root}/_bmad-output/implementation-artifacts/spec-28-13-fallbacks-e-literais-de-tenant-no-codigo.md'
  - '{project-root}/docs/rodada-cidades-sem-provedor.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** `porciuncula_prefeitura` e `natividade_prefeitura` são os dois únicos slugs fora do padrão `nome-uf` (as outras 11 cidades já o seguem), o que obriga a conviver com dois padrões e bloqueia a 28.12. Os dois têm os dados mais antigos e ricos; trocar o slug sem cuidado perde histórico, quebra links compartilhados ou deixa inscritos órfãos.

**Approach:** Depois da 28.13, migrar por script reproduzível e verificável (backup, paridade antes/depois, transação por schema), no banco local primeiro, com redirecionamento permanente do slug antigo e plano de reversão. A migração em produção é uma etapa separada, com plano próprio e autorização do Julio.

## Boundaries & Constraints

**Always:** Regra 15 (local; produção só com autorização explícita); `make db/backup` antes de qualquer escrita; paridade de contagens e somas por tabela entre slug antigo (antes) e novo (depois); script genérico guiado por arquivo de mapeamento (`de → para`), sem literal de cidade no código (Regra 23); recarga isolada por portal; reversão testada.

**Never:** apagar dados; rodar `make db/test/build` contra o 5544 (apaga o banco local); mexer em produção; "corrigir" dados no meio da migração (ex.: linhas com IBGE trocado) — só registrar; commitar (orquestrador).

## I/O & Edge-Case Matrix

| Cenário | Entrada / Estado | Saída esperada | Erro |
|---|---|---|---|
| Migração feliz | slug antigo com linhas, novo sem | todas as linhas com o slug novo; contagens e somas iguais | N/A |
| Slug novo já tem linhas | colisão de chave | aborta antes de escrever | rollback, relatório |
| `--dry-run` | qualquer | tabela com contagens por schema, sem escrever | N/A |
| Reexecução | já migrado | no-op, relatório "já migrado" | N/A |
| Reversão | slug novo → antigo | estado idêntico ao backup (contagens e somas) | rollback da transação |
| Link antigo | `/porciuncula_prefeitura/receitas?modal=x&ano=2025` | 308 para `/porciuncula-rj/receitas?modal=x&ano=2025` | N/A |
| API e imagem antigas | `/api/natividade_prefeitura/export?...`, OG | mesmo redirect, caminho e query preservados | N/A |
| Slug desconhecido | `/xyz` | 404 normal | N/A |

</frozen-after-approval>

## Open Questions

**Decididas pelo Julio (2026-11-23; ver "Decisões do Julio" no fim):** ordem 28.13 antes (feita), 308, redirect indefinido, arquivo gerado de `slugs_legados`, arquivar e remover os schemas legados, 12.311 linhas do IBGE 3303401 só registradas, produção por UPDATE com Julio responsável, slugs `porciuncula-rj` e `natividade-rj`.

**Ainda abertas (planning de 2026-11-25), com recomendação:**

1. **Backup de produção cobre `public`?** `make db/backup` faz `pg_dump -n 'raw*'`: **não inclui `public`** (newsletter, push, feedback) nem `analytics`. Opções: (a) `pg_dump` extra só de `public.newsletter_subscribers`, `push_subscriptions`, `feedback_reports` e `analytics` na janela (recomendado: é o único lugar com pessoas reais); (b) ampliar o `db/backup` para incluir `public`. Recomendo (a) agora e (b) como melhoria pequena na parte 1.
2. **Janela de produção: qual raw/analytics migra por UPDATE e qual recarrega?** Opções: (a) UPDATE nos raw + `public.*` e `dbt seed` + `dbt run` só dos dois portais para o `analytics` (recomendado: `analytics` é reconstruível, menos risco de chave divergente); (b) UPDATE em tudo, inclusive `analytics`. Confirmar com o Julio/Mary; afeta a duração da indisponibilidade.
3. **Chaves que contêm o slug.** O dry-run deve varrer **colunas de texto** (não só `portal_slug`) com o valor antigo (ex.: `registro_coletas`, ids/hash em raw). Surrogate keys do dbt recalculam na recarga; chave de raw escrita à mão, não. Sem decisão agora: o dry-run da parte 1 decide; se achar, vira Open Question nova.
4. **Cookie e localStorage `preferred_portal` com o slug antigo.** `apps/web/app/page.tsx:29` e `municipal-landing-client.tsx:33` só redirecionam se o slug está em `getCachedAllPortais()`; com slug antigo caem na landing (degrada sem erro, mas perde a preferência). Opções: (a) aceitar, o cidadão escolhe de novo (recomendado: custo ~0, uma vez); (b) resolver o apelido por `slugs_legados` na landing (código novo para um caso único). Também `push_prompt_dismissed_at_<slug>` zera o período de silêncio (o prompt reaparece uma vez): aceitar.
5. **R2 (`sync_r2.py`, prefixo `raw_runs/<slug>`) e pastas locais `data/raw*/<slug>`.** Renomear no bucket exige copiar objetos (custo e risco). Opções: (a) renomear só no local; no R2 manter o prefixo antigo como arquivo morto e gravar novo prefixo daqui para frente (recomendado, nada apagado); (b) copiar e depois remover do R2. Precisa do Julio (remoção). Também decidir se `data/csv/receitas` (carga manual) muda de pasta: pelo que vi, não tem o slug no caminho, só conferir.
6. **Fixtures `schema.sql.gz` (Regra 21)** trazem o slug? Se sim, só `make db/test/build` com TEST_DATABASE_URL (5545) as refaz; nunca no 5544. A confirmar na execução, não bloqueia a decisão.
7. **Comparação antes/depois do PNCP nas duas cidades (herdada da 28.15).** Depende de rodar o PNCP (rede), só com autorização. Opções: (a) tirar a foto do objeto/valor agora (`SELECT`, sem rede: 43 compras em Porciúncula e 29 em Natividade em `fct_pncp_compras`), rodar o PNCP só dessas duas cidades **antes** da migração (slug ainda antigo) e comparar (recomendado: isola a mudança de extrator da troca de slug); (b) fazer depois da migração (mistura causas se algo divergir); (c) adiar para a 28.15b. Precisa do Julio.
8. **Texto de aviso "endereço mudou"** (editor-cidadao): recomendo **sem aviso** (308 é transparente); só se a Mary quiser nota no e-mail seguinte da newsletter.

## Inventário (banco local 5544, somente leitura, 2026-11-23)

Tabelas com a coluna `portal_slug`: 159 tabelas base; **144 têm linhas** de um dos dois slugs (598.452 de Porciúncula e 386.246 de Natividade).

| Schema | Tabelas | Linhas (ambos) | Observação |
|---|---|---|---|
| `analytics` | 92 | 334.374 | marts e seeds; reconstruídos pelo dbt (não migrar por UPDATE direto, exceto o que não vem do dbt: classificar) |
| `raw_fiorilli` | 20 | 509.053 | **maior risco**: histórico mais antigo e CSV de receitas (carga manual, Cloudflare) |
| `raw_siconfi` | 2 | 44.636 | RGF e MSC patrimonial (inclui as 12.311 do IBGE 3303401) |
| `raw_porciuncula_prefeitura`, `raw_natividade_prefeitura` | 5 + 5 | 68.712 | legados, ver Q5 |
| `raw_farmacia_sus` | 3 | 26.948 | |
| `raw_obrasgov`, `raw_saude_rede`, `raw_siope`, `raw_siops`, `raw_inep_censo`, `raw_coletas` | 5, 5, 1, 1, 1, 1 | 615, 127, 72, 96, 10, 49 | `registro_coletas` guarda o histórico de coletas |
| `public` | 3 | **0 local** | `newsletter_subscribers`, `push_subscriptions`, `feedback_reports`: vazias aqui, **com pessoas reais em produção** |

**Atenção às três tabelas de `public`:** a conferência local passa "limpa" sem testar nada nelas. Em produção, cada linha aponta o município pelo slug antigo; sem atualizar, resumo e notificações deixam de achar os inscritos, sem erro. O plano de produção inclui: contagem somente leitura por município antes (com autorização, Regra 15), `UPDATE` na mesma janela das demais, contagem depois igual, e teste com linhas sintéticas no banco local.

Também citam o slug (inventário por busca no código, ~250 arquivos): `elt/portals/*.yml` (2), seeds `seed_<slug>_orgaos.csv` e `seed_<slug>_siconfi_orgaos.csv` (4 arquivos nomeados pelo slug) e `seed_portais`, `seed_pncp_licitacoes_mapeamento.csv` (26 linhas), `seed_fiorilli_pessoal_empresa.csv`, `seeds.yml`; pacotes Python `elt/extract/fiorilli/<slug>/` e `elt/load/fiorilli/<slug>/`; ~35 `_*.yml` de unit tests dbt; `Makefile`; `.github/workflows/revalidate-cache.yml`; `elt/migrations/manual/*`; pastas `data/raw/<slug>`, `data/raw_runs/<slug>` e `data/csv` (receitas); `apps/web` (81 arquivos, quase todos specs), `llms*.txt`, `next.config.js`; e `docs/webpush-infraestrutura-guia.md`. Código com slug em minúsculas e em maiúsculas (`cidade_clean`) não muda.

## Code Map

- `elt/scripts/registrar_municipio.py:90-109` -- `build_slug`, deteção de `conflito_slug`: reusar para confirmar slug novo.
- `elt/core/config.py:18-22` -- `resolve_raw_schema` (schema por provedor, não por slug: raw novo não depende do renome).
- `elt/portals/porciuncula_prefeitura.yml`, `natividade_prefeitura.yml` -- renomear arquivo e `slug`, preencher `slugs_legados`.
- `elt/scripts/` (novo) `migrar_slug_portal.py` -- `--map`, `--dry-run`, `--verify`, `--reverse`; descobre tabelas por `information_schema`; transação por schema; compara contagem e somas de colunas numéricas por tabela.
- `Makefile` (`db/backup`) -- backup obrigatório antes.
- `apps/web/next.config.js:33-60` -- redirects (já preservam `:path*` e query); trocar fonte para o arquivo gerado.
- `apps/web/app/layout.tsx:42-69` -- caches de 24 h (`portal-config`, `all-portais`, `entidades`): após migrar, `revalidateTag` (workflow `revalidate-cache.yml` e `make cache/revalidate`) senão o slug antigo vive até 24 h.
- Não mudar: contratos de dado, marts além do `portal_slug`.

## Estado atual do código (verificado em 2026-11-25, branch feature/epic28-story-28-11)

- **A 28.13 já entregou:** coluna `slugs_legados` em `seed_portais` e nos yml; `apps/web/lib/legacy-slug-redirects.js` + `.json` (gerado por `pnpm --filter web redirects:generate`, teste de sincronia) e `next.config.js` já lê o JSON; `resolvePortalSlug`/`getPortalConfig` (`packages/db/src/queries/metadata.ts:169`) resolvem apelido legado no banco. **Hoje o JSON tem 4 redirects que apontam para o slug antigo** (`/porciuncula`, `/porciuncula-prefeitura` → `/porciuncula_prefeitura`; idem Natividade): após a troca eles têm que apontar direto para o novo (sem cadeia).
- **Makefile e `.github/workflows` não citam mais o slug** (o inventário de 11-23 estava defasado nisso). Sem trabalho ali, exceto o `db/backup` (Open Question 1).
- **TypeScript fora de teste:** só `packages/db/src/test-helpers.ts:1` (`PORTAL_SLUG`) e o JSON gerado. O resto são specs/fixtures.
- **Python:** `elt/conftest.py:19`; pacotes `elt/extract|load/fiorilli/{porciuncula,natividade}_prefeitura/` (extractor com slug, IBGE 3304102 e ano 2021 chumbados, `PortalConfig.load("...")`, `receitas_csv.py`, `load_receitas_csv.py`); exceções em `elt/tests/test_tenant_literal_guard.py:50-62`.
- **dbt:** os staging são por fonte (sem pasta por slug); ocorrências em ~35 `_*.yml` de unit tests, `seeds.yml`, `seed_portais.csv`, `seed_{porciuncula,natividade}_prefeitura_{orgaos,siconfi_orgaos}.csv` (nomes por slug), `seed_fiorilli_pessoal_empresa.csv`, `seed_pncp_licitacoes_mapeamento.csv` (26 linhas; ainda lido por `int_licitacoes.sql:56` e `fct_licitacoes_itens.sql:20`), `int_orgaos_consolidadas.sql` e `int_siconfi_orgaos_consolidadas.sql` (aqui o literal é permitido: união de fontes).
- **Histórico (não mudar):** `elt/migrations/manual/*`, CHANGELOG, `_bmad-output`.
- **PNCP local (5544, SELECT):** `fct_pncp_compras` com 43 linhas de Porciúncula (2024-06-20 a 2026-11-17) e 29 de Natividade (2024-06-03 a 2026-11-12). Os dois usam o extrator novo da 28.15 por decisão do Julio, mas a carga nova **não foi rodada** neles: a comparação do objeto/valor está pendente (Open Question 7).
- **Banco local:** ainda 159 tabelas base com `portal_slug`; inventário de 11-23 vale como ordem de grandeza, o `--dry-run` refaz o número exato.

## Plano em partes entregáveis

### Parte A: ferramenta e código, tudo local (entregável sozinha, sem tocar produção)

1. **Pré-condição:** branch a partir de feature/epic28 (28.13/14/15 mescladas); Open Questions 1 a 8 sem bloqueio (as de 3, 6 e 7 se resolvem na execução).
2. `make db/backup` (local 5544). Snapshot de contagem e soma por tabela e slug.
3. **`elt/scripts/migrar_slug_portal.py`** + testes em `elt/tests/`: `--map` (arquivo `de → para`, lido de `slugs_legados`/yml, sem literal), `--dry-run`, `--verify`, `--reverse`; descobre tabelas por `information_schema`, **inclui colunas de texto com o valor antigo** (Open Question 3); transação por schema; aborta se o slug novo já tem linhas; reexecução é no-op; schemas legados `raw_porciuncula_prefeitura`/`raw_natividade_prefeitura` só no passo "arquivar e remover" (dump antes; confirmação do Julio na execução).
4. **Renome mecânico:** yml (`slug` e `slugs_legados` com o slug antigo e os apelidos: `porciuncula`, `porciuncula-prefeitura`, `porciuncula_prefeitura`), `seed_portais`, seeds nomeados por slug, `seeds.yml`, `seed_pncp_licitacoes_mapeamento`, unit tests dbt, `test-helpers.ts`, `conftest.py`, `llms*.txt` (verificar se são gerados), docs (`webpush-infraestrutura-guia.md`, README, skills).
5. **Herdado da 28.13:** generalizar o extrator Fiorilli guiado pelo yml (sem slug, IBGE ou ano no código), renomear `elt/extract|load/fiorilli/<slug>/` e **remover as exceções** de `test_tenant_literal_guard.py`.
6. **Redirect:** `slugs_legados` preenchido → `pnpm --filter web redirects:generate`; conferir que os 4 apelidos antigos e os 2 slugs antigos apontam direto aos novos (sem cadeia); testes de caminho + query + `/api` + OG.
7. **Ida e volta no local:** migra, verifica paridade, `--reverse`, verifica igual ao snapshot; depois migra de novo. `dbt seed` + `dbt run` só dos 2 portais; `make test`, `make check`, `make test/ts`, `pnpm typecheck`. Fixtures (Regra 21) só por `make db/test/build` com TEST_DATABASE_URL (5545).
8. **Teste com linhas sintéticas** em `newsletter_subscribers`, `push_subscriptions`, `feedback_reports` no banco local (contagem por município igual).
9. **Guia** `docs/` (novo): passos, reversão, produção (resumo da Parte B).

### Parte B: plano de produção (documento; **NÃO executável sem autorização explícita do Julio, Regra 15**)

Responsável: Julio. Nada abaixo roda em nome de agente. Antes de autorizar cada item, o agente só prepara os comandos.

**Ordem de deploy (decisão do planning):** o redirect precisa estar no ar **antes ou junto** da troca de slug no banco, nunca depois. Como `next.config.js` é build-time e o banco é runtime, a ordem segura é:
1. **Não subir o site com redirect antes do banco.** Com o banco antigo `/porciuncula-rj` não existe e o 308 levaria a 404. Por isso o deploy da Parte A só entra em produção **junto** da migração na mesma janela (banco primeiro, em segundos, e deploy em seguida), ou com o redirect atrás de flag. **Recomendação:** janela única de baixo tráfego, na ordem: (1) pausar cargas/cron e a ingestão; (2) backup; (3) contagens antes; (4) migração (UPDATE) do banco; (5) merge/deploy do site; (6) `revalidate` do cache; (7) contagens depois e testes de fumaça. Entre 4 e 5 o slug antigo responde 404 por poucos minutos: aviso de manutenção. A alternativa de zero indisponibilidade (dim_portais com os dois slugs durante a janela) fica como item opcional se o Julio quiser, com custo de código.
2. A produção segue o runbook `docs/runbook-fallbacks-de-tenant-pncp-e-deploy.md` (dbt antes do site); esta troca é a mesma lógica: banco primeiro, site em seguida, na mesma janela.

**Checklist da janela** (marcar com data/hora):
- [ ] Autorização escrita do Julio para a janela e para cada item destrutivo (remoção dos schemas legados).
- [ ] Aviso de manutenção publicado; cargas, cron e workflows de ingestão pausados.
- [ ] Backup: `pg_dump` de `raw*` (`make db/backup`) **mais** `public.{newsletter_subscribers,push_subscriptions,feedback_reports}` e `analytics`; confirmar tamanho e restauração de amostra.
- [ ] Contagens antes, SOMENTE LEITURA (anotar): por slug em `public.*` (por município), `raw_fiorilli`, `raw_siconfi` (incluindo as 12.311 de IBGE 3303401, só registradas), `raw_coletas`, demais raw, e soma por tabela do script.
- [ ] `--dry-run` do script contra produção (somente leitura; sem escrever).
- [ ] Migração por transação por schema; `UPDATE public.*` na mesma janela.
- [ ] `dbt seed` + `dbt run` só dos dois portais (ou UPDATE em `analytics`, Open Question 2); `dbt test`.
- [ ] Contagens depois = antes (novo slug = antigo antes), em todas as tabelas e nas três de `public`, por município.
- [ ] Deploy do site; `revalidate` do cache (`make cache/revalidate PORTAL=<novo>` ou workflow; layout tem cache de 24 h).
- [ ] Fumaça: `/porciuncula_prefeitura/receitas?modal=x&ano=2025` → 308 → 200; `/api/...`, imagem OG, `llms.txt`, newsletter (inscrição/cancelamento), push (inscrição/cancelamento), seletor de cidade; monitorar 404 do slug antigo por 48 h.
- [ ] Só depois: arquivar e remover `raw_porciuncula_prefeitura`/`raw_natividade_prefeitura` (dump guardado), com confirmação.

**Plano de rollback:**
- *Antes do deploy do site (só banco migrado):* `--reverse` (mesmo mapa invertido), conferir contagens iguais ao "antes"; site antigo continua servindo.
- *Depois do deploy:* `--reverse` do banco **e** `git revert` do merge + redeploy; `revalidate` do cache. O redirect 308 já em cache de navegador aponta ao slug novo: por isso o rollback pós-deploy é o pior caso; **não abrir a janela sem testar a volta no local**.
- *Falha na contagem:* não seguir; restaurar do dump (`raw*` e `public`) e reabrir.
- `public.*` é o único dado que não se recarrega: rollback dele é o `--reverse` ou o dump extra (Open Question 1).

**Contagens a conferir (produção e local):** linhas por `portal_slug` em cada tabela das 159 (ou as ~144 com linhas) e soma das colunas numéricas; `public.newsletter_subscribers`, `push_subscriptions`, `feedback_reports` por município; `raw_siconfi.siconfi_msc_patrimonial` com IBGE 3303401 e slug de Natividade (12.311 no local; registrar, não corrigir); totais de contador (despesa, receita, RCL, previdência) em 2021 em diante; `fct_pncp_compras` (43 e 29 no local).

### Parte C: depois da migração
- Fim do período de monitoramento; remoção dos schemas legados (se não feita); decisão R2 (Open Question 5); comparação do PNCP (Open Question 7) se adiada.

## Tasks & Acceptance

**Execution:**
- [ ] `elt/scripts/migrar_slug_portal.py` + testes (`elt/tests/`) -- script genérico com dry-run, verify e reverse -- reproduzível
- [ ] `elt/portals/*.yml`, seeds nomeados por slug, `seeds.yml`, pacotes Python por slug, unit tests dbt -- renome mecânico
- [ ] **Herdado da 28.13, extrator Fiorilli por cidade:** `elt/extract/fiorilli/porciuncula_prefeitura/extractor.py` (`PorciunculaExtractor`: `portal_slug="porciuncula_prefeitura"`, `cod_ibge=3304102`, `ano_inicial=2021` e `PortalConfig.load("porciuncula_prefeitura")` no construtor), `api_endpoints.py:40` (`PortalConfig.load("porciuncula_prefeitura")`) e o espelho em `natividade_prefeitura/` -- generalizar o extrator guiado pelo yml (sem slug, IBGE ou ano padrão no código), renomear os diretórios `elt/extract|load/fiorilli/<slug>/` e tirar as exceções correspondentes de `elt/tests/test_tenant_literal_guard.py`
- [ ] `apps/web/next.config.js` + arquivo de aliases gerado -- 308 preservando caminho e query, sem cadeia de redirect (a 28.13 já gera `apps/web/lib/legacy-slug-redirects.json` do `slugs_legados`: aqui só preencher o campo e rodar `pnpm --filter web redirects:generate`)
- [ ] `Makefile`, workflow, docs, `webpush-infraestrutura-guia.md` -- novos exemplos e `slugs_legados`
- [ ] `docs/` (novo guia de migração) -- backup, passos, reversão, plano de produção

**Acceptance Criteria:**
- Dado o banco local migrado, quando comparo contagem e soma por tabela, então iguais ao snapshot de antes, em todos os 144 conjuntos.
- Dada uma URL antiga (página, modal com `?`, `/api`, OG, `llms`), então 308 para a nova com o mesmo caminho e query.
- Dado `--reverse`, então volta ao snapshot original.
- Dado banco com linhas sintéticas em `newsletter_subscribers`, `push_subscriptions` e `feedback_reports`, então migram e a contagem por município é igual.
- Nenhuma ocorrência do slug antigo fora de `slugs_legados`, testes e histórico.

## Depende de revisão de especialistas

- **jurista-fiscal:** inscritos e feedback são dado pessoal (LGPD): base legal e retenção intactas, sem novo tratamento; conferir o que o aviso de privacidade diz sobre o município.
- **contador-publico:** paridade dos totais (despesa, receita, RCL, previdência) e a decisão de não corrigir o IBGE 3303401 na migração.
- **editor-cidadao:** texto de qualquer aviso de "endereço mudou".
- **Sally:** nada visual esperado; conferir seletor de cidade, links compartilhados e OG.
- **Mary:** Q1 a Q8 e a janela de produção.

## Riscos

- Perda de histórico de receitas (carga manual por Cloudflare): mitigação por backup, snapshot e reversão testada.
- Inscritos órfãos em produção (acima).
- Cache de 24 h do layout mostrando o slug antigo: revalidar após migrar.
- Redirect em cadeia (alias antigo `/porciuncula` → slug antigo → novo): apontar direto ao novo.
- Documentos externos (e-mails enviados, posts sociais) com link antigo: cobertos pelo redirect permanente (Q3).
- Sem validação humana de jurista/contador (orientação do projeto): risco aceito, registrado.

## Implementation Notes


## Decisões do Julio (2026-11-23, seguindo as recomendações da Mary)

1. Ordem: 28.13 antes da 28.11 (`slugs_legados` no cadastro nasce na 28.13; a 28.11 vira dados mais redirect).
2. Redirect permanente com **308** (o que o Next emite; preserva o método; o llms já diz 308). Preserva caminho e query.
3. Tempo do redirect: indefinido.
4. Mecanismo: arquivo gerado de `slugs_legados`, lido pelo `next.config.js`; sem redirect escrito à mão por cidade (Regra 23).
5. Schemas legados `raw_porciuncula_prefeitura` e `raw_natividade_prefeitura` (órfãos, ~68,7 mil linhas): arquivar em backup e remover, com confirmação do Julio na execução.
6. As 12.311 linhas do `cod_ibge` 3303401 com slug de Natividade no MSC patrimonial: só registrar, não corrigir na migração (não entram nos marts, verificado na 28.7).
7. Produção: o Julio é o responsável; janela de baixo tráfego, backup antes, contagens somente leitura antes e depois; `UPDATE` do slug em `newsletter_subscribers`, `push_subscriptions` e `feedback_reports` na mesma janela. Só com autorização explícita (Regra 15).
8. Slugs novos `porciuncula-rj` e `natividade-rj`, confirmados pelo `--dry-run` do cadastro.

## Decisões do Julio sobre as Open Questions restantes (2026-11-25, seguindo as recomendações da Mary)

1. **Backup:** `pg_dump` extra de `public.*` (e `analytics`) na janela de produção; ampliar `make db/backup` fica como melhoria posterior.
2. **UPDATE em produção:** nas tabelas raw e em `public`; o `analytics` dos dois portais é reconstruído pelo dbt, sem UPDATE manual.
3. **Chaves com o slug em colunas de texto:** o dry-run varre e decide; achado novo vira pergunta nova.
4. **`preferred_portal` antigo:** aceitar a queda na landing uma vez; `push_prompt_dismissed` reseta uma vez.
5. **R2 e `data/raw*`:** renomear só o local; manter o prefixo antigo do R2 como arquivo morto; copiar e remover só com autorização posterior do Julio.
6. **Fixtures:** só via `make db/test/build` com `TEST_DATABASE_URL` na porta 5545.
7. **PNCP antes e depois (Porciúncula e Natividade):** foto por `SELECT` agora; rodar o PNCP só nessas duas cidades, antes da migração, gravando só no 5544; comparar objeto e valor. Autorizado pelo Julio nesta decisão, apenas para o banco local.
8. **Aviso de endereço:** sem aviso (o 308 é transparente).

A Parte B (produção) continua não executável sem autorização explícita do Julio (Regra 15), com janela e responsável por ele definidos.
