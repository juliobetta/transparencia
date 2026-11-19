---
title: 'Nível de cobertura por seção (camada de dados)'
type: 'feature'
created: '2026-11-18'
status: 'ready-for-dev'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-28-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Uma seção vazia de uma cidade nova é lida como "a prefeitura esconde algo". Hoje só existe frescor da coleta por fonte (`fct_coletas_por_fonte`) e a farmácia sem estoque na base nacional cai em `apagao`, que significa dado parado.

**Approach:** Um mart `fct_cobertura_secao` (portal × seção) liga cada seção às fontes do catálogo e `getCoberturaPorSecao` em `@transparencia/db` devolve, por seção, o nível, a fonte, o que a seção cobre e o último período entregue. A UI não calcula nada.

## Boundaries & Constraints

**Always:** cálculo só em dbt e `@transparencia/db` (Regra 2); sem literal de município, UF ou ano (Regra 23); `portal_slug` em todo join e agrupamento; códigos em snake_case, métricas com nome explícito, TypeScript em camelCase; reaproveitar `fct_coletas_por_fonte`, `fct_farmacia_estoque` e `situacaoDado` do frescor; fonte que falha vira nível próprio e não derruba a consulta das demais; só banco local do Docker (Regra 15).

**Never:** mexer em UI ou em `calcularSituacaoHome`; alterar o enum `StatusConformidadeFarmacia` nem o `status_conformidade` do mart da farmácia; ternário aninhado (Regra 13); citar obrigatoriedade ou "descumpre" na farmácia; implementar carga de fonte (28.3 a 28.5) ou a tela (28.6); commitar.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Município completo | fontes da seção com coleta em dia e período dentro da defasagem | nível `completa`, fonte, descrição, último período | N/A |
| Só federal | seção sem fonte cadastrada ou ainda não ligada para o município | `fonte_nao_configurada`, sem derrubar as demais | N/A |
| Farmácia fora da base nacional | coleta com sucesso e nenhuma posição de estoque | `sem_envio_base_federal`, nunca `apagao` | N/A |
| Farmácia com estoque parado | posição existe e passou do limite | seção `defasada`; o `status_conformidade` do mart da farmácia continua `apagao` | N/A |
| Fonte com falha | coleta com falha e sem sucesso anterior | nível de falha da fonte, seção devolvida | consulta isolada, demais seções intactas |
| Fonte declaratória sem defasagem no seed | SIOPE ou SIOPS com coleta em dia | `completa`, com o período entregue; `defasada` só quando o seed trouxer `defasagem_publicacao_dias` | N/A |

</frozen-after-approval>

## Decisões (Julio, 2026-11-19)

1. **Vocabulário dos níveis:** `completa`, `parcial`, `defasada`, `sem_dado_na_fonte`, `sem_envio_base_federal` (só farmácia), `fonte_indisponivel` (falha de coleta, distinto do `indisponivel` legado) e `fonte_nao_configurada` (item 3).
2. **Critério de `parcial` e `defasada` (opção b):** SIOPE e SIOPS são `completa` enquanto a coleta estiver em dia, mostrando o período entregue; preencher `defasagem_publicacao_dias` no seed fica para quando o John definir o limiar (sem mudar código). `defasada` = `situacaoDado = dado_defasado` do catálogo. `parcial` = seção com mais de uma fonte em que só parte entregou; ano em andamento não conta como `parcial`.
3. **Seção sem fonte para o município:** sétimo nível `fonte_nao_configurada`, distinto de `sem_dado_na_fonte`; a UI pode juntar os dois num mesmo aviso.
4. **Mapeamento seção → fontes:** seed `seed_cobertura_secoes` como proposto (saúde: siops, saude_rede, saude_producao; educação: siope, inep_censo; farmácia: farmacia_sus; obras: obrasgov; contratos e licitações: pncp e TCE-RJ; emendas: emendas_estaduais e a federal; receitas e despesas: siconfi_msc, portal_municipal). Linhas de TCE-RJ e emendas federais já entram cadastradas como `fonte_nao_configurada` e as Stories 28.4 e 28.5 só trocam o estado. As descrições do que cada seção cobre passam pelo `editor-cidadao` antes de ir para a tela.
5. **Revisão, D1:** a seção é avaliada só pelas fontes configuradas (`completa` = tudo que está ligado entregou); recebe `fonte_nao_configurada` só quando nenhuma fonte dela está configurada; mart e DTO expõem `fontes_nao_configuradas`.
6. **Revisão, D2:** o DTO expõe `fontes_total`, `fontes_entregues` e o nível de cada fonte, para a UI explicar "2 de 3 fontes".
7. **Revisão, P5:** sem try/catch na query; "falha isolada" vale para a falha de coleta (`fonte_indisponivel`), e o `.catch` do loader isola a falha de consulta.
8. **Revisão, menores:** excluir do mart portais sem `cod_ibge`; aplicar os patches P1 a P4 e os itens menores do relatório de review.
9. **Re-review, S1:** farmácia com coleta ok e sem linha no mart de estoque segue `fonte_indisponivel`; a descrição do nível passa a dizer que a fonte não entregou dados da seção (cobre falha de coleta e ausência de posição), e `motivo_cobertura` separa a causa.
10. **Re-review, patches:** S2 (desempate determinístico no `distinct on` da farmácia), S4 (testes do yml: `unique` em `id_registro`, `accepted_values` em seção e granularidade, `fontes_entregues <= fontes_total`, relação do seed ativo com `seed_fontes_coleta`, consistência de `descricao_secao`), S6 (asserir `fontesNaoConfiguradas` e `fontesSemMonitoramento` no teste TS), S8 (helpers de teste em inglês) e `metadata.spec.ts` para 3 portais. Fora de escopo: S3 (só registrar), S5 e S7. As descrições do seed passam pelo `editor-cidadao` como passo final.

