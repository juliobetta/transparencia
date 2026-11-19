---
title: 'Identidade do município: tenant nome-uf e brasão pelo Wikidata'
type: 'feature'
created: '2026-11-18'
status: 'in-review'
baseline_commit: '47118e38f202eb50f57d1d850a51d8e9799b0293'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-28-context.md'
  - '{project-root}/DESIGN.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Cadastrar um município novo exige escrever à mão o yml do portal, a linha do `seed_portais` e baixar o brasão, e o cadastro presume um provedor de portal municipal (`provider: fiorilli` é o padrão) e um `cod_ibge` padrão fixo.

**Approach:** Um script idempotente recebe o código IBGE, busca nome e UF na API de localidades do IBGE, deriva o slug `nome-uf`, busca o brasão no Wikidata (P1585 → P94), baixa o arquivo para `apps/web/public/brasoes/`, registra a página do arquivo no Commons e grava yml + linha de seed. Portal com `provider` vazio passa a ser válido; sem brasão, a UI mostra selo neutro da UF.

## Boundaries & Constraints

**Always:** nenhum literal de município, UF ou ano no código (Regra 23); códigos em snake_case; User-Agent de navegador em toda consulta; só banco local do Docker e nada em produção (Regra 15); consultas externas só de leitura; identificadores novos em inglês, domínio fiscal e UI em português.

**Never:** alterar `porciuncula_prefeitura`/`natividade_prefeitura` (slugs, yml, seed, brasões); hotlink ao Commons; criar tenant sintético; rodar extratores ou dbt contra produção; implementar carga de fontes (28.3) ou a tela da cidade (28.6); commitar.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Município novo com brasão | código IBGE válido | yml sem `provider`, linha no seed, brasão em `public/brasoes/{slug}.{ext}`, URL da página do Commons registrada | N/A |
| Slug com acento, espaço, apóstrofo | nome "Santa Bárbara d'Oeste" + UF | `santa-barbara-doeste-sp` (minúsculas, sem acento, sem apóstrofo) | N/A |
| Mesmo nome em outra UF | dois municípios homônimos | slugs distintos pela UF | N/A |
| Sem brasão no Wikidata | item sem P94 ou sem item | cadastro criado, `brasao_asset` vazio, UI usa selo neutro da UF | aviso no log, sem falha |
| Repetição | tenant e brasão já existem, fonte igual | nada duplicado, nada rebaixado, sem novo download | N/A |
| Repetição e Wikidata sem P94 | brasão já guardado | mantém o brasão guardado | N/A |
| Código inexistente / API fora | IBGE devolve vazio ou erro | nada gravado | erro claro, saída diferente de zero |

</frozen-after-approval>

## Code Map

- `elt/scripts/sync_ibge_ideb_brasil.py`, `elt/tests/test_sync_ibge_ideb_brasil.py` -- modelo de script com API pública e testes com `requests` mockado.
- `elt/core/config.py` -- `PortalConfig`: `provider` padrão `"fiorilli"`, `cod_ibge` padrão fixo; `resolve_raw_schema` usa `raw_{provider}`.
- `elt/portals/*.yml` -- formato do cadastro; `assets.brasao` aponta o arquivo.
- `elt/transform/seeds/seed_portais.csv`, `seeds.yml` -- seed editado à mão; `dim_portais.sql` e `_dim_portais.yml` repassam colunas.
- `packages/db/src/queries/metadata.ts` -- `PortalConfig` (TS), `brasaoAsset`, `parseRowToPortalConfig`. Não mexer no fallback existente.
- `apps/web/app/municipal-landing-client.tsx` -- usa `brasaoAsset` ou ícone `Landmark`; é onde entra o selo da UF.
- `Makefile` -- `elt/farmacia-sus` percorre `elt/portals/*.yml` e importa módulo do provedor; não tocar (28.3).

## Tasks & Acceptance

**Execution:**
- [x] `elt/core/config.py` -- `cod_ibge` obrigatório, `provider` padrão vazio; `resolve_raw_schema` falha com mensagem clara se vazio -- portal sem provedor válido, sem default de tenant
- [x] `elt/scripts/register_municipio.py` -- derivar slug, consultar IBGE e Wikidata, baixar brasão, gravar yml e linha de seed, idempotente, `--dry-run` -- núcleo da story
- [x] `elt/transform/seeds/seed_portais.csv`, `seeds.yml`, `dim_portais.sql`, `_dim_portais.yml` -- coluna `brasao_fonte_url` -- registrar página do Commons
- [x] `packages/db/src/queries/metadata.ts` -- `brasaoFonteUrl` e UF no DTO; teste de paridade -- UI só renderiza
- [x] `apps/web/app/municipal-landing-client.tsx` -- selo neutro por UF quando `brasaoAsset` vazio -- ler DESIGN.md antes
- [x] `elt/tests/test_register_municipio.py`, teste de `config.py` -- slug (acento, espaço, apóstrofo, homônimo), sem brasão, repetição, `provider` vazio

**Acceptance Criteria:**
- Given um código IBGE novo, when o script roda, then o tenant tem slug `nome-uf`, `provider` vazio e brasão guardado localmente com a página do Commons registrada.
- Given o script rodado duas vezes, when comparo arquivos e seed, then não há duplicata nem novo download.
- Given os dois portais atuais, when `make test` e `make test/ts` rodam, then continuam passando e nenhum slug antigo mudou.

## Implementation Notes

## Spec Change Log

## Review Triage Log

| Achado (autorrevisão) | Veredito | Evidência |
|---|---|---|
| Ternário aninhado no selo da UF em `municipal-landing-client.tsx` (Regra 13) | medium, patch | Trocado por IIFE `brasaoNode`; `page.spec.tsx` e typecheck passam |
| Seed existente com yml ausente devolvia `sem_mudanca` | low, patch | Nova ação `yml_recriado` e teste dedicado |
| Cadastro de UF nova exige entrada em `elt/fontes/emendas_estaduais.yml` (Regra 28) | low, defer | O script não avisa; o piloto é RJ, que já existe |

## Design Notes

**Decisões tomadas no planejamento, sujeitas a veto do Julio:** (1) brasão guardado em `apps/web/public/brasoes/`, não no R2; (2) coluna `brasao_fonte_url` em `seed_portais` e `dim_portais`; (3) `cod_ibge` obrigatório e `provider` vazio por padrão em `PortalConfig`.

Slug: normalizar NFKD, remover marcas e apóstrofos, trocar o restante não alfanumérico por hífen, minúsculas, sufixo `-{uf}` em minúsculas. Idempotência do brasão: comparar a URL de origem registrada; baixar só se mudou ou se o arquivo não existe.

## Verification

**Commands:**
- `make test` -- expected: passa
- `make test/ts` e `pnpm typecheck` -- expected: passam
- `uv run --project elt python elt/scripts/register_municipio.py --cod-ibge <código> --dry-run` -- expected: imprime slug e brasão sem gravar
