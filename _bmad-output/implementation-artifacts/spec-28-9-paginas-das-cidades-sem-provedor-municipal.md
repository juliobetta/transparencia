---
title: 'Páginas das cidades sem provedor municipal (administrativo vazio e "Como atualizamos")'
type: 'feature'
created: '2026-11-22'
status: 'review'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-28-context.md'
  - '{project-root}/_bmad-output/implementation-artifacts/spec-28-8-ajustes-da-revisao-da-epic-28.md'
  - '{project-root}/_bmad-output/implementation-artifacts/diretriz-design-28-8.md'
  - '{project-root}/DESIGN.md'
  - '{project-root}/EXPERIENCE.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** em `itaperuna-rj` (sem provedor municipal) as páginas administrativas do menu (Receitas, Execução Orçamentária, Despesas, Pessoal) mostram só "Esta seção ainda não está disponível", mesmo havendo dado federal (SICONFI) que responde parte da pergunta do cidadão; e "Como atualizamos" diz "Ainda não disponível" para fontes já carregadas.

**Approach:** uma story em três etapas: (1) mostrar nas páginas o que o SICONFI já sustenta (caixa, limites da LRF, previdência) e um gancho de LRF na home; (2) levantar e classificar toda página/seção vazia, e nas que só vêm do portal da cidade avisar que estamos trabalhando nisso, com forma de aviso decidida pelo Julio; (3) corrigir na origem (mart de coleta) o "Ainda não disponível" de "Como atualizamos".

## Boundaries & Constraints

**Always:** Regras 9, 10, 12, 19, 23 (sem literal de tenant, UF ou ano), 25, 27 (pergunta do cidadão primeiro; dado derivado diz que é). Regra e dado em `@transparencia/db`/dbt; UI só renderiza. Reaproveitar componentes (`SaldoCaixaResumoCard`, `CollapsibleSection`, `AlertBox`). Textos novos passam por `editor-cidadao`; limites legais por `contador-publico`/`jurista-fiscal`. Seletor de ano é o do sidebar/header. `cidadeSemProvedorMunicipal` segue como critério.

**Never:** rodar extração, carga ou dbt fora do banco local (Regra 15); push; link para página neutra; afirmar "sem alertas"/"em dia" sem dado; inventar dívida (RGF anexo de dívida não está no mart); coletar e-mail antes da decisão 2 abaixo; maquiar só o texto de "Como atualizamos".

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| `/orcamento` sem provedor | caixa do SICONFI no ano | `SaldoCaixaResumoCard` ("Dinheiro em caixa e nos bancos"), sem links para página neutra | consulta falha ou sem dado: `.catch`, cai no aviso de seção |
| `/pessoal` sem provedor | RGF do SICONFI | limite da LRF para gasto com pessoal, dizendo que é o número oficial do RGF | sem RGF no ano: aviso de seção |
| `/previdencia` sem provedor | `previdencia.habilitado` falso | só seções do SICONFI se houver dado | sem dado: aviso de seção |
| Seção só do portal da cidade | `receitas`, `despesas` sem dado federal exibível | aviso "estamos trabalhando para baixar estes dados" + forma de ser avisado (decisão 2) | N/A |
| Fonte carregada sem período | coleta com sucesso e linhas > 0, período nulo | "Como atualizamos" mostra a data da última busca e "período não informado pela fonte", nunca "Ainda não disponível" | N/A |
| Fonte nunca coletada | sem registro de coleta | "Ainda não disponível" permanece | N/A |

</frozen-after-approval>

## Decisões do Julio (2026-11-22, após análise da Mary)

1. Aviso "avise-me quando chegar": opção (a), reaproveitar a newsletter por portal (double opt-in) com finalidade adicional "avisar quando esta cidade ganhar dados do portal"; ajustar `/privacidade`; disparo manual. Risco LGPD baixo, aceito sem parecer humano.
2. Destino por página: Orçamento = caixa do SICONFI (esconder o resto); Pessoal = só RGF (limite e RCL), sem folha; Previdência e Caprem = corrigir a flag e exibir o RPPS pelo caixa do SICONFI (CADPREV e atuarial ocultos ou com aviso; nunca afirmar "sem fundo próprio"); Receitas e Despesas = aviso "só vem do portal da cidade" com o item 1 (a MSC patrimonial não dá receita nem despesa por natureza). Não ocultar do menu. Corrigir `seed_cobertura_secoes` para não prometer cobertura que a tela não entrega.
3. Gancho da LRF na home: card próprio em toda cidade com RGF ("A Prefeitura respeita o limite de gasto com pessoal?"); posição e título pela Sally; texto diz que é o número oficial do RGF.
4. Dívida: só pessoal nesta story (o RGF carregado tem apenas DespesaComPessoalTotal e RCL ajustada); descrição da fonte `siconfi_rgf` no seed passa a "gasto com pessoal"; dívida vira story futura.
5. `saude_producao`: a última coleta com 0 linhas não significa "sem dado" (o mart tem linhas de 2025 e 2026 para itaperuna-rj). "Como atualizamos" deve usar a existência de dado no mart, não só a última coleta.
6. Incluído nesta story (confirmado): a flag `previdencia.habilitado` (`packages/db/src/queries/metadata.ts:141`) está falsa em itaperuna-rj só por não haver portal, e a tela diz "Este município não tem fundo próprio", o que é factualmente errado (o caixa do SICONFI mostra o RPPS com R$ 50,1 mi em 09/2026).

