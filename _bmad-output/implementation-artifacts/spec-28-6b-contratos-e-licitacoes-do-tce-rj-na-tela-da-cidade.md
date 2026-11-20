---
title: 'Contratos e licitações do TCE-RJ na tela da cidade'
type: 'feature'
created: '2026-11-20'
status: 'ready-for-dev'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-28-context.md'
  - '{project-root}/_bmad-output/implementation-artifacts/spec-28-4-contratos-e-licitacoes-do-tce-rj.md'
  - '{project-root}/_bmad-output/implementation-artifacts/spec-28-6-tela-de-cidade-so-com-dados-federais-e-estaduais.md'
  - '{project-root}/DESIGN.md'
  - '{project-root}/EXPERIENCE.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** `getContratosLicitacoesTce` (28.4) entrega contratos, licitações, selo `valorAConferir` e completude, mas nenhum arquivo de `apps/web` o chama. Em cidade sem portal municipal, `/licitacoes` mostra só a página neutra "Esta seção ainda não está disponível" (28.6a), embora o piloto tenha 718 contratos e 343 licitações do TCE-RJ no banco local.

**Approach:** responder "Quais contratos e licitações a Prefeitura declarou ao Tribunal de Contas, e esse dado está completo?" em `/licitacoes` no modo sem provedor municipal, no lugar da página neutra: dois totais pagos lado a lado (com e sem os valores "a conferir"), completude como estimativa, e as listas do TCE-RJ e do PNCP separadas, cada uma com sua fonte, sem cruzar. O `@transparencia/db` calcula tudo (inclusive `pagoContratoSemConferir`, que o DTO ainda não tem); a tela só renderiza.

## Boundaries & Constraints

**Always:** cálculo só em `@transparencia/db` (Regra 2); `portal_slug` em todo join e agrupamento, nenhum literal de município, UF ou ano (Regra 23); ler `DESIGN.md` e `EXPERIENCE.md`, elemento nu primeiro, componentes de `packages/ui`, estado vazio com rótulo, "—" e `caption` (Regra 25); pergunta do cidadão no título da seção, "Ver detalhes" para o técnico (Regra 27); dado declarado, estimado ou parcial diz que é; texto sem acusação, passando pelo `editor-cidadao` e pelo `jurista-fiscal` sobre o texto final; lei citada com link oficial (Regra 20); DTO em `camelCase`, códigos em snake_case traduzidos só na UI (Regras 9, 10, 18, 26); `llms.txt` e `llms-full.txt` atualizados (Regra 12); só banco local do Docker (Regra 15); commits Regra 19, sem push.

**Never:** somar TCE-RJ com PNCP ou cruzá-los; tratar o dado declarado como auditado; afirmar irregularidade ou usar "descumpre", "suspeito", "irregular" no selo; esconder o valor "a conferir" (ele continua nos dois totais, só muda o segundo); alterar o comportamento de portais com provedor municipal; mexer no mart ou no enum da farmácia; implementar a 28.6c; seletor de ano dentro do conteúdo (já existe no sidebar/header).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Cidade sem provedor, com TCE | contratos e licitações no ano | totais lado a lado, completude, duas listas | N/A |
| Contrato com selo | `valorAConferir` verdadeiro | selo neutro na linha; total "sem os valores a conferir" menor que o total | N/A |
| Nenhum contrato marcado | `quantidadeValorAConferir` = 0 | um só total (sem repetir o mesmo número) | N/A |
| Completude parcial | unidades dos contratos < unidades das licitações | texto "estimativa" com o cálculo, em "Ver detalhes" | N/A |
| Lista truncada | `contratosTruncados` ou `licitacoesTruncadas` | aviso "lista parcial; os totais cobrem todos" | N/A |
| Sem dado no ano | contratos vazios | "—" com `caption` da causa, sem "R$ 0" | consulta falha: seção vira página neutra, sem 404 |
| Sem lista PNCP | cidade sem registros PNCP | PNCP mostra vazio com causa; TCE-RJ segue | N/A |
| Cidade com provedor | `portalSemProvedorMunicipal` falso | página atual, sem mudança | N/A |

</frozen-after-approval>

## Decisões aprovadas (Julio, 2026-11-20, seguindo a Mary)

