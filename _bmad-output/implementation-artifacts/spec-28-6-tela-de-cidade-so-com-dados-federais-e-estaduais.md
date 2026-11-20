---
title: 'Tela de cidade só com dados federais e estaduais'
type: 'feature'
created: '2026-11-20'
status: 'ready-for-dev'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-28-context.md'
  - '{project-root}/DESIGN.md'
  - '{project-root}/EXPERIENCE.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** o piloto (`itaperuna-rj`, sem portal municipal) já tem dados das Stories 28.2 a 28.5, mas nada disso chega ao cidadão: `getCoberturaPorSecao`, `getContratosLicitacoesTce` e `getEmendasFederais` não são chamadas por `apps/web`. A home e as seções foram feitas para cidade com portal municipal; sem ele mostrariam cards vazios e deixariam a lacuna parecer escondida pela Prefeitura.

**Approach:** a camada de dados calcula o perfil da cidade (só federal/estadual ou não, lacunas por seção, texto de cada seção); a home mostra uma faixa curta, tira da dobra o que não tem dado, leva a lacuna para um bloco "O que este portal cobre" fora da dobra e ganha as seções de contratos/licitações do TCE-RJ e de emendas federais, com os rótulos e avisos que as Stories 28.4 e 28.5 já entregam prontos. A tela só renderiza.

## Boundaries & Constraints

**Always:** cálculo só em `@transparencia/db` (Regra 2); nenhum literal de município, UF ou ano (Regra 23: "Itaperuna" não entra no código, o intervalo vem do dado); `portal_slug` em todo join e agrupamento; ler `DESIGN.md` e `EXPERIENCE.md` e usar os componentes de `packages/ui` (`AlertBox`, `Badge`, `SectionHeader`, `CollapsibleSection`), elemento nu primeiro (Regra 25); estado "vazio" segue `EXPERIENCE.md` (rótulo, "—" e `caption` com a causa) só dentro de seção que o cidadão abriu; código técnico novo em inglês, domínio fiscal em português, DTO em `camelCase`, códigos em snake_case (Regras 9, 10, 18, 26); pergunta do cidadão antes do dado (Regra 27); dado declarado, estimado ou parcial diz que é; texto da UI sem jargão e sem acusação; link oficial para toda lei citada (Regra 20); `llms.txt` e `llms-full.txt` atualizados (Regra 12); só banco local do Docker (Regra 15).

**Never:** "Merece atenção" para farmácia `sem_envio_base_federal`; citar obrigatoriedade, lei ou "descumpre" sobre farmácia; somar pago do principal com recebido, TCE-RJ com PNCP ou emenda federal com estadual; tratar "recebido" como "gasto"; exibir pessoa física como favorecida (nome e CNPJ de PJ, inclusive empresário individual, podem aparecer); acusar a Prefeitura por seção vazia; hard-code de lista de cidades; alterar `calcularSituacaoHome`, o enum `StatusConformidadeFarmacia` ou o mart da farmácia; mexer nos portais com provedor municipal além de não regredirem; implementar a Story 28.7; commitar.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Cidade só federal/estadual | `portal_municipal` sem entrega | faixa no topo; só cards da dobra com dado; bloco "O que este portal cobre" fora da dobra | consulta de cobertura falha: sem faixa nem bloco, home segue (`.catch`) |
| Card da dobra sem dado | saúde, obras ou educação `indisponivel`/`sem_dado` | card some; vira linha no bloco de cobertura | N/A |
| Farmácia `sem_envio_base_federal` | coleta ok, sem posição | sai da dobra; linha "O estoque de medicamentos desta cidade não aparece na base nacional" fora da dobra; `/farmacia` explica | nunca "Merece atenção" |
| Página esparsa | mais da metade das seções da dobra vazias | sem campo nem limiar (D-1): a faixa fica e os blocos vazios nunca aparecem; só o bloco de cobertura os lista | N/A |
| Cidade com portal municipal | `portal_municipal` entregando | sem faixa; home como hoje | N/A |
| Contratos TCE com selo | 1 contrato marcado (ex.: 93,6 mi de 186,6 mi pagos) | total com e sem os "valor a conferir", selo e nota neutros; completude como estimativa | N/A |
| Emendas federais | `conferenciaMunicipal = nao_disponivel` | rótulos prontos do DTO; `avisoConferencia`; pago e recebido em blocos separados | N/A |

</frozen-after-approval>

## Decisões (Julio, 2026-11-20)

