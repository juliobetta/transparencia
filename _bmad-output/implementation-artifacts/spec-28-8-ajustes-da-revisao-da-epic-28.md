---
title: 'Ajustes da revisão da Epic 28 (cidade só com dados federais e estaduais)'
type: 'feature'
created: '2026-11-20'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-28-context.md'
  - '{project-root}/_bmad-output/implementation-artifacts/diretriz-design-28-8.md'
  - '{project-root}/DESIGN.md'
  - '{project-root}/EXPERIENCE.md'
  - '{project-root}/_bmad-output/implementation-artifacts/spec-28-6c-emendas-federais-na-tela-da-cidade.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** a cidade sem provedor municipal (piloto `itaperuna-rj`) entrou nas telas 28.6/6b/6c com padrão visual diferente das cidades com dados, seções vazias ("Sem lançamentos"), textos que afirmam o que não sabemos (Radar "Plena Conformidade") e emendas só numa página própria.

**Approach:** uma story, quatro etapas na ordem da diretriz da Sally (`diretriz-design-28-8.md`, seguida por tela): (1) compartilhados; (2) `/licitacoes` e `/emendas`; (3) home e Radar; (4) `/saude` e `/educacao`. Reaproveitar componentes existentes; regra e dado na camada `@transparencia/db`/dbt.

## Boundaries & Constraints

**Always:** Regras 9, 10, 12 (`llms.txt`/`llms-full.txt`), 19, 20 (lei só conferida na fonte, com link), 23 (sem literal de tenant, UF ou ano), 25, 27 (dado derivado diz que é). LGPD: pessoa física oculta, texto livre tratado no db. Textos novos passam pelo `editor-cidadao`. Seletor de ano é o do sidebar/header (sem duplicar). Decisões do Julio: tudo numa story; emendas na home para todas as cidades (`CollapsibleSection` no fim) e `/emendas` só sem provedor, redirecionando para a home nas demais; contratos do TCE por área ficam de fora (só licitações do TCE por unidade gestora e emendas por função); filtro por ano em `/emendas` pelo ano do pagamento.

**Never:** componente novo onde já existe padrão; `h5`/`h6`, `slate-*`, scroll horizontal; rodar extração/carga/dbt (Regra 15; banco local só SELECT); push; afirmar "sem alertas" sem dado do portal municipal.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Radar sem provedor | cidade sem dados do portal | `AlertBox info` "Ainda não analisamos esta cidade" + links; nunca `success` | N/A |
| `/emendas` em cidade com provedor | slug com provedor | redireciona para a home (âncora das emendas) | N/A |
| Seção sem dado do portal municipal | `/saude`, `/educacao` sem provedor | seção omitida por inteiro (título e caption) | N/A |
| "Para fiscalizar" sem item | nenhuma licitação/emenda da área no ano | linha omitida | N/A |
| Emendas na home, sem linha no mart | cidade sem emendas federais carregadas | seção omitida | consulta falha: `.catch` e omite |
| Contrato com selo | `valor_a_conferir` | sem barra de % pago | N/A |

</frozen-after-approval>

## Decisões aprovadas (Julio, 2026-11-21, seguindo a Mary)

1. Emendas na home: (a) a home usa a query federal para todas as cidades e oculta a seção sem dado; carregar a 28.5 em Porciúncula e Natividade fica como seguimento.
2. Função da emenda: (a) `codigo_funcao` e `nome_funcao` no mart `fct_emendas_federais`, com teste dbt; emenda "Múltiplo" fica fora dos filtros por área e a tela diz isso. O Julio roda o dbt numa rodada única junto com o seed da decisão 3 (`make db/backup`, `dbt seed`, `dbt run`, `dbt test`, `db/test/build`).
3. Unidade gestora → área: (a) seed de padrões de nome sem cidade (`FUNDO MUN SAUDE%`, `FUNDO MUN EDUCACAO%`), aplicado no mart; "Prefeitura" e demais unidades ficam sem área ("outras"); sem palavra-chave no objeto.
4. "Quem recebe..." sem provedor: (a) quem recebeu das emendas federais da função Saúde, via `fct_emendas_federais_favorecido` por `codigo_emenda` + `portal_slug`, só PJ; rótulo "quem recebeu das emendas federais da saúde", dizendo que não é o total pago pela saúde. `jurista-fiscal` revisa a nomenclatura.
5. Educação sem licitação no ano: (a) "Para fiscalizar" mostra só emendas; sem nenhuma, a seção some, sem texto de lacuna.

