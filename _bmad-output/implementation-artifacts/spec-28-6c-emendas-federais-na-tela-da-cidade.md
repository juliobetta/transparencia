---
title: 'Emendas federais na tela da cidade e mart por favorecido'
type: 'feature'
created: '2026-11-20'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-28-context.md'
  - '{project-root}/_bmad-output/implementation-artifacts/spec-28-5-emendas-federais-para-o-piloto.md'
  - '{project-root}/_bmad-output/implementation-artifacts/spec-28-6-tela-de-cidade-so-com-dados-federais-e-estaduais.md'
  - '{project-root}/_bmad-output/implementation-artifacts/spec-28-6b-contratos-e-licitacoes-do-tce-rj-na-tela-da-cidade.md'
  - '{project-root}/DESIGN.md'
  - '{project-root}/EXPERIENCE.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** `getEmendasFederais` (28.5) entrega o DTO (`chegouComBaseNoRecebido`, rótulos, `avisoConferencia`, `notaConciliacao`), mas nenhum arquivo de `apps/web` o chama, e o DTO não separa quem recebeu: só `recebidoFavorecido` (entes municipais) e `recebidoOutrosFavorecidos` (soma de empresas e entidades). Em cidade sem portal municipal não existe tela de emendas: `/receitas` mostra a página neutra (28.6a) e o `EmendasCard` lê só o dado municipal.

**Approach:** responder "Quanto dinheiro de emendas federais chegou à cidade, e para quem?" numa seção para cidade sem provedor. Novo mart `fct_emendas_federais_favorecido` (`portal_slug` no grão, só pessoa jurídica) alimenta uma query nova em `@transparencia/db`; a tela mostra os entes municipais (Prefeitura e fundos) em destaque, os fornecedores atrás de "Ver detalhes", o aviso de conferência e a régua "recebido não é gasto". A tela só renderiza.

## Boundaries & Constraints

**Always:** cálculo e classificação só em `@transparencia/db` e dbt (Regra 2); `portal_slug` no grão, nos `JOIN` e no `GROUP BY`, nenhum literal de município, UF ou ano (Regra 23); nomes `recebido_favorecido`, `documento_favorecido` etc. (Regra 9); códigos em snake_case traduzidos só na UI (Regra 10); reaproveitar `DenseTable`, busca por lista, modal padrão, `Button`/link de `packages/ui`, elemento nu, `DESIGN.md`/`EXPERIENCE.md` (Regra 25), mesma experiência das cidades com dados; título é a pergunta do cidadão, técnico em "Ver detalhes" (Regra 27); "recebido" e "pago segundo a União" nunca somados nem chamados de "gasto"; aviso "o portal não conseguiu comparar", com fonte e data do arquivo, sem acusação; nome e CNPJ de PJ, inclusive empresário individual, como a fonte publica (parecer do `jurista-fiscal` da 28.5, sem cruzar com outras bases); lei citada só conferida na fonte, com link (Regra 20); `llms.txt` e `llms-full.txt` (Regra 12); só banco local (Regra 15); commits Regra 19, sem push.

**Never:** exibir ou carregar pessoa física (CPF mascarado fica fora do grão); usar o total do arquivo principal de emenda `Múltiplo`; ratear; somar federal com estadual ou municipal; dizer "descumpre", "omissão", "irregular"; mexer em cidades com provedor, em `fct_emendas_federais` (só ler) ou implementar a 28.7; seletor de ano dentro do conteúdo.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Piloto com recebido | `recebido_favorecido` > 0 | "chegou" com valor, entes municipais em destaque | N/A |
| Só pago do principal | pago > 0, recebido nulo | não diz "chegou"; mostra "pago segundo a União" à parte | N/A |
| Emenda `Múltiplo` | empenhado/liquidado nulos | "a União não separa quanto cabe a cada cidade" | N/A |
| Fornecedor PJ | natureza não municipal | atrás de "Ver detalhes", nome e CNPJ | N/A |
| Empresário individual | código é CNPJ | exibido como PJ, rotulado "empresário individual" | N/A |
| Pessoa física | CPF mascarado | fora do mart; nenhuma linha | contagem no log da carga |
| Sem dado | portal sem linhas | "—" com `caption` da causa, sem "R$ 0" | consulta falha: página neutra, sem 404 |
| Cidade com provedor | `portalSemProvedorMunicipal` falso | comportamento atual | N/A |

</frozen-after-approval>

## Decisões aprovadas (Julio, 2026-11-20, seguindo a Mary)