**Aprovadas:** D1 a D7 conforme a recomendação de cada uma, com dois ajustes: (D3) o critério de "só federal e estadual" olha o nível do `portal_municipal` dentro de `niveisFontes` (no piloto, receitas e despesas estão `parcial` porque a `siconfi_msc` entrega e o `portal_municipal` não, então o nível da seção não serve); (D5) os revisores `editor-cidadao` e `jurista-fiscal` rodam na implementação, sobre os textos finais. A divisão em 28.6a, 28.6b e 28.6c foi aceita; esta spec detalha a 28.6a.

Enviadas ao orquestrador em 2026-11-20. A spec não sai de `draft` até serem respondidas.

**D1. Dividir a story?** Opções: (a) uma story só (um PR grande: dados, faixa, três seções); (b) três partes (recomendada). **Dado:** a 28.6 mexe pela primeira vez em `apps/web` e `packages/ui` e hoje o repositório tem zero chamadas aos três DTOs; a spec passa de 1600 tokens. **Recomendação:** (b), nesta ordem: **28.6a** perfil da cidade, faixa, dobra, bloco de cobertura e farmácia fora da dobra (estabelece o padrão visual e destrava o piloto com o que já existe: SIOPS, SIOPE, CNES, obras); **28.6b** seção de contratos e licitações do TCE-RJ; **28.6c** emendas federais e mart por favorecido. A e B/C não se bloqueiam depois que o contrato de dados de A existe; C é a mais arriscada (jurista-fiscal) e fica por último. Esta spec detalha a 28.6a; 28.6b e 28.6c viram specs próprias se a divisão for aceita.

**D2. Limiar do "estranho" e o que fazer quando ocorre.** Medida (calculada no `@transparencia/db`): seções da dobra vazias ÷ seções da dobra, com "mais da metade" (`>50%`). **Dado:** a dobra tem 3 cards (saúde, obras, educação); em Itaperuna (verificação de 2026-11-18) SIOPE, SIOPS, CNES e 76 obras existem, então 0 de 3 vazias: o critério não dispara no piloto, só em cidade futura. Com 3 cards, "mais da metade" = 2 vazios; "metade ou mais" também é 2 (arredonda igual); não há como confirmar o limiar sem uma segunda cidade. Opções de ação: (a) só sinalizar (`paginaEsparsa`) e registrar evento de telemetria, sem mudar a tela; (b) manter a faixa e esconder os blocos vazios, mostrando só o bloco de cobertura; (c) esconder a faixa. **Recomendação:** limiar `>50%` como na epic, ação (b), medida congelada em constante nomeada e coberta por teste, a confirmar pelo Julio quando houver a 2ª cidade. A faixa nunca some, porque é ela que diz que a lacuna não é esconderijo.

**D3. Como saber que a cidade é "só federal/estadual".** Opções: (a) derivar de `getCoberturaPorSecao` (`portal_municipal` sem nível `completa`/`parcial`/`defasada` em receitas e despesas); (b) campo novo no cadastro do portal. **Dado:** o seed `seed_cobertura_secoes.csv` já traz `portal_municipal` em receitas e despesas e `aplica_a = portal_sem_provedor_municipal` em `tce_estadual`; um portal sem provedor tem `provider` vazio (28.1). **Recomendação:** (a), sem campo novo; o critério fica em uma função do `@transparencia/db`. Conferir no banco local, na implementação, que o piloto cai nele.

**D4. Receitas e despesas da home sem portal municipal.** Dado: o seed liga `siconfi_msc` a receitas e despesas, e a home hoje lê o mart municipal. Opções: (a) esconder os blocos "dinheiro que entra", "pago" e atalhos que dependem do portal municipal e listá-los no bloco de cobertura; (b) alimentar com Siconfi (escopo novo). **Recomendação:** (a) nesta story; (b) fica para quando houver pergunta do cidadão e régua definidas.

**D5. Texto da faixa, das descrições e dos selos.** Passam pelo `editor-cidadao` e pelo `jurista-fiscal` antes de ir para a tela (texto novo, Regra 27). Rascunho para revisão: "Os dados desta cidade vêm de órgãos federais e estaduais. O portal da Prefeitura ainda não está integrado, por isso algumas áreas aparecem em "O que este portal cobre"." Nenhum texto afirma que a Prefeitura deixou de publicar.

**D6. Mart por favorecido das emendas (28.6c).** D4 da 28.5: entes municipais em destaque, PJ atrás de "Ver detalhes", pessoa física fora. **Dado:** parecer do jurista-fiscal já autoriza nome e CNPJ de PJ, inclusive empresário individual. **Recomendação:** o mart (`fct_emendas_federais_favorecido`) nasce na 28.6c, sem pessoa física no grão e com `portal_slug` na chave; a decisão de PJ individual segue o parecer, sem novo parecer.