## Open Questions (resolvidas acima)

1. **Aviso "avise-me quando chegar" (A.5).** Existe newsletter por portal com double opt-in (`/api/newsletter/subscribe`, Resend, `/privacidade`: só e-mail, finalidade boletim). Opções: (a) reaproveitar a inscrição existente com finalidade adicional ("avisar quando esta seção chegar"; exige ajustar texto de privacidade e o disparo manual do aviso; recomendado, custo baixo, LGPD já tratada); (b) link externo (formulário/WhatsApp; sem armazenar dado nosso, mas sem controle nem medição); (c) só texto "estamos trabalhando", sem aviso (zero LGPD, sem retorno ao cidadão).
2. **Destino de cada página (A.4).** Para Receitas e Despesas o SICONFI MSC está no seed de cobertura, mas não há tela que o consuma. Opções por página: (a) exibir o que o SICONFI dá (novo conteúdo, maior custo); (b) aviso "só vem do portal da cidade" com a decisão 1; (c) ocultar do menu da cidade sem provedor. Julio decide por página: Receitas, Despesas, Pessoal (folha), Execução Orçamentária (detalhe), Previdência/Caprem, Licitações (já resolvida na 28.6b).
3. **Gancho da LRF na home (A.2).** Opções: (a) card próprio "A Prefeitura respeita o limite de gasto com pessoal?" na home de qualquer cidade com RGF (um só padrão; recomendado); (b) só nas cidades sem provedor; (c) dentro do card de Saúde/Educação existente. Posição e título: Sally.
4. **Dívida na LRF.** O mart `fct_pessoal_rgf_metricas` só tem despesa de pessoal. Opções: (a) story só com pessoal e dívida em seguimento (recomendado); (b) ampliar o extrator/staging do RGF para o anexo de dívida (dbt, rodada local do Julio).
5. **Conferir a carga em produção.** Local, `fct_coletas_por_fonte` de `itaperuna-rj` mostra `saude_producao` com 0 linhas coletadas, mas o pedido diz que atendimentos e internações aparecem no app. Julio confirma em qual ambiente apareceu antes de tratar essa fonte como "carregada".

## Code Map