D1 a D6: todas as recomendações (R) do planning aprovadas: D1 rota nova `/emendas` com link no bloco de cobertura (`hrefEmendas`); D2 grão com `mes_pagamento`; D3 manter o critério de ente municipal com teste dbt `accepted_values`; D4 nome e CNPJ do empresário individual como a fonte publica, com salvaguarda no mart (nome com CPF ou aparência de pessoa natural vira "Empresário individual" sem nome) e `jurista-fiscal` reconfirma o texto final, incluindo checagem do nome de entidades privadas quanto a texto livre com dado pessoal; D5 totais lado a lado, lista de emendas em `DenseTable` com busca e fornecedores no modal padrão; D6 exibir pelo ano do pagamento, sem corte pelo ano da emenda.

## Open Questions (histórico; recomendação marcada com R)

**D1. Onde a seção mora.** Não há rota de emendas no app; `/receitas` é municipal.
- (a) (R) Rota nova `/emendas`, com link na linha "emendas" do bloco "O que este portal cobre" (`hrefEmendas`, como o `hrefContratosLicitacoes` da 28.6b). Implica entrada no menu só no modo sem provedor.
- (b) `/receitas` no modo sem provedor, no lugar da página neutra. Mistura "receita" com repasse recebido.
- (c) Bloco na home. Infla a dobra que a 28.6a esvaziou.

**D2. Grão do mart `fct_emendas_federais_favorecido`.**
- (a) (R) (`portal_slug`, `codigo_emenda`, `documento_favorecido`, `mes_pagamento`): permite o seletor de ano do header (ano do pagamento) sem recalcular.
- (b) Sem mês (um total por emenda e favorecido): menor, mas o ano seleciona só no DTO.

**D3. Quem é "ente municipal em destaque".** Hoje `favorecido_ente_municipal` vem de `natureza_juridica` = "município" ou contendo "municipal" (no piloto: 56 linhas de fundo público municipal, 35 da Prefeitura).
- (a) (R) Manter o critério e cobrir com teste dbt de natureza nova (`accepted_values` por lista conhecida). Risco: entidade privada com "municipal" no nome da natureza.
- (b) Seed `natureza_juridica` → categoria (ente municipal, ente de outro nível, privada). Mais robusto, mais manutenção.

**D4. Empresário individual (2 linhas, R$ 48.630 no piloto).** O nome pode ser o da pessoa.
- (a) (R) Seguir o parecer aprovado na 28.5 (nome e CNPJ como a fonte publica) e pedir ao `jurista-fiscal` reconfirmar sobre o texto final da tela.
- (b) Mostrar "Empresário individual" e CNPJ, sem nome, até novo parecer.

**D5. Estrutura da tela.** (a) (R) Totais (chegou / pago segundo a União, lado a lado, sem soma) → lista de emendas em `DenseTable` com busca → "Ver detalhes" com fornecedores por emenda no modal padrão. (b) Só totais e lista de fornecedores, sem lista de emendas.

**D6. Emendas anteriores a 2021.** `fct_emendas_federais` traz `ano_emenda` de 2017 (paga depois). (a) (R) Exibir pelo ano do pagamento, sem filtro por ano da emenda (decisão da 28.5). (b) Cortar em 2021, contra a decisão 6 da 28.5.

## Code Map

- `elt/transform/models/marts/fct_emendas_federais_favorecido.sql` (+ `_fct_emendas_federais_favorecido.yml`) -- novo; sobre `stg_emendas_federais__por_favorecido`, filtro `documento_favorecido` com 14 dígitos (PJ), `portal_slug` no `GROUP BY`; teste `elt/tests/test_fct_emendas_federais_favorecido.py` (fixtures: ente municipal, fornecedor, empresário individual, CPF mascarado, mesma emenda em dois portais).
- `packages/db/src/queries/emendas-federais.ts` -- molde do DTO; nova query `getEmendasFederaisFavorecidos` (arquivo ao lado), tipos Kysely do mart novo; spec em `__tests__`.
- `apps/web/app/[portalSlug]/emendas/` (page, loader, view-model, specs) e `components/emendas-federais-section.tsx` -- moldes `licitacoes/loader-tce.ts`, `view-model-tce.ts`, `contratos-tce-page.tsx`; `.catch` por consulta, fallback `SecaoIndisponivel`.
- `apps/web/components/bloco-cobertura.tsx`, `packages/db/src/queries/perfil-cidade.ts` -- link da lacuna de emendas.
- `apps/web/public/llms.txt`, `llms-full.txt`; `docs/glossario-cidadao.md` -- termos usados na tela.

## Tasks & Acceptance