## Open Questions (histórico)

1. **Emendas na home de cidade com provedor.** O mart `fct_emendas_federais` só tem `itaperuna-rj` (112 linhas); Porciúncula e Natividade só têm `fct_emendas_federais_pagamentos` e o fluxo antigo (`EmendasSection`). Opções: (a) home usa a query federal para todos e oculta a seção sem dado (recomendado; entrega agora, sem carga); (b) carregar a 28.5 nas duas cidades antes (local, por Julio/orquestrador); (c) reaproveitar o fluxo antigo na home (duas fontes e dois critérios). Recomendação: (a), (b) como seguimento.
2. **Função da emenda (Saúde/Educação).** `fct_emendas_federais` não traz função; `stg_emendas_federais__emendas` tem `codigo_funcao`/`nome_funcao`. Precisa de coluna nova no mart (dbt) e de uma rodada local de `make dbt/run` por Julio/orquestrador (eu não rodo). Opções: (a) `codigo_funcao` e `nome_funcao` no mart, com teste dbt (recomendado); (b) join na query Kysely com o staging (cruza fora do mart, fere a camada). Confirmar quem roda o dbt.
3. **Unidade gestora → área.** Licitações do TCE têm nomes como "FUNDO MUN SAUDE ITAPERUNA" e "FUNDO MUN EDUCACAO ITAPERUNA" (2026 só tem o de saúde: 11; educação não tem licitação em 2026). Opções: (a) seed de padrões de nome sem cidade (`FUNDO MUN SAUDE%`, `FUNDO MUN EDUCACAO%`), aplicado no mart (recomendado, agnóstico, Regra 23); (b) seed por nome exato de cada unidade (precisa de linha por município). Mary confirma os padrões e se "Prefeitura" fica de fora.
4. **"Quem recebe o dinheiro da saúde" sem provedor.** Sem contratos por área, "só com o que as fontes sustentam" pode ser: (a) quem recebeu das emendas federais de função Saúde, via `fct_emendas_federais_favorecido` por `codigo_emenda` + `portal_slug` (recomendado); (b) omitir a seção. Mary decide.
5. **Educação sem licitação no ano.** "Para fiscalizar" mostra só emendas; sem nenhuma, a seção some. Confirmar que é isso (recomendado) ou mostrar a lacuna com texto.

## Code Map