- `elt/transform/models/marts/fct_coletas_por_fonte.sql:48-86` -- `periodos_candidatos` só cobre `siconfi_msc`, `siconfi_rgf` e `farmacia_sus`; `siops`, `siope`, `saude_rede`, `saude_producao`, `emendas_federais`, `obrasgov`, `pncp`, `tce_estadual` ficam com `periodo_mais_recente_fim` nulo. **Causa** do "Ainda não disponível" (local: essas fontes têm coleta com sucesso e linhas). Acrescentar candidato por fonte a partir do mart de cada uma (coluna de período a confirmar em cada mart; nunca presumir) e teste dbt `not_null` condicional; `defasagem_publicacao_dias` só onde houver régua.
- `apps/web/lib/frescor-fontes.ts:138-175`, `app/[portalSlug]/como-atualizamos/{page.tsx:116,view-model.ts}` -- `dadosAte` nulo vira "Ainda não disponível"; trocar por texto que diferencia "nunca coletada" de "coletada, período não informado".
- `elt/transform/seeds/seed_fontes_coleta.csv` -- `inep_*` e `emendas_estaduais` são `nao_monitorado` (comportamento atual, manter); `portal_municipal` fica `sem_registro` em cidade sem provedor e deveria sair da lista/cobertura (`aplica_a`).
- `elt/transform/seeds/seed_cobertura_secoes.csv` -- `receitas`/`despesas` contam `portal_municipal` como fonte; em cidade sem provedor a seção sai "parcial" por uma fonte não aplicável (ver `fct_cobertura_secao.sql:98-100`, que só filtra por `aplica_a`). Avaliar `aplica_a` para `portal_municipal`.
- `apps/web/components/secao-indisponivel.tsx` -- helper e tela neutra usados em `despesas`, `receitas`, `orcamento`, `pessoal` (`page.tsx`); ponto de troca por conteúdo parcial + aviso. `licitacoes`/`emendas` já tratam o modo sem provedor.
- `apps/web/app/[portalSlug]/orcamento/{page.tsx:44,loader.ts:147-148}` -- `getSiconfiPosicaoFinanceira`/`getSiconfiEvolucaoMensal` já carregados; `SaldoCaixaResumoCard` com `detailUrl` opcional (28.8, home `#caixa-bancos`).
- `apps/web/app/[portalSlug]/pessoal/{page.tsx:53,loader.ts}` e `packages/db/src/queries/pessoal-metrics.ts:199-225` -- LRF vem de `fct_pessoal_rgf_metricas` + `getLimitesLrfPessoalPorAno`; hoje acoplado à folha do portal (`getFolhaVsServicosMetrics`): extrair função só-RGF no db.
- `apps/web/app/[portalSlug]/previdencia/{page.tsx:36,85,loader.ts:69}` -- `habilitado` falso em `itaperuna-rj`; `getSiconfiPosicaoFinanceira` e `saldo-caixa-entidades-section.tsx` já usam SICONFI. `caprem` e `previdencia` sem guarda de "sem provedor".
- `packages/ui/src/utils/nav.ts` e `packages/ui/src/components/sidebar.tsx:445-466` -- menu "Administrativo" lista Receitas, Orçamento, Despesas, Licitações, Pessoal para todos; `Emendas` só sem provedor (molde para ocultar/ajustar por decisão 2).
- `apps/web/app/[portalSlug]/{page,view-model,loader}.tsx` -- home; gancho da LRF (decisão 3) no modo `somenteFederalEstadual` (`view-model.tsx:489`).
- `apps/web/app/api/newsletter/{subscribe,confirm,unsubscribe}`, `lib/resend.ts`, `app/privacidade/page.tsx` -- mecanismo existente da decisão 1(a).
- Não alterar: `fct_saldo_caixa_siconfi`, `fct_pessoal_rgf_metricas` (dados já carregados), regras de `cidadeSemProvedorMunicipal`.

## Tasks & Acceptance

**Execution:**
- [x] Etapa 1 `packages/db/src/queries/pessoal-metrics.ts` -- função só-RGF (limite de pessoal por ano) independente da folha -- LRF sem portal municipal
- [x] Etapa 1 `orcamento/page.tsx` + `pessoal/page.tsx` + `previdencia` -- conteúdo SICONFI no lugar da tela neutra, com `.catch` -- pergunta do cidadão primeiro
- [x] Etapa 1 home (`page.tsx`, `view-model.tsx`) -- gancho da LRF conforme decisão 3 -- cidade com e sem provedor
- [x] Etapa 2 `docs`/spec Implementation Notes -- tabela de classificação de todas as páginas e seções vazias ("fonte federal ou estadual" / "só do portal da cidade") -- insumo da decisão 2
- [x] Etapa 2 `secao-indisponivel.tsx` + sidebar -- aviso de "estamos trabalhando" e forma de ser avisado (decisão 1) nas seções só do portal -- Sally define o layout
- [x] Etapa 3 `fct_coletas_por_fonte.sql` (+ seed/testes dbt) -- período publicado por fonte e `portal_municipal` não aplicável em cidade sem provedor -- origem do status
- [x] Etapa 3 `frescor-fontes.ts`, `como-atualizamos` -- texto "coletada, período não informado" distinto de "nunca coletada" -- sem dado derivado como medido
- [x] Final -- `llms.txt`/`llms-full.txt` (Regra 12), glossário, testes por etapa (`make test/ts`, `pnpm typecheck`, `make check`/`make test` com dbt), um commit por etapa (Regra 19)

**Acceptance Criteria:**
- Given `itaperuna-rj`, when abro `/orcamento`, then vejo "Dinheiro em caixa e nos bancos" sem links para página neutra.
- Given `itaperuna-rj`, when abro `/pessoal`, then vejo o limite da LRF de gasto com pessoal com a data e a fonte do RGF.
- Given cidade com e sem provedor e RGF carregado, when abro a home, then vejo o gancho da LRF.
- Given seção que só vem do portal da cidade, when abro a página, then leio que estamos trabalhando nisso e a forma de ser avisado decidida.
- Given `itaperuna-rj`, when abro "Como atualizamos", then nenhuma fonte coletada com sucesso diz "Ainda não disponível".
- Given qualquer cidade, then não há literal de tenant, UF ou ano nos diffs (Regra 23).