1. PNCP: (a) criar o mart `fct_pncp_compras` com `portal_slug` no grão, mais query e testes dbt. Plano B, só se o mart atrasar: (c) link para a fonte.
2. Onde mora: (a) `/licitacoes` no lugar da página neutra, com link no bloco de cobertura.
3. Fornecedor: (a) nome e CNPJ só de pessoa jurídica; pessoa física como "Pessoa física", sem nome nem documento. `jurista-fiscal` revisa o texto final e o empresário individual.
4. Fator 10x: (a) liberar com o fator atual e a nota "valores em conferência", sem número fixo no texto. Calibração fica para a revisão antes da 28.7, com o contrato 0032/2021 conferido no Cidade360.

## Open Questions (histórico)

1. **Lista do PNCP sem dado de tela.** No piloto `fct_licitacoes` e `fct_contratos` têm 0 linhas (vêm do portal municipal); só existem `raw_pncp.compras` e `stg_pncp__compras`. Opções: (a) criar mart `fct_pncp_compras` e query nesta story (cumpre o AC por inteiro; entra dbt, `make test` e `make check`); (b) entregar só o TCE-RJ e abrir 28.6b2 para o PNCP (story menor e sem dbt, mas o AC "listas separadas" fica pela metade); (c) PNCP só como link externo à fonte (barato, sem lista). Recomendação: (a), com o grão `portal_slug`.
2. **Onde a seção mora.** Opções: (a) `/licitacoes` no lugar da página neutra, com um link na linha de "contratos e licitações" do bloco "O que este portal cobre" (a home sem provedor esconde "Mais detalhes", então hoje não há atalho); (b) bloco novo direto na home; (c) rota nova `/contratos-tce`. Recomendação: (a).
3. **Documento do fornecedor.** `fornecedorDocumento` pode ser CPF de pessoa física. Opções: (a) nome e CNPJ só de PJ; pessoa física sem nome e sem documento ("Pessoa física"); (b) nome de PF sem documento; (c) como vem da fonte. Pede parecer do `jurista-fiscal` (LGPD, LAI); recomendação: (a), alinhada ao critério da 28.6c.
4. **Total com selo: contagem de contratos marcados.** A 28.6 citava 1 contrato em 2021 (R$ 93,6 mi de R$ 186,6 mi pagos); o banco local hoje marca 6 em 2021 e 2 em 2023 (o grão e o fator 10x mudaram depois da 28.4). A tela só mostra o que a query entrega, mas o Julio precisa saber se o fator 10x já foi calibrado antes de o selo ir ao ar. Opções: (a) liberar com o fator atual e a nota "valores em conferência"; (b) calibrar antes da 28.6b. Recomendação: (b) se a calibração for curta; do contrário (a).

## Code Map

- `packages/db/src/queries/contratos-licitacoes-tce.ts` -- DTO (`totais`, `completude`, `contratosTruncados`); acrescentar `pagoContratoSemConferir` em `TotaisContratosTceDTO` (soma de `pago_contrato` dos não marcados, mesmo filtro de `ano` e `portal_slug`) e em `emptyTotais`; teste em `__tests__/contratos-licitacoes-tce.spec.ts`.
- `elt/transform/models/marts/fct_tcerj_contratos.sql`, `fct_tcerj_completude.sql` -- fontes do DTO; só se a decisão 1(a) pedir mart do PNCP, criar `fct_pncp_compras.sql` ao lado, sobre `stg_pncp__compras` (`portal_slug` no grão).
- `apps/web/app/[portalSlug]/licitacoes/page.tsx:61` -- hoje devolve `secaoIndisponivelSemProvedor`; no modo sem provedor passa a renderizar a seção nova (a página neutra vira fallback de falha). `components/secao-indisponivel.tsx` -- reusar o fallback.
- `apps/web/app/[portalSlug]/licitacoes/loader.ts`, `view-model.ts` -- padrão `.catch` por consulta e view-model sem cálculo; criar `loader`/`view-model` próprios do modo TCE para não tocar o fluxo com provedor.
- `apps/web/components/` -- criar `contratos-tce-section.tsx` e `licitacoes-pncp-section.tsx` com `packages/ui` (`SectionHeader`, `Badge`, `CollapsibleSection`, `AlertBox`), molde `contratos-servicos-vigentes-section.tsx`; `bloco-cobertura.tsx` -- link da lacuna de contratos e licitações para `/licitacoes`.
- `packages/db/src/queries/perfil-cidade.ts` -- conferir como a linha de `contratos_licitacoes` aparece (nível `parcial` do 28.4) e se ela ganha o link.
- `apps/web/public/llms.txt`, `llms-full.txt` -- trocar o trecho de `/licitacoes` sem provedor ("Esta seção ainda não está disponível") pela descrição da seção. Moldes de teste: `licitacoes/page.spec.tsx`, `loader.spec.ts`, `view-model.spec.ts`.

