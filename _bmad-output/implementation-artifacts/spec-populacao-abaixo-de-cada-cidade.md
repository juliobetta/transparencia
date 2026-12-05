---
title: 'Spec: População (habitantes) abaixo do nome de cada cidade'
type: 'feature'
created: '2026-12-04'
status: 'done'
baseline_commit: '773bdbf825ca6193ddde0fc74780447f94e34160'
route: 'dispatch'
context:
  - 'DESIGN.md'
  - 'EXPERIENCE.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** o portal lista cidades (seletor do sidebar, seletor da topbar, home `/`) sem dizer o tamanho de cada uma. O cidadão não tem como comparar nem se situar. O dado de população já existe no banco, mas não chega a `dim_portais` nem à tela.

**Approach:** expor a população residente mais recente de cada cidade em `dim_portais` (a partir da fonte do Ministério da Saúde que já alimenta os marts de saúde), tipá-la no `PortalConfig` e renderizá-la abaixo do nome da cidade, com o ano de referência no texto.

## Boundaries & Constraints

**Always:**
- Fonte: `stg_saude_rede__populacao_residente` (`total_populacao` por `portal_slug` e `ano`; hoje 92 cidades, anos 2024 e 2025). Sem extrator novo e sem chamada externa em tempo de página.
- Valor do ano mais recente de cada cidade, escolhido por `portal_slug` (cidades podem ter anos mais recentes diferentes).
- Cálculo no dbt e leitura em `@transparencia/db` (`getAllPortais()` já faz `select * from dim_portais`); a tela só renderiza (Regra 2).
- Rótulo curto, sem texto de estimativa nem ano: "179.142 habitantes" (decisão do Julio em 2026-12-04: população é sempre estimativa e o texto ocupava espaço demais). O ano segue em `ano_populacao_referencia` no dado.
- Cada região mostra a soma de habitantes ao lado do número de cidades, na home e no dropdown: "10 cidades (2,4 mi habitantes)"; a soma é calculada em `@transparencia/db` (`populacaoResidenteTotal`).
- O botão do dropdown mostra a população da cidade atual abaixo do nome, em fonte menor e só no desktop.
- Cidade sem população: o campo fica oculto, sem texto de fallback.
- `portal_slug` em todo join e agrupamento (Regra 23); nada de cidade, UF ou ano literal; nomes explícitos (Regra 9): `populacao_residente`, `ano_populacao_referencia`.
- Visual conforme `DESIGN.md` e `EXPERIENCE.md` (Regra 25), sem tamanho de fonte ad hoc.
- Somente banco local 5544 (Regra 15).
- Código técnico novo em inglês; domínio fiscal e UI em português.

**Never:**
- Usar `raw_siconfi.siconfi_rgf.populacao` (autodeclarado, repete por período) nem criar um extrator do IBGE.
- Gravar a população em `seed_portais` (é dado derivado de fonte, não cadastro).
- Mostrar população com formatação que sugira medida exata ou censo.
- Alterar os marts de saúde existentes.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior |
|----------|--------------|---------------------------|
| Cidade com dados de 2024 e 2025 | `portal_slug` com as duas linhas | `populacao_residente` do 2025 e `ano_populacao_referencia = 2025` |
| Cidade só com ano antigo | única linha de 2024 | usa 2024 (`ano_populacao_referencia = 2024`); o rótulo não mostra o ano |
| Cidade sem linha na fonte | nenhum registro | colunas nulas; nenhuma linha de população na tela |
| População 0 ou nula na fonte | `total_populacao` nulo | tratada como ausente; campo oculto |
| Dois portais, mesmo código interno | linhas de outra cidade | cada cidade só enxerga as próprias linhas (join por `portal_slug`) |
| Número grande | 279.971 | separador de milhar pt-BR: "279.971 habitantes" |
| Soma da região | 1,5 mi + 0,9 mi | "2 cidades (2,4 mi habitantes)"; abaixo de 1 mi, número inteiro; região sem nenhum dado: só "N cidades" |
| Lista vazia de portais | `getAllPortais()` devolve `[]` | estado neutro atual, sem população |

</frozen-after-approval>

## Code Map

- `elt/transform/models/marts/core/dim_portais.sql` -- CTE `populacao_recente` (`distinct on (portal_slug)` ordenado por `ano desc` sobre `stg_saude_rede__populacao_residente`, ignorando nulo e 0) e `left join` por `portal_slug`; expõe `populacao_residente` e `ano_populacao_referencia`. Medido no banco local: as 92 cidades têm 2025 como ano mais recente.
- `elt/transform/models/marts/core/_dim_portais.yml` -- contrato é `enforced`: declarar as duas colunas com `data_type: integer` e descrição; teste `dbt_utils.accepted_range` (>= 1) onde não nulo.
- `packages/db/src/queries/metadata.ts` (`PortalConfig`, l.30; `parseRowToPortalConfig`, l.58-162) -- `populacaoResidente?: number` e `anoPopulacaoReferencia?: number` (opcionais, no mesmo padrão de `codIbge`/`regiao`); `getAllPortais` e `getPortalConfig` já leem `select * from dim_portais`. Teste em `queries/__tests__/metadata.spec.ts` (parser: com valor, nulo, 0).
- `packages/ui/src/utils/formatters.ts` + `utils/__tests__/` -- helper único `fmtPopulationLabel(populacao, compact?)` -> "179.142 habitantes" ou "2,4 mi habitantes"; devolve `null` sem valor.
- `packages/ui/src/components/city-selector.tsx` -- `CitySelectorPortal` ganha `populacaoResidente?` e `anoPopulacaoReferencia?`; `cityButton` (l.205-241) mostra o rótulo numa linha `text-mute block text-xs` abaixo do nome. É o componente do sidebar e da topbar (dropdown) e também da lista da home; `groupPortaisByUfAndRegiao` (`packages/db/src/portais-agrupamento.ts`) repassa o `portal` inteiro, sem mudança.
- `apps/web/app/municipal-landing-client.tsx` (card da home, l.~225-232) -- rótulo abaixo de "UF • Prefeitura Municipal".
- Não mexer: marts de saúde, `seed_portais`, `packages/db/src/portais-agrupamento.ts`.