**Execution:**
- [ ] mart `fct_emendas_federais_favorecido` + yml + testes dbt e Python -- `make test`, `make check`
- [ ] query `getEmendasFederaisFavorecidos` + spec -- AC dos entes e fornecedores
- [ ] rota/loader/view-model/seção + link no bloco de cobertura -- AC da tela
- [ ] `llms.txt`, `llms-full.txt`, glossário -- Regra 12
- [ ] textos finais revisados por `editor-cidadao` e `jurista-fiscal` (e `contador-publico` nos valores) -- antes de fechar
- [ ] specs de página e view-model -- matriz de bordas; `make test/ts`, `pnpm typecheck`

**Acceptance Criteria:**
- Given o piloto, when a seção abre, then Prefeitura e fundos aparecem em destaque e os fornecedores PJ ficam atrás de "Ver detalhes", sem pessoa física.
- Given pago do principal e recebido, when renderiza, then nunca há soma entre eles e "recebido" não é chamado de "gasto".
- Given o aviso de conferência, when lido, then diz que o portal não conseguiu comparar, com fonte e data do arquivo, sem acusação.
- Given dois portais com o mesmo `documento_favorecido`, when o mart roda, then nada se mistura (`portal_slug` no grão).
- Given outro estado e histórico de 2017 a 2027, then nenhum literal de município, UF ou ano está no código (Regra 23).

## Spec Change Log

## Design Notes

**Verificado no banco local (2026-11-20):** `fct_emendas_federais` do piloto: 112 emendas (ano da emenda de 2017 a 2026); `stg_emendas_federais__por_favorecido`: 162 linhas, todas com código de 14 dígitos; entes municipais: 56 do fundo público municipal (R$ 72,3 mi) e 35 do município (R$ 10,0 mi); fornecedores: 36 sociedades limitadas (R$ 355,9 mil), 32 associações privadas (R$ 38,9 mi), 2 empresários individuais, 1 entidade sindical. O schema `analytics` ainda guarda objetos antigos (`fct_emendas_federais_pagamentos`, `_vinculo_municipio`, `_pagamentos_sem_fundo`) da Story 25.5 `not-planned`: não usar. `raw_emendas_federais` não está no schema público (a carga usa outro schema); conferir antes de qualquer teste manual.

## Verification

**Commands:**
- `make test && make check` -- verdes (mart novo)
- `make test/ts && pnpm typecheck` -- verdes
- `make db/backup` antes de qualquer carga; `dbt` só em `localhost:5544`; nunca `make db/test/build`

**Manual checks:**
- Abrir `/itaperuna-rj/emendas` na porta 3001: destaque dos entes, "Ver detalhes" com fornecedores, aviso de conferência, fallback com a consulta forçada a falhar.

## Implementation Notes

- **Ano ainda não filtra (M1):** `/emendas` mostra o período inteiro (anoMin–anoMax), como `getEmendasFederais`, que não tem corte por ano. O grão do mart com `mes_pagamento` permanece, pronto para o filtro. Fica para a revisão antes da 28.7.
- **V4 (deep link por query param e `onBack` nos modais):** não feito; entra na story de acabamento depois da revisão antes da 28.7.
- **Nome do favorecido (A3, LGPD):** o mart só entrega o nome para natureza conhecida de pessoa jurídica (município, fundo público da administração direta municipal, sociedade empresária limitada, associação privada, entidade sindical, cooperativa) e sem CPF no texto. A cooperativa entrou na lista por decisão do Julio em 2026-11-23: é pessoa jurídica. Empresário individual e natureza nova saem sem nome (a tela mostra "Empresário individual" ou "Favorecido (nome não exibido)" e o CNPJ). `accepted_values` de `natureza_juridica_codigo` em `error`: natureza nova quebra o teste e força a decisão. Lista final das naturezas pendente do parecer humano.
- **`objeto_plano` (dado pessoal):** a regra provisória do commit 22cfb98f foi movida para `packages/db/src/queries/objeto-dado-pessoal.ts` e é aplicada em `getEmendasFederais`, ponto único no db. Continua provisória, sujeita a parecer jurídico.
- **Régua (A1):** frase visível abaixo dos dois totais: o recebido soma os pagamentos a quem recebeu na cidade, no mês do pagamento, mesmo anos depois da emenda; o pago vem do registro da emenda na União, que usa outro critério (pode ser R$ 0,00 mesmo quando a cidade já recebeu; não aparece em emenda de vários municípios); por isso não batem e não se somam. O raw principal não traz ano do pago nem restos a pagar, então o texto não afirma de que ano é o pago (exemplo: emenda 201937240002, ano 2019, pago R$ 0,00, recebido R$ 3,34 mi em 2022-06 e 2024-12). Nota perto do título: o período é o do pagamento e "Ano da emenda" é o da criação. Textos revisados pelo `editor-cidadao` e pelo `contador-publico` (leitura inline do agente), sem bloquear em parecer humano por decisão do Julio.