- `apps/web/components/detalhes-recolhiveis.tsx` -- trocar o miolo para `<details className="group">` + `ChevronDown` (molde `licitacoes/page.tsx:222-230`); manter API; usado por `emendas-federais-section.tsx` e `contratos-tce-section.tsx`.
- `apps/web/components/mais-detalhes-section.tsx`, `bloco-cobertura.tsx` ("O que este portal cobre") -- cobertura em uma coluna no estilo de "Mais detalhes"; linha sem dado vira `div` sem seta, `text-mute`. `faixa-cobertura.tsx` aponta para `#cobertura`.
- `apps/web/components/licitacoes-em-andamento-section.tsx:854+` (1348 linhas, ler por faixa) -- modal de licitação: extrair metadados e cartões de valor para componente compartilhado, reaproveitar em `licitacoes-tce-table.tsx`.
- `apps/web/components/{licitacoes-tce-table,contratos-tce-table,contratos-tce-section,emendas-federais-table,emendas-federais-section}.tsx`, `app/[portalSlug]/licitacoes/{page,contratos-tce-page,loader-tce,view-model-tce}.ts*` -- `DenseTable` de 4 a 5 colunas, linha expansível, `renderMobileRow`; hero de dois valores (molde `licitacoes/page.tsx:146-190`, `fmtCompact`); licitações antes de contratos; vigência assinatura–vencimento (`data_assinatura_contrato`, `data_vencimento_contrato`).
- `apps/web/app/[portalSlug]/emendas/{page,loader,view-model}.ts*` -- `cidadeSemProvedorMunicipal` (`components/secao-indisponivel.tsx:29`); hoje com provedor mostra `SecaoIndisponivel`, passa a `redirect` para a home; filtro por `ano` usando `mes_pagamento`/`ano_pagamento` de `fct_emendas_federais_favorecido`.
- `packages/db/src/queries/{emendas-federais,contratos-licitacoes-tce}.ts` + `elt/transform/models/marts/fct_emendas_federais.sql`, `fct_tcerj_licitacoes.sql` -- função da emenda; área da licitação por unidade gestora; novo seed de mapeamento (Questões 2 e 3); `resumirFiscalizacaoSaude` já existe no db (ver `saude/page.tsx:108`).
- `apps/web/app/[portalSlug]/{page,loader,view-model}.tsx`, `components/situacao-cidade-section.tsx`, `lib/situacao-cidade.ts` -- barra do mínimo de saúde (mesma de `/saude`, fonte só SIOPS), posição no estado na Educação (`Indicator`; ranking em `educacao/view-model.ts:323-366` e `educacao-metrics.ts`), `CollapsibleSection` de emendas ao fim.
- `apps/web/app/[portalSlug]/radar/view-model.ts:66,124` -- troca da mensagem (`AlertBox info`).
- `apps/web/app/[portalSlug]/saude/page.tsx` e `components/saude-hero-section.tsx`, `saude/saude-destaques.tsx:169`, `saude-memoria-calculo.tsx:71`, `fontes-emendas.tsx:56` ("De onde vêm estes dados") -- omissões por seção, hero sem as duas perguntas, "Para fiscalizar".
- `apps/web/app/[portalSlug]/educacao/page.tsx:166`, `components/educacao/educacao-memoria-calculo.tsx:69`, `educacao-emendas-resumo.tsx` -- omitir "Quanto do que a Prefeitura reservou...", "Para fiscalizar".
- `apps/web/public/llms.txt`, `llms-full.txt`; `docs/glossario-cidadao.md` -- atualizar. Moldes de teste: `page-tce.spec.tsx`, `emendas/page.spec.tsx`, `view-model*.spec.ts`, `bloco-cobertura.spec.tsx`.

## Tasks & Acceptance

**Execution:**
- [ ] Etapa 1 (compartilhados) `detalhes-recolhiveis.tsx` -- accordion no padrão do app -- um lugar só
- [ ] Etapa 1 `licitacoes-em-andamento-section.tsx` -- extrair bloco de metadados e cartões de valor do modal -- reuso na licitação do TCE
- [ ] Etapa 1 hero de dois valores (componente compartilhado entre `/licitacoes` e `/emendas`) -- `p.eyebrow`, `stat-value-lg`, `caption`
- [ ] Etapa 2 `/licitacoes` sem provedor -- hero "Licitações declaradas" e "Valor pago nos contratos", licitações antes de contratos, tabelas sem scroll horizontal, modal do padrão, vigência dos contratos
- [ ] Etapa 2 `/emendas` -- redirect nas cidades com provedor, filtro por ano do pagamento, hero abreviado, tabelas e accordion no padrão
- [ ] Etapa 2 db/dbt -- função da emenda no mart; seed de área por unidade gestora; testes de paridade e `accepted_values`
- [ ] Etapa 3 home -- barra do mínimo de saúde sem farmácia; "O que este portal cobre" em uma coluna; emendas em `CollapsibleSection`; posição no estado na Educação
- [ ] Etapa 3 Radar -- mensagem neutra sem dados do portal municipal
- [ ] Etapa 4 `/saude` -- hero sem as duas perguntas, omissão de seções sem dado, "Para fiscalizar" (licitações do TCE e emendas por função), "Quem recebe..." (Questão 4), "De onde vêm estes dados" sem portal da prefeitura
- [ ] Etapa 4 `/educacao` -- omitir "Quanto do que a Prefeitura reservou...", "Para fiscalizar" com TCE e emendas
- [ ] Final -- `llms.txt`/`llms-full.txt`, glossário, `editor-cidadao` sobre textos novos, testes por etapa; um commit por etapa (Regra 19)