## Tasks & Acceptance

**Execution:**
- [x] `dim_portais.sql` e yml -- colunas novas, uma linha por `portal_slug`
- [x] `metadata.ts` + testes -- tipo, parser e fixtures
- [x] helper de rótulo (`fmtPopulationLabel`, nome em inglês pela Regra 26) "N habitantes" + soma por região (`populacaoResidenteTotal` em `portais-agrupamento.ts`) + botão do dropdown, mais specs
- [x] revisão de texto (`editor-cidadao`) e da regra (`contador-publico`, só se o rótulo mudar de sentido)

**Acceptance Criteria:**
- Given uma cidade com população na fonte, when a lista de cidades é exibida, then aparece abaixo do nome "N habitantes" (valor do ano mais recente daquela cidade).
- Given uma cidade sem população, when a lista é exibida, then nada aparece abaixo do nome e o layout não muda de altura de forma quebrada.
- Given outro estado ou outro ano inicial, when o portal for carregado, then nenhum texto, ano ou UF literal foi necessário (checklist da Regra 23).

**Verification:**
- `make test` e `make check` (dbt), `make test/ts` e `pnpm typecheck`, tudo no banco local 5544.

## Spec Change Log

- 2026-12-04: criada a partir da conversa com a analista; avulsa, fora da Epic 28 (que permanece fechada).
- 2026-12-04: renegociação do Julio após ver a tela: rótulo sem "estimativa" e sem ano; soma de habitantes por região na home e no dropdown; população da cidade atual abaixo do nome no botão do dropdown (só desktop). Frozen block atualizado a pedido do humano.
- 2026-12-04: perguntas abertas resolvidas na investigação (92 cidades com 2025 como ano mais recente; sidebar, topbar e home usam `city-selector.tsx` e o card de `municipal-landing-client.tsx`).

## Review Triage Log

| Achado | Veredito | Rota | Evidência |
|--------|----------|------|-----------|
| Mapeamento do `layout.tsx` sem teste (campo some sem teste falhar) | medium | patch | já ocorreu na tela; mapeador extraído para `apps/web/lib/portal-option.ts` com spec |
| Teste singular do dbt repete a lógica do modelo | medium | patch | reescrito por outro caminho (máximo por cidade + junção na linha); passa |
| Soma da região parcial quando só parte das cidades tem dado | low (hoje 92/92 com dado) | defer | registrado em `deferred-work.md`; decisão do Julio: ocultar ou marcar como parcial |
| Nome do teste do seletor dizia "com o ano" | low | patch | renomeado |
| Falta de entrada no CHANGELOG | low | patch | entrada em `[Unreleased]` |
| Estimativa e ano fora do texto (Regra 27) | false | rejeitado | decisão explícita do Julio em 2026-12-04; ano segue em `ano_populacao_referencia` |
| Ano não chega à UI (`layout.tsx`, `PortalOption`) | false | rejeitado | mesma decisão; sem consumidor |
| População de ano antigo sem aviso | false | rejeitado | as 92 cidades têm 2025; sem consumidor do ano |
| "1 habitantes" | low | rejeitado | cidade com 1 habitante é inalcançável; fix só adiciona ramo |
| Arredondamento/fracionário | false | rejeitado | coluna inteira; modo compacto só a partir de 1 milhão |
| `distinct on` não determinístico | false | rejeitado | `stg_saude_rede__populacao_residente` tem `unique_combination_of_columns` em (`portal_slug`, `ano`) |
| Negativo ou ano órfão em `metadata.ts` | low | rejeitado | `accepted_range` mínimo 1 na coluna; a UI não usa o ano |
| População escondida no mobile e altura do botão | false | rejeitado | pedido do Julio ("somente desktop") |
| Linhas com alturas diferentes | low | rejeitado | resultado visto e aceito pelo Julio nas telas |
| `aria-label` da região mais longo | low | rejeitado | informativo, sem perda de nome para seletores |
| `text-ink` em todas as linhas de cidade | false | rejeitado | pedido do Julio (modal do mobile); teste cobre as 3 variantes |
| Teste de classe CSS frágil e `hidden md:block` sem teste | low | rejeitado | jsdom não avalia breakpoint; sem alternativa simples |
| Ano sem asserção no `it.each` do parser | low | rejeitado | ano não é usado pela tela |
| Code Map desatualizado (`anoPopulacaoReferencia` no seletor) | false | rejeitado | correção seria editar o spec |