## Code Map

- `elt/transform/models/marts/fct_coletas_por_fonte.sql` -- coleta, falha e `periodo_mais_recente_fim` por portal × fonte (só siconfi_msc, siconfi_rgf e farmacia_sus têm período); base do novo mart.
- `elt/transform/seeds/seed_fontes_coleta.csv` -- catálogo (`defasagem_publicacao_dias`, `esfera_fonte`); siope e siops sem defasagem.
- `elt/transform/models/marts/fct_farmacia_estoque.sql` -- `status_portal`: coleta com sucesso e sem posição cai em `apagao` (a armadilha); `posicao_geral` nula distingue "nunca apareceu".
- `packages/db/src/queries/frescor-fontes.ts` -- `situacaoDoDado`, `montarFrescorFontes` e DTO a reaproveitar; `index.ts` exporta por arquivo.
- `packages/db/src/queries/farmacia.ts` -- `getResumoFarmaciaSus` devolve `indisponivel` sem linha ou com falha.
- `packages/db/src/queries/situacao-home.ts` e `apps/web/app/[portalSlug]/loader.ts` -- home: `indisponivel` esconde o card e `.catch` isola a falha; `sem_dado` só existe em obras e mínimos. Não alterar.
- `packages/db/src/queries/__tests__/frescor-fontes.spec.ts` -- molde dos testes de paridade.

## Tasks & Acceptance

**Execution:**
- [ ] `elt/transform/seeds/seed_cobertura_secoes.csv`, `seeds.yml` -- seção, fonte e descrição do que cobre -- mapa editável sem código
- [ ] `elt/transform/models/marts/fct_cobertura_secao.sql`, `_fct_cobertura_secao.yml` -- nível por portal × seção a partir do frescor e da farmácia, com testes de domínio e unicidade -- cálculo no dbt
- [ ] `packages/db/src/queries/cobertura-secao.ts`, `index.ts` -- `getCoberturaPorSecao(portalSlug)` com tipos, fonte, descrição e último período; falha por seção isolada -- camada burra
- [ ] `packages/db/src/queries/__tests__/cobertura-secao.spec.ts` e teste dbt -- município completo, só federal, fonte que falha, farmácia sem envio vs apagão

**Acceptance Criteria:**
- Given um portal sem coleta de fonte municipal, when `getCoberturaPorSecao` roda, then devolve todas as seções e nenhuma lança erro.
- Given a farmácia sem posição na base nacional, when o nível é calculado, then é `sem_envio_base_federal` e o `status_conformidade` do mart segue igual.
- Given dois portais com os mesmos códigos internos, when se consulta um, then nada do outro aparece.

## Implementation Notes

## Spec Change Log

## Review Triage Log

## Design Notes

Última entrega por fonte reaproveita `periodo_mais_recente_fim`; fontes sem período no mart (SIOPE, SIOPS) exigem estender `periodos_candidatos` ou ficam com período nulo e nível decidido pela coleta. Registrar a escolha na 28.3, quando houver dado do piloto.

## Verification

**Commands:**
- `make test` e `make check` -- expected: passam
- `make test/ts` e `pnpm typecheck` -- expected: passam