**D7. Total de contratos com e sem "valor a conferir" (28.6b).** Opções: (a) mostrar os dois totais lado a lado com o selo; (b) só o total com selo. **Dado:** em 2021 um contrato marcado responde por R$ 93,6 mi de R$ 186,6 mi pagos. **Recomendação:** (a), os dois totais, "sem os valores a conferir" calculado no `@transparencia/db` (hoje o DTO só traz `quantidadeValorAConferir`, não o valor excluído: acrescentar `pagoContratoSemConferir`); texto sem tom de acusação e completude marcada como estimativa.

## Code Map

- `packages/db/src/queries/cobertura-secao.ts` -- `getCoberturaPorSecao` (28.2): nível, `fontesTotal/Entregues`, `niveisFontes`, `motivo`, `descricao`; fonte do perfil e do bloco de cobertura. Não alterar o contrato; criar `perfil-cidade.ts` ao lado com `montarPerfilCidade` (linha de lacuna por seção, texto da farmácia) e `portalSemProvedorMunicipal`.
- `packages/db/src/queries/farmacia.ts` -- `getResumoFarmaciaSus` devolve `indisponivel` sem linha; `sem_envio_base_federal` vem da cobertura, não do enum. Hoje `view-model.tsx:581` usa `?? "indisponivel"`.
- `packages/db/src/queries/situacao-home.ts` -- `calcularSituacaoHome` e `ESTADOS_SITUACAO_AREA` (`sem_dado`, `indisponivel` já escondem card). Não alterar; o perfil lê o resultado.
- `apps/web/app/[portalSlug]/loader.ts:244-280` -- padrão `.catch` isolando cada consulta; incluir `getPerfilCidade` com `.catch(() => null)`. `page.tsx` -- compõe `AberturaHome`, `SituacaoCidadeSection`, `DinheiroQueEntraSection`, `DinheiroPublicoSection`, `OrcamentoPagoSection`, `MaisDetalhesSection`.
- `apps/web/app/[portalSlug]/view-model.tsx:240,459` -- `buildVisaoGeralViewModel` e `detailShortcuts`; só repassa o perfil, sem calcular.
- `apps/web/components/situacao-cidade-section.tsx:337,478` e `lib/situacao-cidade.ts` -- `buildSituacaoCidadeCards`; `SituacaoCidadeSection` já retorna `null` sem cards. `ExtrasSaude` (linha ~256) trata `apagao`/`conforme` e devolve `null` no resto; a linha de farmácia sem base entra fora da dobra, não aqui.
- `packages/ui/src/components/` -- `alert-box.tsx` (info para a faixa), `badge.tsx`, `section-header.tsx`, `collapsible-section.tsx`; reusar, sem criar componente de faixa na mão (Regra 24).
- `packages/db/src/queries/contratos-licitacoes-tce.ts` e `emendas-federais.ts` -- DTOs prontos (28.4 e 28.5; 28.6b e 28.6c); `apps/web/app/[portalSlug]/licitacoes/` e `contratos/` (redireciona permanentemente para licitações) -- onde a seção de contratos/licitações do TCE se encaixa; `components/emendas-estaduais-bloco.tsx` é o molde do bloco de emendas.
- `apps/web/public/llms.txt`, `llms-full.txt` -- atualizar. Testes-molde: `apps/web/app/[portalSlug]/page.spec.tsx`, `view-model.spec.ts`, `loader.spec.ts`, `lib/situacao-cidade.spec.ts`, `packages/db/src/queries/__tests__/cobertura-secao.spec.ts`.

## Tasks & Acceptance

**Execution (28.6a):**
- [ ] `packages/db/src/queries/perfil-cidade.ts`, `index.ts` -- `portalSemProvedorMunicipal`, `montarPerfilCidade` (linhas de lacuna com `descricao` e nível, linha da farmácia fora da base nacional) -- camada burra
- [ ] `packages/db/src/queries/__tests__/perfil-cidade.spec.ts` -- cidade só federal, com portal, farmácia sem envio, falha isolada
- [ ] `apps/web/app/[portalSlug]/loader.ts`, `view-model.tsx` -- carregar o perfil com `.catch` e repassar -- sem cálculo na tela
- [ ] `apps/web/components/faixa-cobertura.tsx`, `bloco-cobertura.tsx`, `page.tsx` -- faixa (`AlertBox` info) no topo; bloco "O que este portal cobre" fora da dobra, antes de "Mais detalhes"; atalhos que dependem do portal municipal saem (D4)
- [ ] `apps/web/app/[portalSlug]/page.spec.tsx`, `view-model.spec.ts` -- faixa, card sumido, farmácia fora da dobra, sem "Merece atenção"
- [ ] `apps/web/public/llms.txt`, `llms-full.txt` -- registrar a faixa, o bloco e o significado dos níveis