## Implementation Notes

**Classificação das páginas e seções em cidade sem provedor municipal**

| Página / seção | Fonte | Tratamento na 28.9 |
|---|---|---|
| Saúde, Educação, Obras, Emendas, Licitações (TCE) | federal ou estadual | já tratadas (28.6 a 28.8) |
| `/orcamento` | caixa do SICONFI (federal); execução (empenhado, liquidado, pago) só do portal da cidade | caixa por entidade; nota de que a execução vem do portal |
| `/pessoal` | limite do RGF (federal); folha só do portal da cidade | limite, RCL ajustada e despesa em 12 meses; sem folha |
| `/previdencia` e `/caprem` | caixa do RPPS e patrimônio financeiro histórico (MSC patrimonial, SICONFI, federal); CADPREV, aporte, adimplência e repasses por repasse do portal | caixa do RPPS e evolução do patrimônio (sem diagnóstico); nota sobre dados atuariais; flag `habilitado` verdadeira sem provedor. `/caprem` redireciona para `/previdencia` |
| `/receitas`, `/despesas` | só do portal da cidade (a MSC patrimonial não dá receita nem despesa por natureza) | aviso "estamos trabalhando" com inscrição; menu com "em breve" |
| Home | RGF (federal) | card da LRF entre Educação e Emendas, em toda cidade com RGF; sem provedor, "Mais detalhes" liga a Orçamento, Pessoal, Previdência e Licitações, com a linha "Receitas e Despesas ... Quer ser avisado?" para `/receitas`; sem a seção "O que este portal cobre" |
| `/como-atualizamos` | catálogo de fontes | três estados em "Dados até"; `portal_municipal` fora da lista sem provedor |

**Decisões de implementação**
- A inscrição do aviso reaproveita `/api/newsletter/subscribe` sem coluna nova de finalidade: a inscrição é por cidade e `/privacidade` passa a declarar os dois usos (boletim e aviso de dados). Disparo do aviso é manual, consultando os inscritos confirmados da cidade.
- A marca "em breve" do menu vem de `semProvedorMunicipal` (campo do cadastro), não de slug.
- Aviso por e-mail: a rota `/api/newsletter/subscribe` não reenvia confirmação a e-mail já confirmado e responde igual nos dois casos ("Se este e-mail ainda não estava inscrito, enviamos um pedido de confirmação."), para não permitir enumeração de e-mails; erro interno devolve mensagem fixa. A linha "O que já há desta cidade" lista só páginas cuja cobertura entrega dado.
- Evolução do patrimônio em `/previdencia` sem provedor: `buildPatrimonioHistoricoBase` (view-model) monta série, pico, atual e queima média a partir de `getPrevidenciaPatrimonioHistoricoMetrics` (mart `fct_previdencia_patrimonio_historico_metricas`, origem `stg_siconfi__msc_patrimonial`), sem o left join com a tendência atuarial, que zeraria aporte e viraria 100% de adimplência. O componente só desenha o diagnóstico (aporte, adimplência, repasses) quando recebe `diagnostico`; sem provedor ele é ausente, nunca zero.
- Fim do bloco "O que este portal cobre" (decisão do Julio): `BlocoCobertura` e seus testes foram apagados; a home não carrega mais a cobertura por seção (`perfilCidade`/`coverageGaps` saíram do loader e do view-model); `FaixaCobertura` não linka mais o bloco. `montarPerfilCidade` segue no db sem consumidor de produção (só o próprio spec o usa; a farmácia usa `getCoberturaPorSecao`); código morto, remoção em decisão futura. Avisos que existiam só no bloco: farmácia fora da base nacional continua em `/farmacia` (`TEXTO_FARMACIA_FORA_DA_BASE`); Obras, Educação e Saúde mostram os próprios estados vazios ("Nenhuma obra ...", `semDadoSiope`, mínimo indisponível); defasagem e falha de coleta aparecem em "Como atualizamos". Lacuna conhecida: o nível "a fonte não traz dados desta cidade" de Saúde, Obras e Educação não tem mais uma linha agregada na home; o card some sem dado.
- `getRgfPessoalPorAno` (db) é a fonte única do RGF para `/pessoal` sem provedor e para o card da home; `getFolhaVsServicosMetrics` a reutiliza.
- `fct_coletas_por_fonte` passa a publicar período para siops, siope (bimestre), saude_rede e saude_producao (menor competência entre as duas séries), emendas_federais (data do arquivo), pncp (última publicação) e tce_estadual (mês). `obrasgov` segue sem período (o mart não traz data de referência própria).
- `seed_fontes_coleta` ganhou `aplica_a` (`portal_municipal` só em cidade com provedor); `seed_cobertura_secoes` perdeu as linhas `siconfi_msc` de receitas e despesas e manteve `portal_municipal` em ambas com `aplica_a = todos`: em cidade sem provedor a seção sai `fonte_nao_configurada`, que é a lacuna "ainda não incluída" da home. Tirar a linha também de `portal_municipal` apagaria receitas e despesas de "O que este portal cobre".
- Pendente do Julio: `make db/test/build` / dbt seed e run locais (banco 5544) e `make test`; a série por quadrimestre de `/pessoal` e o teste dbt `not_null` condicional do período ficaram de fora.