## Tasks & Acceptance

**Execution:**
- [ ] `packages/db/src/queries/contratos-licitacoes-tce.ts` + spec -- `pagoContratoSemConferir` e caso sem marcados -- AC dos dois totais
- [ ] `elt/transform/models/marts/fct_pncp_compras.sql` + testes dbt + query (só se a decisão 1 for (a)) -- lista PNCP separada, `portal_slug` no grão
- [ ] `apps/web/app/[portalSlug]/licitacoes/` (page, loader, view-model) -- modo sem provedor renderiza a seção, com `.catch` e fallback neutro
- [ ] `apps/web/components/contratos-tce-section.tsx`, `licitacoes-pncp-section.tsx`, `bloco-cobertura.tsx` -- dois totais, selo, completude como estimativa, listas separadas, link no bloco de cobertura
- [ ] `apps/web/public/llms.txt`, `llms-full.txt` -- Regra 12
- [ ] textos finais -- `editor-cidadao` e `jurista-fiscal` revisam antes de fechar
- [ ] specs de página e view-model -- matriz de bordas, sem "Merece atenção", cidade com provedor inalterada

**Acceptance Criteria:**
- Given cidade sem provedor e contratos com selo, when a seção abre, then aparecem "pago declarado" e "pago sem os valores a conferir" lado a lado, com a diferença explicada sem acusação.
- Given a completude parcial, when o cidadão abre "Ver detalhes", then lê que é estimativa e como foi calculada, e que o dado foi declarado pelo município.
- Given a seção, when renderiza, then TCE-RJ e PNCP estão em listas distintas, cada uma com o nome da fonte e sem total conjunto.
- Given outro estado e histórico de 2017 a 2027, then nenhum literal de município, UF ou ano está no código (Regra 23).
- `make test/ts` e `pnpm typecheck` passam (`make test` e `make check` se houver dbt).

## Implementation Notes

- **Regra provisória de dado pessoal no `objeto` (LGPD).** `PADRAO_OBJETO_COM_DADO_PESSOAL` em `packages/db/src/queries/contratos-licitacoes-tce.ts` troca o objeto de contratos (também quando o fornecedor é pessoa física) e de licitações por "Objeto não exibido por conter dado pessoal". Casa, sem acento e sem caixa: infante, genitor, represent, processo judicial, mandado, home care, aluguel social (inclui "alugue social"), benefício eventual, CPF, "paciente(s)" seguido de nome ou inicial (lista de palavras comuns que ficam visíveis) e sequência de três ou mais iniciais. Não entram "judicial" nem "paciente" soltos (farmácia judicial, pacientes internados, CAPS, gases medicinais seguem visíveis). Medição no banco local do piloto: 35 de 718 contratos e 1 de 343 licitações casam; o único falso positivo grosseiro é a sigla "C.P.D." (centro de processamento de dados) numa licitação.
- **Provisória.** A regra definitiva fica para a revisão antes da 28.7: tratamento na origem (mart dbt, fonte única), amostragem periódica, parecer de advogado (inclui endereço de beneficiário de aluguel social) e a decisão sobre mostrar ou não o objeto em saúde e assistência social.

## Spec Change Log

## Review Triage Log

## Design Notes

Rascunho para revisão (não é texto final): título "Quais contratos e licitações a Prefeitura declarou ao Tribunal de Contas?"; selo "valor em conferência" (nunca "irregular"); nota: "Estes dados foram declarados pela Prefeitura ao TCE-RJ e não foram auditados por este portal. Alguns valores pagos estão muito acima do valor do contrato; mostramos o total com e sem eles para você comparar."

## Verification

**Commands:**
- `make test/ts` e `pnpm typecheck` -- expected: verdes
- `make test` e `make check` -- só com mart novo; `make db/backup` antes de qualquer carga, só em `localhost:5544`

**Manual checks:**
- Abrir `/itaperuna-rj/licitacoes` local: dois totais, selo, completude, duas listas, fallback com a consulta forçada a falhar.