**Acceptance Criteria:**
- Given um portal sem entrega do `portal_municipal`, when a home abre, then a faixa aparece, nenhum card da dobra vem vazio e cada lacuna é uma linha com o que a seção cobre.
- Given farmácia `sem_envio_base_federal`, when a home abre, then não há "Merece atenção", nem obrigatoriedade, e `/farmacia` explica o que a base cobre.
- Given um portal com portal municipal entregando, when a home abre, then nada muda.
- Given outro estado e histórico de 2017 a 2027, when a tela renderiza, then nenhum literal de município, UF ou ano aparece no código (checklist da Regra 23).
- `make test/ts` e `pnpm typecheck` passam.

## Implementation Notes

## Spec Change Log

## Review Triage Log

## Design Notes

Escopo das Partes B e C (a detalhar em specs próprias, D1): **28.6b** seção de contratos e licitações do TCE-RJ sobre `getContratosLicitacoesTce` (declarado pelo município, completude como estimativa, totais com e sem o valor a conferir, selo e nota neutros); **28.6c** emendas federais sobre `getEmendasFederais` (rótulos prontos, `avisoConferencia`, `notaConciliacao`, pago e recebido nunca somados, "recebido" não é "gasto") e o mart por favorecido (entes municipais em destaque, PJ atrás de "Ver detalhes", pessoa física fora).

## Verification

**Commands:**
- `make test/ts` e `pnpm typecheck` -- expected: passam
- `make test` e `make check` -- só se a parte tocar dbt/SQL (28.6c)

## Decisões da revisão da 28.6a (Julio, 2026-11-20)

1. **D-1:** remover `paginaEsparsa` e `LIMIAR_PAGINA_ESPARSA` (código morto): o critério do John fica atendido por desenho, porque a faixa nunca some e os blocos vazios nunca aparecem; ajustar spec e `epics.md`. Se a segunda cidade pedir outra ação, o campo volta.
2. **D-2:** um predicado único de "fora da base nacional": `sem_envio_base_federal` e `sem_dado_na_fonte` contam como fora da base, com o mesmo texto na `/farmacia` e no bloco da home.
3. **Modo só federal e estadual:** só quando o portal não tem provedor municipal; portal com provedor e sem entidades volta a dar 404.
4. **Patches P-1 a P-7 e miudezas:** `indisponivel` não vira "a fonte não traz dados" (vira `fonte_indisponivel`) e não se emite lacuna sem descrição; faixa só linka `#cobertura` quando o bloco existe; testes de `notFound()` com lista vazia em despesas, receitas, orçamento, licitações e pessoal e com a cobertura real do piloto; perfil nulo em portal sem provedor esconde os blocos municipais; `getExecucaoAnoAnterior` e `getPosicaoFiscalDetalhesMetrics` só com entidades; rótulos tipados com fallback legível e ordenação pelo rótulo exibido; texto do bloco para receitas e despesas "só parte dos dados" diz que o portal da Prefeitura ainda não está incluído; helpers de infraestrutura em inglês (Regra 26); remover `_portalSlug` não usado; registrar erro no `.catch` do loader da farmácia. `CHANGELOG.md` fica para o fechamento da epic.
5. **Farmácia:** quando a cidade está fora da base nacional, a `/farmacia` esconde a seção "Quem pode retirar remédio na Farmácia SUS?" e o subtítulo de consulta, e mostra só o aviso (texto passa pelo `editor-cidadao`).

## Decisões do re-review da 28.6a (Julio, 2026-11-20)

1. **R-1:** o modo "sem provedor municipal" é decidido pelo cadastro do portal (`portalConfig`), não pela consulta de cobertura; falha passageira da cobertura não derruba a cidade com 404: renderiza os blocos federais com a faixa e sem o bloco de lacunas, registra o erro no PostHog e não cacheia o erro; portal inexistente continua 404.
2. **Selo da farmácia:** a lacuna da farmácia fora da base nacional é emitida com o nível `sem_envio_base_federal` (selo "Fora da base nacional"), com uma única fonte de verdade para o texto.
3. **Patches:** remover a ordenação redundante em `montarPerfilCidade` (o bloco ordena pelo rótulo); confirmar `role` e aria do `AlertBox` da faixa em `packages/ui`; teste do caso de falha da cobertura.