**Acceptance Criteria:**
- Given `itaperuna-rj`, when abro `/licitacoes`, then o hero mostra os dois valores em destaque, licitações vêm antes de contratos e a página não rola na horizontal em 375px e 1280px.
- Given cidade com provedor, when abro `/emendas`, then sou redirecionado para a home; given sem provedor, then filtro por ano do pagamento e hero com valores abreviados.
- Given cidade sem provedor, when abro `/saude` ou `/educacao`, then nenhuma seção vazia nem "portal da Prefeitura" aparecem.
- Given portal sem dados municipais, when abro o Radar, then vejo "Ainda não analisamos esta cidade" e nunca "Plena Conformidade".
- Given qualquer cidade, then não há literal de tenant, UF ou ano nos diffs (Regra 23).

## Implementation Notes

- **Função da emenda (premissa da spec corrigida):** `stg_emendas_federais__emendas` não existe nesta branch; a função não era coletada. Mapeadas `Código Função` e `Nome Função` no extrator, loader (com `ADD COLUMN IF NOT EXISTS`), `_sources.yml`, staging e mart. Emenda Múltipla ou com mais de uma função fica sem função ("outras").
- **Área da licitação por unidade gestora:** seed `seed_unidade_gestora_area` (padrões `FUNDO MUN SAUDE%` e `FUNDO MUN EDUCACAO%`). Limite aceito: cidade nova com outros nomes de unidade (ex.: "FMS") cai em "outras"; ao incluir cidade, conferir os nomes e completar o seed.
- **Mudança pedida pelo Julio depois da etapa 3 (card de emendas):** a seção recolhida de emendas no fim da home foi trocada por um card no padrão de Saúde/Obras/Educação (`area: "emendas"`, âncora `#emendas-federais`, "Ver detalhes" para `/emendas` com o ano ativo, "Compartilhar"). `/emendas` agora existe para qualquer cidade com emendas federais carregadas; sem nenhuma, redireciona para a home simples. A "Posição no estado" da Educação virou linha de texto simples abaixo do Ideb (`rankingFraseEstado`), sem painel nem eyebrow.
- **Caixa do Tesouro na home sem provedor (pedido do Julio):** seção própria `#caixa-bancos` com `SaldoCaixaResumoCard` reaproveitado (sem "Pago no ano até agora"; `detailUrl` ficou opcional e sem ele os links para `/orcamento`, que é neutra nesse modo, não aparecem). A consulta do SICONFI ganhou `.catch` só no modo sem provedor; sem dado ou em falha a seção some. Fica antes de "O que este portal cobre".
- **Autor da emenda exibido (decisão do Julio, 2026-11-21, revertendo a regra "nunca trazer o nome" do mesmo dia):** o nome do parlamentar é dado público do mandato (LAI) e o fluxo antigo de emendas municipais e estaduais já o exibe; risco aceito sem parecer humano. Só o nome (`nome_autor` no raw, `nome_autor_emenda` no staging e no mart), por emenda; "Sem informação" fica sem autor ("Autor não informado") e emenda com mais de um autor mostra todos os nomes, separados por "; "; sem código de autor, relator nem autor no favorecido. Tela: coluna "Autor da emenda" na tabela, na busca, no detalhe expansível e no mobile; rótulo deixa claro que não é quem recebeu. Guardas invertidas: `test_emendas_federais_autor.py` e `emendas-federais-autor.spec.ts`. Li os textos livres (`detalhamento_objeto`/`objeto_plano`): nenhum cita parlamentar pelo nome. Sobras locais com autor (`raw_emendas_federais.emendas`, `pagamentos_favorecido`, `stg_emendas_federais__emendas`, `fct_emendas_conferencia`) ficam para o Julio limpar e nenhum código as lê.
- **Finalidade da emenda (pedido do Julio):** a CGU traz subfunção, programa e ação no arquivo principal; carregados de ponta a ponta e mostrados como coluna "Finalidade" (a ação) e, no detalhe, programa e subfunção, com a nota "a União registra; o site não confere o gasto". Convênios e parcerias (objeto) ficam como seguimento.
- **Convênios e parcerias (pedido do Julio):** objeto, quem recebe, período e valor combinado no detalhe da emenda; só convênios e parcerias, sem as metas do plano de trabalho. O valor combinado não é o recebido. Mart `fct_emendas_federais_instrumento`.
- **Emendas sem modal:** "Detalhes da emenda" foi removido; autor, ano, pago, objeto do plano e quem recebeu (PJ, com total) moram no detalhe expansível da linha, no desktop e no mobile. Rótulo do bloco: "Quem recebeu desta emenda" (são empresas e entidades da emenda, não a Prefeitura). Valores do detalhe em `dd` nu, alinhados à esquerda, sem `numeric` (que alinha à direita).
- **Data da fonte legível:** o aviso de conferência do db usa dd/mm/aaaa; a data do arquivo da CGU aparece na legenda de `/emendas`, na lista de emendas por área e no card da home ("Dados de dd/mm/aaaa"). Mês do pagamento segue mm/aaaa; "Posição: mês/ano" do caixa já era legível.
- **/saude e /educacao sem portal municipal:** `FiscalizacaoFederalArea` compartilhado; "Quem recebeu das emendas federais da saúde" só PJ, com a ressalva de que não é o total pago pela saúde (jurista-fiscal: atribuir a fonte e dizer que a área das licitações é inferida pelo nome da unidade).