## Spec Change Log

- 2026-11-22 (review): decisão do Julio de manter a remoção de `receitas/siconfi_msc` e `despesas/siconfi_msc` de `seed_cobertura_secoes` (nenhuma query de receitas ou despesas consome o MSC; a linha prometia cobertura que a tela não usa). `portal_municipal` fica nas duas seções com `aplica_a = todos`; a ideia de `portal_com_provedor_municipal` na cobertura foi descartada por apagar a lacuna da home em cidade sem provedor. Testes dbt: `assert_cobertura_receitas_despesas_so_portal_municipal` e `assert_coletas_portal_municipal_so_com_provedor`.
- 2026-11-22 (review): decisão do Julio de mensagem neutra no aviso por e-mail, sem distinguir inscrito de não inscrito.
- 2026-11-22 (home): decisão do Julio com a Mary: o card da LRF ganha à direita a barra "Aplicado / Limite legal" (mesmo `ThresholdMeter` de Saúde e Educação, traço no limite máximo, link do art. 20 da LRF) e a frase com os valores em reais do RGF (despesa com pessoal nos 12 meses e receita corrente líquida), sem alerta/prudencial na barra; "top 3 áreas" de Emendas descartado (`nome_funcao` nulo em ~86% do valor em Itaperuna); card sem conteúdo à direita (`temDetalhe` falso) vira coluna única, vale para qualquer card.

## Review Triage Log

| # | Achado | Tratamento |
|---|--------|------------|
| 1 | médio: `statusLrf` nulo com limites caía em "Dentro do limite legal" | corrigido: só `normal` diz isso; teste novo |
| 2 | médio: seed de cobertura sem `siconfi_msc` | mantido por decisão do Julio; registrado no Spec Change Log; testes dbt novos; verificado que a home precisa da linha `portal_municipal` (lacuna), por isso ela segue com `aplica_a = todos` |
| 3 | lista fixa "O que já há desta cidade" | filtrada pela cobertura (`paginasComDadoDaCobertura`); some se vazia |
| 4 | resposta do aviso distinguia e-mails | mensagem neutra; sem reenvio a confirmado; testes da rota |
| 5 | `llms` desalinhados do form | alinhados (botão, sem caixa de aceite, mensagem neutra) |
| 6 | `<a>` para `/privacidade`, erro cru, campo | `next/link`; mensagem fixa (só 429 mantém o texto da rota); campo no padrão dos demais |
| 7 | link da LRF com classes soltas | `<a>` nu, ícone fora do link |
| 8 | testes faltantes | sidebar `emBreve`; `previdencia.habilitado` nos 3 casos (`parseRowToPortalConfig` exportada) |

## Design Notes

Precisa de UI/UX (Sally): conteúdo parcial de `/orcamento`, `/pessoal` e `/previdencia` na ordem da pergunta; card/gancho da LRF na home; bloco "estamos trabalhando" com a forma de aviso; menu "Administrativo" na cidade sem provedor (ocultar, marcar ou manter); texto de fonte coletada sem período em "Como atualizamos".

## Verification

**Commands:**
- `make test/ts` e `pnpm typecheck` -- passam a cada etapa
- `make check` e `make test` -- passam na etapa 3 (dbt); rodada dbt só no banco local pelo Julio (Regra 15)
- `pnpm biome check` -- sem erros nos arquivos tocados

**Manual checks (if no CLI):**
- App local na porta 3001: `itaperuna-rj` (`/orcamento`, `/pessoal`, `/previdencia`, `/receitas`, `/despesas`, home, `/como-atualizamos`) e uma cidade com provedor (home com gancho, `/como-atualizamos`).
