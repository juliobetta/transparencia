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

1. **28.13 antes da 28.11?** Recomendado sim (ver 28.13, Q1): remove ~12 pontos de código que seriam reescritos duas vezes e cria `slugs_legados` no cadastro. Branch separada para cada uma.
2. **301 ou 308?** O Next `permanent: true` emite **308** (hoje `llms.txt` já diz 308). 308 é permanente como o 301 e preserva o método (a API POST de newsletter/push não vira GET). Opções: (a) 308 (recomendado, igual ao que já existe); (b) 301 forçado só nas páginas GET (mais código, sem ganho de SEO).
3. **Por quanto tempo manter o redirect?** Opções: (a) indefinido, custo ~0 (recomendado: link compartilhado e e-mails já enviados não expiram); (b) 12 meses e depois 404/410.
4. **Mecanismo do redirect:** (a) `next.config.js` lendo arquivo gerado de `slugs_legados` dos yml (recomendado: cobre página, `/api`, OG, query e `:path*`; teste de sincronia); (b) `permanentRedirect` no layout/handler via banco (duas camadas, não cobre imagens estáticas).
5. **Schemas legados `raw_porciuncula_prefeitura` e `raw_natividade_prefeitura`** (5 tabelas cada; 51.612 e 17.100 linhas, subconjunto antigo e desatualizado de `raw_fiorilli`: ex. `receita_orcamentaria` 3.055 contra 3.371; nada no dbt lê deles). Opções: (a) arquivar em backup e remover (recomendado, evita renome sem uso); (b) renomear para o slug novo (schema com hífen, exige aspas); (c) manter. Precisa do Julio, porque é remoção.
6. **Linhas com IBGE 3303401 em `raw_siconfi.siconfi_msc_patrimonial` com slug de Natividade** (12.311 no local, achado da 28.7; os marts já ignoram). Opções: (a) migrar como estão, só registrar na paridade (recomendado, a migração não corrige dado); (b) separar numa limpeza própria depois.
7. **Produção: janela e responsável.** Quem roda, em que horário, com qual aviso de manutenção. Decisão do Julio; este spec só entrega o plano (seção abaixo).
8. **Slug novo exato.** `porciuncula-rj` e `natividade-rj` pela regra da 28.1 (`build_slug`); o cadastro em lote já acusa os dois como `conflito_slug`. Confirmar com `make elt/registrar-municipios MESORREGIAO=3301 DRY_RUN=1` antes de gravar.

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

## Plano (execução, depois das decisões)

1. **Pré-condição:** 28.13 mesclada; Q2 a Q8 respondidas.
2. **Local:** `make db/backup`; `--dry-run` do script (inventário e plano); snapshot de contagens e somas por tabela e slug.
3. **Migrar na ordem:** seeds/yml (renome dos arquivos e `ref`) → raw por schema (UPDATE do `portal_slug` e das chaves que o contêm, em transação) → `public.*` e `raw_coletas` → `dbt seed` + `dbt run` só desses portais (recarga isolada) → verificação.
4. **Verificar:** contagens e somas iguais (antigo antes = novo depois) em todas as tabelas; amostra de telas via redirect; `make test`, `make check`, `make test/ts`, `pnpm typecheck`.
5. **Redirect e referências:** arquivo de aliases, `next.config.js`, `llms*.txt` (gerados), `Makefile`, workflows, TypeScript, testes e fixtures (Regra 21: construídas por `make db/test/build`, sem dump).
6. **Reversão:** script `--reverse` (mesmo mapa invertido) + restauração do backup; testar a ida e a volta no local; no Git, `git revert` do merge.
7. **Produção (etapa separada, só com autorização):** backup, contagem somente leitura (inclui `public.*`), janela combinada, migração, `revalidate` do cache, conferência das contagens, monitorar 404 do slug antigo; reversão preparada.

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