## Design Notes

Divisão sugerida (um commit por etapa, validação própria): 1 compartilhados (accordion, modal, hero) → 2 `/licitacoes` e `/emendas` + dbt → 3 home e Radar → 4 `/saude` e `/educacao`. A etapa 2 depende da rodada local de dbt (Questões 2 e 3). EXPERIENCE pede um `stat-value-lg` por página; exceção registrada no hero de dois valores, já usada em Porciúncula.

## Verification

**Commands:**
- `make test/ts` e `pnpm typecheck` -- passam a cada etapa
- `make check` e `make test` -- passam quando houver mudança em dbt
- `pnpm biome check` -- sem erros nos arquivos tocados

**Manual checks (if no CLI):**
- App local na porta 3001: `itaperuna-rj` (home, Radar, `/saude`, `/educacao`, `/licitacoes`, `/emendas`) e uma cidade com provedor (redirect de `/emendas`, home com emendas).

## Riscos aceitos

1. Nome do parlamentar exibido: decisão do Julio em 2026-11-21, sem parecer humano.
2. O filtro de CPF do convenente depende do formato da fonte (CPF completo ou mascarado `***.123.456-**`).
3. Objeto de convênio e parceria é texto livre protegido por regex, não por parecer.
4. A finalidade é o registro orçamentário da União e não prova o gasto.
5. Pendência de ambiente: o banco de teste do db precisa de reconstrução de schema (`make db/test/build`, rodado pelo Julio) antes de `pnpm test` em `packages/db`.
