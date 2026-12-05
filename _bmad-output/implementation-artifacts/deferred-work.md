# Deferred Work Ledger

## Deferred from: code review of 3-8-hard-cutover-e-remocao-definitiva-do-legado.md (2026-08-06)

- Fragile SQL `LIKE` pattern matching and un-boundaried keyword matching in `fct_licitacoes_metricas.sql` (`elt/transform/models/marts/metrics/fct_licitacoes_metricas.sql:200`) — pre-existing logic from early dbt models.
- `loadSaudeData` default entity selection fallback when no `searchParams` provided (`apps/web/app/[portalSlug]/saude/loader.ts:56-58`) — pre-existing query behavior.

## Deferred from: code review of 4-2-titulos-dinamicos-de-pagina-com-prefixo-transparenciaweb.md (2026-08-07)

- Add full OpenGraph, Twitter and Description Metadata payload (`apps/web/app/[portalSlug]/*/page.tsx`) — deferred, pre-existing scope covered in Epic 4 / Story 4.5.

## Deferred from: code review of 4-6-seo-basico-meta-tags-open-graph-sitemap-e-robots.md (2026-08-07)

- Nomes de métricas abreviados e loops imperativos pré-existentes em pacotes de queries Kysely e modelos dbt (`packages/db/src/queries/licitacoes-metrics.ts`) — pre-existing code to be addressed in Story 4.7.

## Deferred from: Story 5.15 (Guard-Rails & Superadmin Mode) (2026-08-22)

- Expandir o Superadmin Mode para verificar user roles de banco de dados (`role === 'superadmin'`) via Supabase Auth em produção — por razões de segurança, o bypass atual é estritamente restrito a ambiente de desenvolvimento/localhost.

## Deferred from: code review of 6-1-reformulacao-do-card-de-despesas-e-antiguidade-de-restos-a-pagar-na-homepage.md (2026-08-26)

- Discrepância na fórmula do cálculo de índices de mandato entre modelos dbt marts (`elt/transform/models/marts/metrics/fct_posicao_fiscal_detalhes_metricas.sql:45-46`) — pré-existente nos modelos dbt.

## Deferred from: Story 6.7 / 6.8 (Radar de Opacidade Contábil e Classificação Sugerida) (2026-08-29)

- **Leitura Completa do Objeto no Clique (UI/UX):** Modal ou expansão de linha na tabela de credores do `TermometroOpacidadeFiscal` (`apps/web/components/termometro-opacidade-fiscal.tsx`) para visualização na íntegra da descrição do objeto do empenho/contrato, evitando truncamento por reticências.
- **Navegação Interativa na Série Histórica (UI/UX):** Permitir selecionar um ano específico nos cards históricos (2021–2025) para atualizar dinamicamente o termômetro de opacidade e o ranking de credores para aquele exercício fechado.
- **Métrica Derivada "Taxa de Opacidade Evitável" (Analytics/dbt):** Modelar no dbt/DB uma métrica isolando a opacidade estritamente evitável (serviços de terceiros PJ/PF e materiais: 39.99, 36.99, 30.99) expurgando despesas de natureza estrutural/compulsória (Sentenças Judiciais 91.99 e Contribuições Patronais 13.99).
- **Deep Link para Despesas Filtradas (UX/Navegação):** Adicionar atalho na linha de cada fornecedor do ranking em `.99` para redirecionar à listagem detalhada de despesas com filtros pré-aplicados para o credor e subitens genéricos.
## Deferred from: code review of 8-4-popover-decomposto-da-divida-real-por-entidade-no-radar-de-gastos-sensiveis.md (2026-09-04)

- **Janela Retroativa em Restos a Pagar (`despesas-metrics.ts:305`):** A query filtra `d.ano <= year` sem limite inferior de anos para restos a pagar. Definir regra de produto/contábil caso se deseje limitar o scan histórico a uma janela fixa (ex: últimos 5 anos) — pre-existing query behavior.

## Deferred from: code review of 9-1-quick-wins-consistencia-ui-data-extracao-mobile-e-ordenacao-contratos.md (2026-09-05)

- **Tratamento Estruturado de Erro em getPortalConfig (`packages/db/src/queries/metadata.ts:30`):** O bloco `try/catch` silencia totalmente erros retornando `{}`/`null`. Adicionar logging estruturado ou propagação controlada de erros de infraestrutura/conexão de banco — pre-existing query behavior.

## Deferred from: code review of 9-4-exibicao-do-saldo-em-caixa-por-entidade-na-ui.md (2026-09-09)

- **Acoplamento a códigos de órgãos municipais específicos em queries de banco (`packages/db/src/queries/siconfi-caixa-metrics.ts`, `packages/db/src/queries/export-raw-data.ts`):** O uso de literais `"10131"` e `"10132"` para segregação de previdência e prefeitura deve ser parametrizado via dimensões do mart dbt (`grupo_destinacao` ou tenant config) no roadmap multitenant — pre-existing query behavior.
- **Comparação de competências não homólogas na omissão do parâmetro mês (`packages/db/src/queries/siconfi-caixa-metrics.ts:180-187`):** Ao omitir o mês, a query utiliza `ultima_competencia_flag` que particiona por ano, comparando o mês corrente mais recente com o fechamento de dezembro anterior — pre-existing query behavior.


## Deferred from: my head

- **CI/CD quebrando**: Atualmente, o pipeline de CI/CD falha em alguns testes e validações, pois não estamos consistentemente atualizando o .sql de fixture. Precisamos incluir isso como parte do fechamento de stories/epic.
- **Corrigir warnings do dbt**: rodar o dbt localmente e corrigir todos os warnings de modelos
- **Mover tabelas gerenciadas pelo dbt para schema dedicado:** Atualmente, todas as tabelas gerenciadas pelo dbt residem no schema `public`. Para melhor organização e isolamento, considerar mover para um schema dedicado, como `analytics`, e atualizar as referências de tabela nos modelos dbt e queries Kysely correspondentes - é necessário atualizar as permissões de acesso em elt/migrations/grant_readonly.sql.
- **Renomear primary keys para `id` em todas as tabelas dbt:** Para consistência e padronização, renomear todas as primary keys para `id`, evitando nomes de coluna específicos de cada tabela (ex: `licitacao_id`, `despesa_id`, etc.), e atualizar todas as queries e modelos dbt que dependem desses nomes.
- **Verificar possibilidade de simplificação/merge de modelos dbt redundantes:** Alguns modelos dbt podem ter lógica redundante ou sobreposição de dados. Avaliar a possibilidade de consolidar ou simplificar esses modelos para reduzir complexidade e melhorar performance.
- **Automatização do pipeline de ingestão de dados e Notificações Web Push PWA:** Atualmente, o processo de ingestão de dados envolve etapas manuais e somente no localhost. Avaliar a possibilidade de automatizar o pipeline de ingestão, incluindo agendamento de jobs, monitoramento e alertas para falhas (Cloudflare: Workers, Containers, Cron Triggers). Incluir suporte completo a Web Push no PWA (chaves VAPID, registro de subscriptions no backend, UI de opt-in amigável com requestPermission e disparo automático quando novos dados forem publicados ou uma nova versão for lançada).
- **Detecção de anomalias em métricas de licitações e despesas:** Implementar monitoramento contínuo para detectar anomalias ou outliers nas métricas de licitações e despesas, utilizando técnicas estatísticas (futuramente: aprendizado de máquina), para alertar sobre possíveis inconsistências ou fraudes. Por exemplo, dados como um rombo detectado no dados do SICONFI no ano de 2024 fica escondido até que o usuário selecione o ano de 2024 por acaso.
- **Verificar viabilidade de utilizar SICONFI e TCE como fonte de dados**: Atualmente, para incluir novas cidades, é necessario explorar o respectivo portal da transparência e criar mecanismos especificos para extração de dados. Se todos os dados granulares, como folha de pagamento, fornecedores, etc estiverem disponíveis em portais federais/estaduais, o processo de extração seria muito mais simples.

## Deferred from: code review of spec-10-2-isolamento-dos-marts-analiticos-no-schema-dedicado-analytics.md (2026-09-12)

- source_spec: `/Volumes/Projects/transparencia/_bmad-output/implementation-artifacts/spec-10-2-isolamento-dos-marts-analiticos-no-schema-dedicado-analytics.md`
  summary: Suporte explícito a poolers de banco de dados em modo transação via connection string options no Kysely.
  evidence: Poolers em transaction mode (ex: PgBouncer porta 6543) descartam comandos de sessão executados via pool.on("connect"), exigindo a passagem de `-c search_path=analytics,public` na inicialização do handshake de conexão.
- source_spec: `/Volumes/Projects/transparencia/_bmad-output/implementation-artifacts/spec-10-2-isolamento-dos-marts-analiticos-no-schema-dedicado-analytics.md`
  summary: Aplicação periódica automatizada de políticas Row Level Security (RLS) sobre tabelas analíticas materializadas dinamicamente pelo dbt.
  evidence: Tabelas com `+materialized: table` são recriadas no ciclo do dbt run, exigindo hook post-dbt ou cron job para reaplicação de RLS e permissões sobre novos objetos criados no schema analytics.
- source_spec: `/Volumes/Projects/transparencia/_bmad-output/implementation-artifacts/10-3-blindagem-de-ci-cd-e-governanca-estrita-de-fixtures-sql-de-teste.md`
  summary: Harmonizar porta padrão do target db/test/restore no Makefile com a porta 5544 do container Docker de desenvolvimento local.
  evidence: O target `db/test/restore` no Makefile possui fallback na porta 5545 (`postgresql://postgres:postgres@localhost:5545/postgres`), enquanto `db/fixture/dump` e o docker-compose utilizam a porta 5544.

## Deferred from: code review of spec-11-2-infraestrutura-de-automacao-de-ingestao-de-dados-cloudflare.md (2026-09-12)

- source_spec: `_bmad-output/implementation-artifacts/spec-11-2-infraestrutura-de-automacao-de-ingestao-de-dados-cloudflare.md`
  summary: Container Docker Desktop no macOS requer host.docker.internal em vez de --network host para resolução de serviços em localhost.
  evidence: A flag --network host do Docker não vincula a interface de rede do host no macOS Docker Desktop, exigindo que serviços executando no macOS utilizem host.docker.internal quando invocados de dentro do container.

## Deferred from: code review of spec-15-6-desacoplamento-de-nomes-hardcoded-de-previdencia-no-dbt.md (2026-10-04)

- source_spec: `_bmad-output/implementation-artifacts/spec-15-6-desacoplamento-de-nomes-hardcoded-de-previdencia-no-dbt.md`
  summary: Identificadores legados específicos de Porciúncula (1061, CASP) em fct_previdencia_historia_metricas.sql
  evidence: Lógica legada pré-existente da base original que precisa ser devidamente isolada e parametrizada por portal ou eliminada quando Porciúncula adotar dimensões canônicas.
- source_spec: `_bmad-output/implementation-artifacts/spec-15-6-desacoplamento-de-nomes-hardcoded-de-previdencia-no-dbt.md`
  summary: Agrupamento mensal de servidores em pessoal_previdencia em fct_previdencia_historia_metricas.sql
  evidence: Agrupamento apenas por ano e portal em fct_pessoal sem filtro de mês de referência (max(mes)) soma múltiplos meses de folha para o mesmo servidor. Código pré-existente não alterado na Story 15.6.
- source_spec: `_bmad-output/implementation-artifacts/spec-15-6-desacoplamento-de-nomes-hardcoded-de-previdencia-no-dbt.md`
  summary: Código IBGE de Natividade em documentação pública de IA (llms-full.txt)
  evidence: O arquivo llms-full.txt contém 3303203 (Mendes) em vez de 3303401 (Natividade). Introduzido na story 15.5.
- source_spec: `_bmad-output/implementation-artifacts/spec-15-6-desacoplamento-de-nomes-hardcoded-de-previdencia-no-dbt.md`
  summary: Padding inferior pb-24 incondicional no container main em layout.tsx
  evidence: O elemento main aplica pb-24 mesmo na página raiz onde MobileBottomNav é suprimida. Arquivo pré-existente não tocado na story 15.6.


## Deferred from: code review (2026-10-09)
- Restabelecimento de disparos de alertas de falha (`ALERT_WEBHOOK_URL`) no GitHub Actions (`.github/workflows/scheduled-ingestion.yml`): a substituição do orchestrator antigo removeu temporariamente o envio de mensagens de falha para canais externos; configurar step `if: failure()` quando um canal/secret de monitoramento formal for definido.

## Deferred from: code review of spec-17-3-rota-publica-obras-mapa-interativo-de-impacto-urbano-e-filtros-civicos-no-apps-web.md (2026-10-11)

- **Filtro textual de projeto específico em modelo dbt mart (`elt/transform/models/marts/fct_obras.sql:17-22`):** Modelo dbt mart compartilhado; refatoração de regras de filtro de projetos federais pertence ao pipeline analítico do ELT.
- **Alteração de fallback de valor nulo no utilitário compartilhado `fmtDate` (`packages/ui/src/utils/formatters.ts:37`):** Utilitário global já integrado e validado na suíte de testes do pacote UI.
- **Discrepância de agregação temporal no card OpenGraph de Obras (`apps/web/app/[portalSlug]/obras/opengraph-image.tsx:17`):** Comportamento uniforme compartilhado com outros cartões sociais de rotas cívicas.
- **Critério de filtragem temporal de obras ativas/sem cronograma por ano (`packages/db/src/queries/obras.ts:196-204`):** Regra de filtragem compartilhada em Kysely; requer alinhamento contábil sobre obras plurianuais sem medição.
- **Inclusão de obras concluídas na métrica de avanço físico médio (`packages/db/src/queries/obras.ts:358`):** Query central no @transparencia/db consumida por múltiplas telas.
## Deferred from: code review of spec-17-4 (2026-10-11)

- **Modelagem analítica de execução financeira e data de paralisação no mart `fct_obras`** (`elt/transform/models/marts/fct_obras.sql`): O mart analítico upstream não possui colunas de desembolso financeiro nem histórico de paralisação; os campos foram tipados de forma defensiva e opcional em TypeScript aguardando evolução do pipeline dbt.
- **Busca server-side individual de obra para deep linking (`getObraDetalhe`) fora da listagem em memória** (`apps/web/components/obras/obras-interactive-section.tsx`): Acesso a `?idProjeto=...` com filtros locais restritivos ou fora da lista carregada; no momento todas as obras municipais do exercício são entregues no payload.
- **Otimização N+1 em `getObrasPorPortal` agregando contratos correlacionados em batch** (`packages/db/src/queries/obras.ts:32`): Atualmente mapeia com `getContratosPorObra` assíncrono por obra; consolidar em CTE única ou batch query com `id_projeto IN (...)` quando a volumetria exigir.
- **Refatoração de cálculo de empenhado/liquidado/pago_calc em mart e queries de contratos vigentes** (`elt/transform/models/marts/fct_contratos_servicos_vigentes.sql`): Auditoria de fallbacks de liquidação/pagamento entre `dl` e `df` para contratos sem licitação vinculada direta.

## Deferred from: code review (2026-10-16)

- **Inclusão de `ug_emitente` na chave primária da tabela `raw_obrasgov.empenhos` (`elt/load/obrasgov.py:101` e `_sources.yml`):** Requer validação prévia se a API do ObrasGov garante `ug_emitente` não nulo em todos os registros antes de adicionar à PK composta, prevenindo violações de restrição NOT NULL no PostgreSQL.

## Deferred from: Story 18.4 (Educação Básica) (2026-10-17)

- **Padronização de Seção/Card de Fontes Oficiais e Metodologia em Todas as Páginas Cívicas (UI/UX):** Conceber um padrão consistente de transparência metodológica em toda a aplicação (ex: seção de rodapé ou modal padronizado acessível em todas as rotas cívicas: Visão Geral, Despesas, Receitas, Licitações, Obras, Pessoal, Saúde, Educação, Previdência e CAPREM), informando para cada módulo as bases de dados oficiais de origem (portal municipal, SICONFI/STN, INEP/Censo Escolar, ObrasGov.br, etc.), periodicidade de atualização e critérios contábeis aplicados, evitando componentes de aviso ad-hoc ou isolados em apenas uma das páginas.


## Deferred from: code review of spec-18-7 (2026-10-18)

- Renomear `SaudeEmendasSection`/DTOs `EmendaSaudeDTO` para nomes genéricos de emendas parlamentares, hoje reutilizados na Educação via alias.
- Asserir no `loader.spec.ts` o ano padrão da query de emendas da Educação (baixo risco).

- source_spec: `_bmad-output/implementation-artifacts/spec-educacao-contratos-cards-modal.md`
  summary: mover a soma de valor, empenhado e pago por categoria de contratos de educação do view-model para `@transparencia/db`.
  evidence: CLAUDE.md §2 coloca agregações na camada de dados; hoje `buildTotaisPorCategoria` vive em `view-model.ts`.
- source_spec: `_bmad-output/implementation-artifacts/spec-educacao-contratos-cards-modal.md`
  summary: `handleCloseModal` usa pushState ao remover `?contratoNumero=`, e o botão Voltar do navegador pode reabrir o detalhe.
  evidence: código pré-existente, sem teste de histórico.
- source_spec: `_bmad-output/implementation-artifacts/spec-educacao-contratos-cards-modal.md`
  summary: remover a prop `contratoAbrindoId` não utilizada de `ContratosCategoriaModal`.
  evidence: o detalhe abre de forma síncrona, então o spinner nunca aparece.

- source_spec: `spec-educacao-origem-recursos.md`
  summary: Definir como tratar o resíduo na conciliação das folhas com o topo (`receitas_folhas_conciliam_com_topo`) e subir o teste de `warn` para `error`.
  evidence: 21 grupos portal/ano/empresa divergem no banco local (resíduo ~R$ 0,1 mi em 2022–2023 do Fundo); em alguns códigos a linha principal `.00.00` é maior que a soma dos filhos.
- source_spec: `spec-educacao-origem-recursos.md`
  summary: Trocar `rtrim(codigo,'0.')` por comparação por segmentos do código, numa única macro compartilhada pelo mart, pelo teste e por `fct_fontes_receita_metricas`.
  evidence: Códigos cujo último segmento significativo termina em 0 (ex.: `1714.50.0.0.00.00` → `1714.5`) casariam como pai de `1714.52…`; nenhuma folha do Fundo local é afetada hoje.
- source_spec: `spec-educacao-origem-recursos.md`
  summary: Confirmar em dados reais de outros portais se existem fontes com total líquido negativo (estornos/deduções), hoje descartadas por `total > 0`.
  evidence: Sem códigos fora de `1`/`2` em `orcamentaria` no Fundo local; severidade seria medium se existirem.
- source_spec: `spec-educacao-origem-recursos.md`
  summary: Avaliar fallback para o último ano com receita quando o ano corrente ainda não tem dados no bloco de origem dos recursos.
  evidence: O bloco mostra "Nenhuma receita registrada para a Educação no exercício." mesmo havendo histórico; é o estado previsto na spec, mas pode confundir no início do ano.

## Deferred from: code review of spec-19-2 (2026-10-21)

- Texto jurídico fixo "divulgação quinzenal" no requerimento e na sentinela sem apoio no DTO — aguarda revisão jurídica.

## Deferred from: refinamento da story 19-4 (2026-10-22)

- source_spec: `epics.md` (Story 19.4)
  summary: Mini-termômetros dos mínimos constitucionais de MDE (25%, CF art. 212) e Saúde (15%, LC 141/2012) no painel de saúde fiscal (`PainelSaudeFiscalCard`, retirado da 19.4: caixa líquida, arrecadação vs. despesa liquidada e superávit/déficit corrente). Tratar os dois juntos, com seed `seed_constantes_fiscais`, métrica na camada `@transparencia/db` e revisão de `jurista-fiscal` e `contador-publico`.
  evidence: Não há query de percentual aplicado em saúde; `mdePercentual` está fixo em `null` em `educacao-metrics.ts`; o seed não tem as constantes. Fazer só um dos dois deixaria o painel assimétrico.

- source_spec: `spec-19-4-acao-civica-no-card-da-farmacia-na-home.md`
  summary: Mover o limite de 15 dias de `fct_farmacia_estoque.sql` (hoje `var('farmacia_sus_limite_dias_defasagem', 15)`) para o seed `seed_constantes_fiscais.csv` (`farmacia,limite_dias_defasagem_estoque,2024,2099,15`), com base legal "Lei 8.080/1990 Art. 6º-A (incluído pela Lei 14.654/2023)" e descrição de parâmetro do portal para "atualização quinzenal". Exige `make db/fixture/dump`, `make db/fixture/check` e `make test`.
  evidence: A lei diz "atualização quinzenal", sem número de dias; vigência desde 20/02/2024 (24/08/2023 + 180 dias, LC 95/1998 Art. 8º § 1º). Mesmo tema da issue #61 (constantes que deveriam vir do seed).
- source_spec: `spec-19-4-acao-civica-no-card-da-farmacia-na-home.md`
  summary: Opinião de advogado humano sobre se a divulgação no BNAFAR/Hórus supre a obrigação do Art. 6º-A pelo município, antes de afirmar descumprimento no requerimento.
  evidence: O artigo obriga as "instâncias gestoras do SUS" a divulgar em suas "páginas eletrônicas"; interpretação, não texto de lei.

## Deferred from: code review of spec-19-9 (2026-10-24)
- source_spec: `spec-19-9-medicamentos-sentinela-farmacia-sus.md`
  summary: Unidades com `codigo_cnes` nulo ficam fora do denominador "N de M unidades" do mart `fct_farmacia_sentinela_disponibilidade`, mas aparecem na busca (que usa `coalesce(codigo_cnes, nome_unidade, id_registro)`).
  evidence: Severidade medium não verificada. Conferir `count(*)` de `fct_farmacia_estoque` com `status_conformidade='conforme' and codigo_cnes is null` na base local/real.
- source_spec: `spec-19-9-medicamentos-sentinela-farmacia-sus.md`
  summary: Saldos negativos em `quantidade_estoque` podem anular linhas positivas do mesmo `nome_normalizado` (`sum(coalesce(...,0)) > 0`), mostrando "sem registro" com estoque existente.
  evidence: Severidade medium não verificada. Conferir se a fonte traz `quantidade_estoque < 0`; se sim, usar `bool_or(quantidade_estoque > 0)` por apresentação.

## Deferred from: code review of 20-1-tokens-tema-claro-escuro-e-guarda-de-arquitetura (2026-10-25)

- source_spec: `20-1-tokens-tema-claro-escuro-e-guarda-de-arquitetura.md`
  summary: Script anti-flash em `layout.tsx` não tem teste de fiação; remover o `<script>` não derruba nenhum spec.
  evidence: Cobrir com e2e na 20.2, quando o toggle de tema existir.
- source_spec: `20-1-tokens-tema-claro-escuro-e-guarda-de-arquitetura.md`
  summary: Marcador de `farmacia-mapa` agora usa `var(--brand)` dentro de `color-mix` no HTML do divIcon, sem asserção.
  evidence: Coberto pelo AC 9 (verificação visual local).
- source_spec: `20-1-tokens-tema-claro-escuro-e-guarda-de-arquitetura.md`
  summary: Conversão oklch→sRGB com clamp de gamut sem valor de referência; razões de contraste de `brand`/`danger`/`ok`/`warn` dependem dela.
  evidence: Severidade medium não verificada. Conferir 2 ou 3 conversões contra referência independente e ver se alguma razão fica perto de 4,5.

## Deferred from: code review of 20-2-shell-sidebar-ribbon-footer-e-alternador-de-tema (2026-10-25)

- `PushNotificationSettings`: dica "Desbloquear" inacessível por teclado/toque (pré-existente).
- `PushNotificationSettings`: erro de `unsubscribe()` sem catch/feedback (pré-existente).
- `PushNotificationSettings`: texto "desativadas" aparece durante `isLoading` inicial (pré-existente).
- `PwaInstaller`: emojis e nome de marca fixo "MaisTransparencia" (pré-existente).
- Contraste AA de `mute2` sobre `page` em `text-xs` não verificado (medium se verdadeiro; cobrir no teste de contraste da 20.1).
- Footer: coluna "Neste dispositivo" pode ficar vazia; reavaliar na revisão visual.

## Deferred from: code review of story-20-4 (2026-10-25)

- Telemetria `educacao_resumo_card_footer` e `obras_resumo_card_footer` agora dispara de link no cabeçalho; renomear quebra séries históricas — alinhar com analítica.
- Home "Em destaque" sem `h2`; cartões usam `h3` sob `aria-label` — tratar na revisão de hierarquia de títulos (20.9).

## Deferred from: code review of 20-5-farmacia-sus-no-padrao-divisorias (2026-10-25)

- Mapeamento `portalUf` do loader da farmácia sem spec (`apps/web/app/[portalSlug]/farmacia/loader.ts`).
- Teste do botão "Copiado" (`farmacia-sentinelas.spec.tsx`) usa timer real e não restaura `navigator.clipboard`.

## Deferred from: code review of 20-6 follow-up af8ebd1c (2026-10-26)

- a11y: `<button>`/links aninhados em `div role="button"` no mobile e `<tr onClick>` sem teclado próprio (`packages/ui/src/components/dense-table.tsx`).
- Base da economia diverge entre painel expandido (`valorEstimado ?? valorFinal`) e modal (`valorFinal` primeiro) em `licitacoes-em-andamento-section.tsx`.
- Contraste de `text-warn`/`text-danger` sobre fundos `/10` nos dois temas não medido (medium, unverified).
- Layout mobile (4 a 5 registros por tela, margens) não verificado visualmente em 375px/1280px (medium, unverified).
- `FarmaciaIndicadorItem` duplicado de `IndicadorLinhaItem`; spec de `IndicadoresLinha` frágil a classes.
- Higiene de testes em `licitacoes-em-andamento-section.spec.tsx` (render duplicado, índices e regex presa a 2025).

### DW-1: Capturar baseline e resultado visual de /despesas (375px e 1280px, claro e escuro) e medir contraste AA.
origin: spec-deferred 934e3a47be00
location: apps/web/app/[portalSlug]/despesas/page.tsx
source_spec: `20-11-despesas-no-padrao-divisorias.md`
reason: Nenhuma captura de tela foi feita nesta execução automática; a migração foi validada apenas por testes e guardas de código-fonte.
status: open

### DW-2: restos-a-pagar-vendors-chart.tsx mantém variáveis abreviadas (liq, naoProc, liqPct) contra a Regra 9.
origin: spec-deferred d9d299b608f4
location: apps/web/components/restos-a-pagar-vendors-chart.tsx:52
source_spec: `20-11-despesas-no-padrao-divisorias.md`
severity: low
reason: Nomes pré-existentes, fora do escopo visual da história.
status: open

## Deferred from: code review (2026-10-27)
- Primeiro toque de 1 dedo pode ainda arrastar o mapa (unverified, medium): `use-mapa-gestos.ts` desabilita `dragging` só no touchstart do contêiner, depois do handler do Leaflet no pane, e nem farmacia nem obras criam o mapa com `dragging` desligado. Para confirmar: teste em dispositivo real (iOS/Android) com 1 dedo no primeiro gesto, ou ler `Draggable.disable` do Leaflet instalado. Commit 44320392.

## Deferred from: code review of 20-13-despesas-detalhadas-reorganizacao-da-pagina-com-os-dados-existentes (2026-10-28)
- CPF completo trafega no DTO de restos (`fornecedorDocumento`) e só o regex da UI o esconde; mesmo padrão já existe em "Quem mais recebeu". Mascarar na camada db é mudança transversal.
- Layout de linha com barra copiado em 5 componentes (áreas, fornecedores, restos, radar, termômetro); extrair componente compartilhado para evitar divergência visual.
- `getRiscoConfig` trata classificação nula/desconhecida como "Normal"; pré-existente, confirmar se `classificacaoRisco` pode ser nula.

### DW-3: Alerta de estoque baixo por remédio na farmácia, estimado por cobertura em dias.
origin: spec-deferred spec-farmacia-lotes-a-vencer
location: packages/db/src/queries/farmacia.ts
source_spec: `_bmad-output/specs/spec-farmacia-lotes-a-vencer/SPEC.md`
severity: low
reason: Quantidade bruta não é comparável entre remédios; exige estimar consumo pela queda de quantidade nas posições do histórico e revisão do contador-publico e do editor-cidadao.
status: open

### DW-4: expandable-row do DenseTable diverge do DESIGN.md (decisão em aberto)
origin: spec-deferred 200bbb8e57d1
location: n/a
source_spec: `20-14-elementos-base-papeis-visuais-e-plex-mono.md`
reason: packages/ui/src/components/dense-table.tsx:754-790
status: open

### DW-5: O view-model do orçamento ainda passa `colorClass` com paleta fixa (`bg-blue-600`, `bg-blue-500`, `bg-sky-500`, `bg-cyan-500`) para o funil, então as cores padrão por token do componente não valem em
origin: spec-deferred 2f25c8ec8937
location: apps/web/app/[portalSlug]/orcamento/view-model.ts:23
source_spec: `20-7-pessoal-receitas-e-orcamento.md`
severity: medium
reason: `apps/web/app/[portalSlug]/orcamento/view-model.ts:23,29,35,41`; o componente usa `stage.colorClass || CORES_PADRAO[...]`. O contrato da história proíbe alterar `view-model.ts`. Correção: remover as quatro linhas `colorClass` e cobrir com asserção.
status: open

### DW-6: Capturar /pessoal, /receitas e /orcamento (375px e 1280px, claro e escuro) e medir contraste AA; não foi possível nesta execução automática.
origin: spec-deferred 809ac861261e
location: apps/web/components/pessoal-regime-section.tsx
source_spec: `20-7-pessoal-receitas-e-orcamento.md`
reason: Validação feita só por testes e guardas de código-fonte. Conferir em especial: categorias de regime em tons neutros (`mute2`, `ink`, `faint`, `pill`) na barra proporcional, valor do funil agora em coluna à direita a 320px, `text-mute2` sobre `bg-line2/40` nos selos.
status: open

### DW-7: Testes de estado cobrem só 3 dos 10 componentes; faltam limites negativos (13º, histograma, funções) e renderização do funil e dos `AlertBox` de saldo em caixa.
origin: spec-deferred 1ce534e088fb
location: apps/web/components/pessoal-receitas-orcamento-estados.spec.tsx
source_spec: `20-7-pessoal-receitas-e-orcamento.md`
severity: low
reason: `apps/web/components/pessoal-receitas-orcamento-estados.spec.tsx` exercita apenas limite superior e vazio; remover os `Math.max(0, ...)` novos não derrubaria teste.
status: open

## Deferred from: code review of 20-7-pessoal-receitas-e-orcamento (2026-10-30)

- Mesmo orgao em mais de uma linha na tabela de execucao (grao orgao/unidade do mart; Secretaria de Saude aparece 2 vezes em 2025). Pre-existente. Local: `apps/web/app/[portalSlug]/orcamento/loader.ts`.
- Frase do ano anterior ("o ano inteiro terminou com X% pago") pode enganar se o ano anterior esta incompleto ou com pago maior que a dotacao. Severidade medium nao verificada; conferir meses faltando e pago > dotacao nos anos ingeridos. Local: `packages/db/src/queries/execucao-orcamentaria-metrics.ts`.
- Percentual pago calculado no view-model e nao na camada de dados (regra 2). Padrao pre-existente. Local: `apps/web/app/[portalSlug]/orcamento/view-model.ts`.
- `limitesLrf` sem teste do lado da query. Local: `packages/db/src/queries/pessoal-metrics.ts`.
- `statusBadge` do `DenseTable` ainda trata o valor "baixa". Local: `packages/ui/src/components/dense-table.tsx:396`.
- Spec 20.7 e DESIGN.md divergentes da pratica (KPIGrid, papel `lead`, textos, arquivos de dados). A correcao e editar spec/DESIGN.md.
- `variacaoIntraAnualLivresPct` sem uso na tela; decidir na story da rota propria do caixa. Local: `packages/db/src/queries/siconfi-caixa-metrics.ts`.

### DW-8: Sem validação visual nos temas claro e escuro das páginas de saúde e educação, nem teste de renderização do `Badge` de concentração de fornecedores por nível.
origin: spec-deferred ce31d8a97867
location: apps/web/components/saude-contratacao-section.tsx
source_spec: `20-8-saude-e-educacao.md`
reason: Só testes e guardas de código-fonte; contraste de `text-mute2` em `text-xs` e seções que mantêm `<section>`/`h2` próprios em `saude-contratacao-section.tsx` e `saude-emendas-section.tsx` (em vez de `SectionHeader`/`AlertBox`) não foram conferidos no navegador.
status: open

## Deferred from: code review of 20-8-saude-e-educacao.md (2026-10-31)

### DW-9: `receita_outras_saude` zera sem as linhas-raiz orçamentárias
origin: code-review 2026-10-31
location: elt/transform/models/marts/metrics/fct_historia_saude_metricas.sql
source_spec: `20-8-saude-e-educacao.md`
reason: Sem `1000.00.0.0.00.00`/`2000.00.0.0.00.00` em `fct_receitas`, as outras receitas ficam em 0 e os percentuais são inflados (severidade média, não verificada). Funciona nos dois portais atuais; conferir ao integrar um terceiro.
status: open

### DW-10: `getEducacaoContratos` vazio sem órgão com "fundo" e "educa" no nome
origin: code-review 2026-10-31
location: packages/db/src/queries/educacao-metrics.ts
source_spec: `20-8-saude-e-educacao.md`
reason: Portal cujo fundo tenha outro nome mostra lista vazia (severidade média, não verificada). A restrição ao fundo é intencional (commit 7d9e92bb); conferir ao integrar novo portal.
status: open

### DW-11: Texto de "indício" para `valor_igual` e `totalReceitaPossivel` nas emendas
origin: code-review 2026-10-31
location: apps/web/components/emendas-section.tsx
source_spec: `20-8-saude-e-educacao.md`
reason: Regra 27 (dado derivado diz que é derivado). Verificado na rodada 2: texto correto, sem mudança.
status: resolved

### DW-12: Specs de componente ausentes em educação e saúde
origin: code-review 2026-10-31 (rodada 2)
location: apps/web/components/educacao/{educacao-hero-section,educacao-historico-section,educacao-aprendizado-section,contratos-tabela,fonte-recurso-modal}.tsx, apps/web/components/saude-hero-section.tsx
source_spec: `20-8-saude-e-educacao.md`
reason: Só há cobertura indireta pelo `page.spec` com recharts mockado. Casos úteis: sem dados, intervalo `anoMin–anoMax` dinâmico, etapa sem Ideb, totais da tabela, `empenhado` 0 com pago > 0.
status: open

### DW-13: Spec de divisórias por regex e mocks sem contrato com o DTO
origin: code-review 2026-10-31 (rodada 2)
location: apps/web/components/saude-educacao-divisorias.spec.ts, apps/web/app/[portalSlug]/{saude,educacao}/page.spec.tsx
source_spec: `20-8-saude-e-educacao.md`
reason: O spec lê o código-fonte e tem ramo morto (`fiscal-section`); os `page.spec` usam `as never`/`as unknown`, o que desliga a checagem de tipo contra `@transparencia/db`.
status: open

### DW-14: Acessibilidade menor em evolução anual, modal de fonte e emendas
origin: code-review 2026-10-31 (rodada 2)
location: apps/web/components/{evolucao-anual,emendas-section}.tsx, apps/web/components/educacao/fonte-recurso-modal.tsx
source_spec: `20-8-saude-e-educacao.md`
reason: Barras sem texto alternativo por ponto; possíveis dois gatilhos por emenda (tabela e cartão) no DOM; foco/Escape dos modais não verificados.
status: open

### DW-15: Hero da educação com empenhado zero e pago positivo
origin: code-review 2026-10-31 (rodada 2)
location: apps/web/components/educacao/educacao-hero-section.tsx
source_spec: `20-8-saude-e-educacao.md`
reason: `percentualDoReservado` devolve 0 quando empenhado é 0 e há pago (restos a pagar); o título diz "reservou R$ 0 e pagou R$ X". Decidir o texto.
status: open

### DW-16: Falta spec de renderização que capture o `divIcon` do mapa de obras (cor do marcador e popup por token) e o tooltip do donut; `resolveDestinoColor` não tem teste.
origin: spec-deferred 32ce8ae8b925
location: apps/web/components/obras/obras-mapa-interativo.tsx; apps/web/app/[portalSlug]/previdencia/view-model.ts
source_spec: `20-9-obras-previdencia-radar-graficos-restantes-e-mapa-no-tema-escuro.md`
severity: medium
reason: Verification-gap: Leaflet é mockado em `obras-mapa-interativo.spec.tsx` e nenhum teste observa `barColor` nem `TooltipEntidade`; trocar tokens não quebra nada.
status: open

### DW-17: `cancelada` e `cadastrada` passaram a usar o mesmo token (`--mute3`); antes tinham cores distintas.
origin: spec-deferred fd888aab3ca4
location: apps/web/app/[portalSlug]/obras/view-model.ts:55
source_spec: `20-9-obras-previdencia-radar-graficos-restantes-e-mapa-no-tema-escuro.md`
severity: low
reason: Em `obras/view-model.ts` os dois casos têm `corPreenchimento: var(--mute3)`; `--mute2` e `--mute3` são quase idênticos, então a correção exige decisão de design (ex.: forma do marcador).
status: open

### DW-18: Hero de previdência esconde o painel quando `totalEmpenhado` é 0 mesmo com `totalPago` ou aporte atuarial maiores que zero.
origin: spec-deferred c794a7426e6b
location: apps/web/components/previdencia-hero-section.tsx:46
source_spec: `20-9-obras-previdencia-radar-graficos-restantes-e-mapa-no-tema-escuro.md`
reason: `temDados = totalEmpenhado > 0`; falta confirmar se a camada de dados pode devolver pago sem empenhado (maybe-false).
status: open

### DW-19: "Repassado ao fundo (pago)" usa `totalPago`, que pode incluir INSS/RGPS e plano de saúde; texto de estado sem fundo próprio afirma contribuição ao INSS sem confirmar que o RPPS não foi ingerido.
origin: spec-deferred 9237300af2f1
location: apps/web/components/previdencia-hero-section.tsx
source_spec: `20-9-obras-previdencia-radar-graficos-restantes-e-mapa-no-tema-escuro.md`
reason: Exige conferência do `contador-publico` sobre a composição de `totalPago` e do estado sem RPPS (maybe-false).
status: open

### DW-20: Painel do hero de obras pode mostrar "R$ 0" de investimento quando há obras sem valor; subtexto "Retração acumulada frente ao pico" é fixo mesmo se o patrimônio cresceu (já existia).
origin: spec-deferred cc3c8e815495
location: apps/web/components/obras/obras-hero-section.tsx:107; apps/web/components/previdencia-patrimonio-historico-section.tsx:269
source_spec: `20-9-obras-previdencia-radar-graficos-restantes-e-mapa-no-tema-escuro.md`
severity: low
reason: `obras-hero-section.tsx` só guarda `totalObras > 0`; o subtexto do patrimônio já estava assim em HEAD.
status: open

### DW-21: Guarda de código-fonte é mais fraca que a regra: regex de `rounded-*` não pega `rounded`, `rounded-md` e `rounded-full`, e `expect(obras).toBeDefined()` não afirma nada.
origin: spec-deferred 9ea15b9ea93b
location: apps/web/components/obras-previdencia-radar-divisorias.spec.ts
source_spec: `20-9-obras-previdencia-radar-graficos-restantes-e-mapa-no-tema-escuro.md`
severity: low
reason: Pills e badges arredondados continuam em radar, saldo de caixa e modal de obras.
status: open

### DW-22: Coluna de severidade do radar tem largura fixa `sm:w-16` com fonte proporcional; rótulos como "Moderada" podem estourar. Também faltam capturas de tela e suíte visual (AC 6) e a revisão independente
origin: spec-deferred dd7cd166b5a8
location: apps/web/components/radar-civico-feed.tsx:64
source_spec: `20-9-obras-previdencia-radar-graficos-restantes-e-mapa-no-tema-escuro.md`
reason: Sem render visual não foi possível confirmar; a story registra que capturas e revisões independentes não foram feitas.
status: open

### DW-23: Citação "Art. 115, §6º da Lei 14.133/2021" segue na tela sem conferência do `jurista-fiscal` (já existia em HEAD, via `urlLegislacao`).
origin: spec-deferred 58bbdaf291e8
location: apps/web/components/obras/obras-paralisadas-section.tsx:123
source_spec: `20-9-obras-previdencia-radar-graficos-restantes-e-mapa-no-tema-escuro.md`
severity: low
reason: Dispositivo verificado no Planalto (o §6º trata do aviso público de obra paralisada por mais de 1 mês). Pendentes: âncora `#art115p6` do link não confirmada (NÃO VERIFICADO) e texto literal do §6º não transcrito para conferir a frase "o motivo da paralisação seja divulgado". Além disso, o "Critério de Auditoria Cívica" perdeu a citação à Lei 14.133/2021 porque o Art. 115 não trata de pagamento versus medição; o jurista-fiscal deve indicar o artigo correto antes de o link voltar.
status: open

### DW-24: Capturas antes/depois (claro e escuro) e suíte de testes visuais não foram executadas (AC 4 e 5 parciais).
origin: spec-deferred 8ac9cf51ee58
location: apps/web/e2e/visual
source_spec: `20-19-remocao-dos-aliases-e-zeramento-das-excecoes-do-tema.md`
reason: O Registro admite que não foram feitas; a troca de paleta e de raios foi mecânica por regra. Verificar tooltip, feedback-modal, push-notification-prompt, modais de newsletter e de interesse na cidade, KPICard sem variant e bg-accent -> brand-fill no tema escuro.
status: open

### DW-25: Paleta fixa emerald/blue/red/amber/rose não é coberta pela regra paleta-fixa-do-tailwind (privacidade, termos, modais).
origin: spec-deferred 7d297fef4509
location: apps/web/architecture/varredura-tema.ts:9
source_spec: `20-19-remocao-dos-aliases-e-zeramento-das-excecoes-do-tema.md`
severity: low
reason: A regra só casa bg-white e slate/gray; páginas com bg-emerald-50 etc. podem destoar no tema escuro. Preexistente ao escopo da story. Resolvido: a regra passou a cobrir todas as famílias de cor do Tailwind e os arquivos encontrados foram migrados para tokens.
status: resolved

### DW-26: `Button` só tem `primary` e `secondary` (altura 44px); faltam variantes para controles compactos, então os `<button>` de obras seguem com classes soltas.
origin: code review de d4b058ba..HEAD (story 20-9, refinamentos de /obras)
location: apps/web/components/obras/obras-interactive-section.tsx (filtros de situação, seletores Mapa/Lista e Área urbana/Todo o território, botão flutuante do mapa, Limpar busca, Fechar detalhes) e obras-detalhe-modal.tsx:168 (Fechar)
source_spec: `packages/ui/src/components/button.tsx`, seção `button` do DESIGN.md
severity: medium
reason: Migrar para o `Button` atual mudou o visual dos filtros (altura de 44px, mais alto no mobile) e foi revertido a pedido. O DESIGN.md proíbe `<button>` com classes soltas. Criar variantes no `Button` (por exemplo compacto/pill para filtros e controle segmentado com item ativo `primary`, e `icon` para fechar/limpar), documentá-las no DESIGN.md e então migrar os botões de obras. Junto: trocar `role="tablist"`/`tab` sem painel por `aria-pressed` (sem painel, ARIA incorreta) e alinhar a bolinha de "Cancelada" (`bg-mute3` no filtro contra `var(--mute)` na lista e no mapa).
status: open

### DW-27: Coluna "Nível" do feed do radar na home tem largura diferente do cabeçalho; a coluna "Ocorrência" fica desalinhada.
origin: revisão do fechamento da story 20-9 (acabamento de /radar)
location: apps/web/components/radar-civico-feed.tsx:146 (cabeçalho `w-16`) e :64 (linha `sm:w-24`)
source_spec: `20-9-obras-previdencia-radar-graficos-restantes-e-mapa-no-tema-escuro.md`
severity: low
reason: A linha de severidade foi alargada para `sm:w-24`, o que resolveu o estouro de rótulos como "Moderada", mas o cabeçalho continua em `w-16`, então o título "Ocorrência" não alinha com o texto das linhas. Alinhar as duas larguras e conferir no navegador. Entra na varredura da 20-18.
status: open

### DW-28: Faltam capturas de tela e suíte visual de /obras, /previdencia e /radar (AC 6 da story 20-9).
origin: revisão do fechamento da story 20-9 (acabamento de /radar)
location: apps/web/app/[portalSlug]/{obras,previdencia,radar}/page.tsx
source_spec: `20-9-obras-previdencia-radar-graficos-restantes-e-mapa-no-tema-escuro.md`, `20-18` no `epics.md`
severity: medium
reason: A 20-9 foi fechada sem capturas de tela nem revisão visual independente. O acabamento do /radar (commits 580241f6 e 8c3adfcf) também não foi conferido no navegador (claro/escuro, mobile/desktop), inclusive a barra "Exercícios" fixa no mobile. A 20-18 já exige capturas antes e depois nos dois temas e tamanhos; cobrir estas três páginas nela.
status: open

### DW-29: Contagem de licitações ativas usa texto de situacao além do código.
origin: spec-deferred 42491095b626
location: packages/db/src/queries/licitacoes-metrics.ts
source_spec: `20-20-ajustes-dos-destaques-de-despesas-licitacoes-e-pessoal.md`
reason: classificada com texto "Em aberto" conta como ativa (unverified); confirmar definição de aberta.
status: open

### DW-30: Total empenhado pode mostrar R$ 0 com contratos sem totalEmpenhado.
origin: spec-deferred 4d0380beaa80
location: apps/web/app/[portalSlug]/licitacoes/page.tsx
source_spec: `20-20-ajustes-dos-destaques-de-despesas-licitacoes-e-pessoal.md`
reason: Depende de dados reais de contratos vigentes sem valor empenhado.
status: open

### DW-31: Empates de nota_ideb no ranking estadual são desempatados só por cod_ibge, podendo gerar "subiu/caiu N posições" espúrio.
origin: spec-deferred 54f356346323
location: packages/db/src/queries/educacao-metrics.ts
source_spec: `24-7-aprendizado-no-topo-da-pagina-de-educacao.md`
severity: medium
reason: Regra de ordenação pré-existente (nota_ideb desc, cod_ibge asc), mantida de propósito pela spec; notas têm uma casa decimal, então empates são comuns.
status: open

### DW-32: Totais iguais mas conjuntos de municípios diferentes entre ciclos, ou ano do ranking diferente do ano anterior da nota do município, comparam populações distintas.
origin: spec-deferred ef0f28603525
location: packages/db/src/queries/educacao-metrics.ts, apps/web/app/[portalSlug]/educacao/view-model.ts
source_spec: `24-7-aprendizado-no-topo-da-pagina-de-educacao.md`
reason: Não verificado com dados reais de seed_inep_ideb; checar se há ciclos com mesmo total e municípios trocados.
status: open

## Deferred from: code review of story-24-12 (2026-11-03)

- `NOTA_DECLARACAO` só é usada no modal de valor por aluno; confirmar se o percentual do mínimo/Fundeb no topo mantém a explicação de que o número vem do SIOPE sem recálculo (educacao-textos.tsx). Severidade não verificada: média. Resolvido: conferido por Julio em 2026-11-04; o texto está correto.
- Alinhamento das duas barras dos destaques (educacao-destaques.tsx) quando a pergunta quebra em duas linhas em largura md. Conferir no navegador. Resolvido: conferido por Julio no navegador em 2026-11-04; alinhamento correto.
- `IndicatorPanel` clona filhos com `size`, mas em educacao-indicadores-apoio.tsx os filhos são `<div>` wrapper; conferir `size` e a estrutura `dl`/`dt`/`dd`. Resolvido: `Indicator` ganhou `action` (dentro de `dd`) e `data-testid`; os wrappers `<div>` saíram, o `size` chega ao indicador e `IndicadorFundeb` o repassa.
- Estados do antigo `emendasSubtext` (sem emenda; emenda ainda não reservada): conferir se `EmendasSection` os cobre. Resolvido: mantido como está por decisão do Julio em 2026-11-04 (sem emendas o aviso não aparece; sem confirmação na receita o texto já diz "Nenhuma foi confirmada").
- Linha "Leis:" depende da seed (`baseLegal`/`urlBaseLegal`); conferir se a seed cobre CF/88 art. 212 e 212-A e Lei 14.113 art. 26. Resolvido: `seed_constantes_fiscais.csv` cobre CF/88 art. 212 e 212-A e Lei 14.113/2020 art. 26, com URL do Planalto.
- Link "Ver detalhes" do valor por aluno só aparece com `valor !== null` (educacao-indicadores-apoio.tsx:117); a regra antiga exigia só `serie.length > 0`. Resolvido: o link exige `valor !== null && serie.length > 0`, o que é o comportamento desejado (sem valor não há o que detalhar).
- Rótulo com ano fixo "INEP: Nota Informativa do Ideb 2025" no modal do IDEB (Regra 23); anterior a esta story. Resolvido: o rótulo agora é "INEP: Nota Informativa do Ideb", sem ano.
- `twoColumnsOnMobile` no `IndicatorPanel`: confirmar que `cn` faz merge de classes Tailwind (`grid-cols-2` vs `COLUMNS_CLASS`). Resolvido: `cn` usa `twMerge`, e `indicator.spec.tsx` confere `grid-cols-2` com `lg:grid-cols-4`.

## Deferred from: code review of story 24-13 (2026-11-04)

- `h2` dentro de `summary` em `CollapsibleSection`: confirmar com leitor de tela (VoiceOver/NVDA) se a navegação por títulos continua funcionando.
- Aviso das emendas perdeu "pode estar desatualizado": revisar com editor-cidadao e contador-publico.
- Resumo de fornecedores usa `viewModel.topFornecedores` e o corpo usa `fornecedoresLinhas`: conferir que são o mesmo conjunto.
- Fundeb em ano parcial mostra barra e marcador do mínimo: conferir `tomDoResultado` no ano em andamento.
- `apps/storybook/scripts/dev.mjs` e a story do Storybook que copia o markup do `CollapsibleSection`: tratar erro/sinal e importar o componente real.

## Deferred from: code review of story 25-9 (2026-11-05)

- Pareceres do `jurista-fiscal` (base legal estadual), do `contador-publico` (alíneas 1729/2429 e modalidades fundo a fundo e finalidade definida) e do `editor-cidadao` (textos do bloco e do cartão da receita) não foram registrados.
- `FONTE_EMENDAS_FEDERAIS` e a fonte municipal têm `dataArquivo: null`; a spec pede data em todas as fontes. A tela também não tem os dois blocos "Governo estadual" e "Prefeitura".
- `educacao/page.tsx` só renderiza `EmendasSection` com emendas municipais ou `com_emendas`; Estado sem fonte ou `indisponivel` sem emenda municipal não mostra aviso. Mudar exige ajustar `educacao/page.spec.tsx`.
- `consta_no_arquivo_mais_recente` vira falso se o arquivo não trouxer ano ou data (a emenda sai da comparação com a receita). Conferir se o extrator aceita arquivo sem ano.
- Extrator `elt/extract/emendas_estaduais.py`: identificador repetido no mesmo CSV (upsert falha), posições de meses diferentes somadas, `_soma` parcial como total, mês fora de 1..12, `NaN` ou espaço não separável em `parse_valor`, gravações sem transação única, arquivo republicado com emenda removida, `main` que para na primeira fonte com erro.
- Sem alerta de arquivo desatualizado do Estado; `coletado_em` de `fct_emendas_estaduais_fontes` não aparece na tela.
- `make test/ts` e `pnpm test` perdem `DATABASE_URL` no turbo e caem na 5544 (onde o mart novo não existe); documentar `--env-mode=loose` ou passar a variável no `turbo.json`.

## Deferred from: code review of story-25-2 (2026-11-06)

- Regex `_RE_LINHA_CONSULTA` (`elt/extract/siops.py`) usa `.*?` com DOTALL: uma linha sem a célula de valor pode herdar o valor da linha seguinte sem erro. Severidade se confirmado: medium (não verificado). Para decidir: obter o HTML real de uma linha sem a célula `tdr caixa`.
- `fct_saude_minimo_conferencia`: o join com o seed multiplicaria linhas se houver padrões ou vigências sobrepostos para o mesmo componente. Hoje o seed não sobrepõe; falta teste dbt de não sobreposição.
- `fct_saude_minimo_conferencia` assume códigos de receita terminados em `.00.00` e `funcao = '10'`, documentado só para o município A. Verificar com um portal de outro estado antes da 25.3 usar a conferência.
- Ano corrente sem nenhum bimestre transmitido não gera linha no mart (nem `sem_dado`); a 25.3 deve tratar a ausência de linha.
- Despesa com recursos próprios de A em 2024 sem conciliar: SIOPS R$ 13,27 mi contra R$ 15,61 mi do cálculo próprio, que bate com a fonte `01-500` do portal municipal. O SIOPS declara despesa total maior (R$ 49,37 mi contra R$ 47,67 mi empenhados). Diferença de atribuição da fonte de recurso, causa não provada; falta o demonstrativo declarado ao SIOPS. Registrado em `25-2-minimo-constitucional-de-saude-no-dbt.md`.

## Deferred from: code review of 25-4-quanto-a-uniao-e-o-estado-repassam-ao-fundo-municipal-de-saude (2026-11-06)

- Identificação do órgão de saúde por nome (`unaccent(lower(orgao_nome)) like '%saude%'`) em `fct_saude_origem_recursos_metricas` e `fct_historia_saude_metricas`: uma secretaria com "saúde" no nome entra na soma e um fundo sem "saúde" no nome fica de fora, sem aviso. Precisa de outra forma de definir o órgão (campo explícito por portal ou teste que falhe sem órgão). Revisitar antes de integrar um município novo.

## Deferred from: code review of 25-6a-leitos-e-profissionais-de-saude-por-mil-moradores (2026-11-07)

- `elt/extract/saude_rede.py` (`_paginas`): para em duas páginas consecutivas idênticas (pode subcontar leitos/vínculos) e `MAXIMO_PAGINAS = 5000` lança erro e perde o portal inteiro em município grande (1 linha por página, ~0,3 s por página). Severidade média, não verificada; medir num município maior antes da 25.6b.
- Testes do extrator para página repetida, limite de páginas e falha no meio da extração (nenhum retorno parcial).

- Textos da tela de leitos e profissionais da 25.6a (decisão do Julio: o editor-cidadao decide na 25.6b): (1) rótulo "Leitos hospitalares" e `llms.txt` ("leitos de internação") dizem mais que o dado, que soma todos os tipos de leito do CNES; (2) "quem trabalha em mais de um local conta uma vez só" deve dizer que a contagem é aproximada por nome.

## Deferred from: code review of 25-6c-fonte-em-massa-do-datasus-para-a-rede-e-a-producao-de-saude (2026-11-08)

- Números do spike não reproduzidos em teste (Porciúncula 28/27 leitos; 695/548/438 profissionais): o registro da story admite que não foram refeitos. Para resolver: `make elt/saude-datasus DRY_RUN=1` local para Porciúncula 2025-12 e comparar com o spike.
- `main()` e a proteção do `--dry-run` (`engine is None` sem gravação) sem teste: baixo risco, a carga é manual e local (Regra 15). Um teste pequeno do guard basta se quiser cobrir.
- SIA (`PA_UFMUN`) e SIH (`MUNIC_MOV`) usam o município do estabelecimento, e a tela divide por moradores; mês reprocessado retroativamente no DATASUS não é relido (padrão: 4 últimas competências). Decidir na Story 25.10, junto com a Regra 27 (rotular na tela o dado que não é do morador).

## Deferred from: topo de /saude da Story 25.10 (2026-11-08)

- Régua externa para a produção do SUS: mediana das cidades da UF, calculada dinamicamente (Regra 23), via extrator (os arquivos do DATASUS já trazem todas as cidades da UF), dbt e query. Sem ela, atendimentos e internações por mil moradores não dizem se é muito ou pouco, e por isso saíram do topo. Ressalva para a story: cidade polo atende gente de fora e distorce a comparação; o texto da comparação precisa dizer isso. Backfill de anos anteriores continua descartado (decisão do Julio).

## Deferred from: code review da story 25.10 (2026-11-08)

- Revisão de texto pelo `editor-cidadao` dos textos novos de /saude (perguntas do topo, frase de período, avisos, modal de detalhes): fica para a story 25.11.
- "Por mil moradores" ainda existe no "Ver detalhes" da rede do SUS e no DTO/mart de produção (`SaudeProducaoSusAnoDTO`, `SaudeRedeAnoDTO`); a tela de produção já não usa. Decidir se remove do mart e das queries.

## Deferred from: revisão contábil dos acordos de parcelamento da previdência, story 25.11 (2026-11-09)

- `fct_previdencia_cadprev_metricas` identifica o fundo pelo nome do fornecedor com `ilike '%sigla%'` (além do CNPJ de `dim_portais` e de "rpps"): uma sigla curta (por exemplo "PREV") casaria fornecedor sem relação com o fundo. Hoje (NATPREVI e CAPREM) não há falso positivo. Para resolver: priorizar o CNPJ e deixar a sigla como último recurso, com teste de município novo. Severidade baixa; dbt só no banco local (Regra 15).
- `toCadprevDTO` (`packages/db/src/queries/historia-previdencia-metrics.ts`) fixa `elemento: "71"` e o texto de fallback "Parcelamento de Dívida Previdenciária (Elemento 71)"; o código do elemento deveria vir do mart. Severidade baixa.
- NÃO VERIFICADO: se o `pago` do mart inclui pagamentos de restos a pagar (empenho de anos anteriores pago no ano consultado). O título da tela diz "pagou em {ano}". Conferir em `fct_despesas` o ano usado para `pago`.
- NÃO VERIFICADO: base legal dos parcelamentos (qual lei autoriza e em que condições), para `jurista-fiscal`. A tela não cita lei hoje.

## Deferred from: code review of spec-fix-farmacia-sentinela-insulina-nph-regular (2026-11-09)

- NÃO VERIFICADO (medium): os prefixos do seed `seed_farmacia_medicamentos_sentinela` (`insulina humana nph`, `insulina humana regular`) podem não casar nomes reais como "INSULINA NPH 100 UI". Conferir em `raw.estoque` no banco local; se divergirem, o card `insulina` mostra estoque e NPH mostra "sem registro".
- A lista de substâncias relacionadas (sem detemir e bifásicas) não cita fonte (RENAME/ANVISA). Validar com fonte oficial antes de ampliar.

## Deferred from: code review (2026-11-09) — feature/general-refinements (e6a57a3f..HEAD)

- Rodapé perdeu a atribuição de fonte "Dados extraídos do Portal da Transparência oficial da {portalName}" (antes no ribbon, em todas as páginas). Será resolvido na story 23-8 (decisão do Julio). `apps/web/components/global-footer.tsx`.
- Topbar mobile (linha 2: seletor de município + exercício + slot do Consolidado) pode estourar em 320–360px. Severidade medium, não verificada: conferir no navegador em 320, 360 e 390px com nome longo de cidade. `packages/ui/src/components/sidebar.tsx` (~397-430).

### DW-33: "N servidores na folha de mês" soma `total_profissionais` do mart de regime, que é `count(*)` de `fct_pessoal` (linhas mensais) por ano.
origin: spec-deferred 0bacf7ce41ee
location: apps/web/app/[portalSlug]/loader.ts:339
source_spec: `spec-27-5-ajustes-da-home-e-do-layout-resumo-nos-atalhos-compartilhar-a-pagina-sidebar-recolhivel.md`
reason: `fct_pessoal_regime_metricas` agrega por ano sem filtrar o mês; se a fonte tiver vários meses, o número é pessoa-mês, não servidores. A página `/pessoal` usa a mesma soma, então hoje os dois batem. Banco local não respondeu para confirmar a granularidade (`count(distinct mes)` por ano em `fct_pessoal`).
status: open

### DW-34: Teste da query de origem não exercita dados reais no banco de testes (vazio).
origin: spec-deferred db26efc5a861
location: packages/db/src/queries/__tests__/receitas-extra-metrics.spec.ts
source_spec: `spec-23-7-origem-das-entradas-fora-do-orcamento-em-receitas.md`
severity: low
reason: postgres_test é construído só com tabelas raw vazias (regra 21); a query foi validada contra o banco local 5544.
status: open

### DW-35: Não há spec de página para /receitas cobrindo o bloco.
origin: spec-deferred f0a573b07673
location: apps/web/app/[portalSlug]/receitas/page.spec.tsx
source_spec: `spec-23-7-origem-das-entradas-fora-do-orcamento-em-receitas.md`
severity: low
reason: Cobertura em view-model.spec.ts e no spec do componente; página não renderizada de ponta a ponta.
status: open

## Deferred from: code review of story 23-1 (2026-11-12)

- Cruzamento total portal x fonte em `fct_coletas_por_fonte`: portal que não usa uma fonte (ex.: sem farmácia/ObrasGov) fica permanentemente `sem_registro`, o que a 23.2 pode ler como atraso. Decisão: adiar; resolver ao calcular o frescor na 23.2 (talvez status `nao_aplicavel`). [elt/transform/models/marts/fct_coletas_por_fonte.sql]

- source_spec: `_bmad-output/implementation-artifacts/spec-23-4-selo-fonte-verificado-em-e-pagina-como-atualizamos.md`
  summary: Unificar a data do rodapé global ("Dados extraídos em", de `dataExtracao`) com a query de frescor da 23.2 e trocar o texto para "verificado em".
  evidence: Decisão do Julio (2026-11-13, opção a): o rodapé é client e global, e trocar a origem da data mexe no layout raiz; a 23.4 só acrescenta o link e remove o ponto verde.

- source_spec: `_bmad-output/implementation-artifacts/spec-23-4-selo-fonte-verificado-em-e-pagina-como-atualizamos.md`
  summary: Atualizar `stg_coletas__registro_coletas` e `fct_coletas_por_fonte` no `dbt run` dos alvos de carga avulsa (`make elt/*` que gravam registro de coleta), para a página "Como atualizamos" mostrar a data logo após a carga.
  evidence: Descoberto em 2026-11-13: após `make elt/farmacia-sus` e `make elt/siconfi-rgf` a página continuou "Sem registro" até um `dbt run` do mart, porque o dbt desses alvos não inclui os dois modelos. Decisão do Julio: fora da 23.8b (que mantém dbt completo nos workflows agendados); mexe em vários alvos do Makefile.

## Deferred from: code review of spec-23-5-reportar-erro-grava-relato-no-banco-com-a-rota-da-pagina (2026-11-13)

- `grant_readonly.sql:54`: `read_only` recebe SELECT/INSERT/UPDATE/DELETE e política `FOR ALL USING (true)` em `feedback_reports` (e-mails de cidadãos); grant é pulado em silêncio se rodar antes da migração 005; nenhum teste executa o script. Antes de produção: conferir INSERT como `read_only` após o grant e avaliar papel só de INSERT.
- Relatos sem triagem: só existe `registerFeedbackReport`; nada lê, notifica ou muda `status`, embora o modal diga que a equipe lê os relatos. Precisa de story própria.

- source_spec: none
  summary: Campo ausente na fonte aparece como "—" com explicação (nunca `0` nem `R$ 0,00`) nos blocos existentes, com teste em um bloco real e lista dos blocos auditados (parte "ausente é —" da Story 23.3).
  evidence: Separado da carga segura da 23.3 por decisão do Julio (2026-11-13): é auditoria de UI/view-model independente do loader, com revisão do `contador-publico` e do `editor-cidadao`, e pode ser entregue em PR própria.

- source_spec: `_bmad-output/implementation-artifacts/spec-23-3-carga-segura-parar-e-avisar-em-vez-de-gravar-dado-errado.md`
  summary: No workflow de ingestão, portal sem `data/raw_runs/$portal` só loga "Pulando load" e não reprova o job.
  evidence: comportamento anterior à story 23.3, apontado na revisão; uma extração que não gerou diretório passaria como verde.


- source_spec: `_bmad-output/implementation-artifacts/26-6-fiorilli-em-raw-fiorilli-tabelas-restantes-numa-story-so.md`
  summary: Desempatar de forma explicita o `distinct on` do perfil do fornecedor em `fct_despesas` (restos a pagar), por exemplo pela chave do empenho.
  evidence: 244 linhas de restos a pagar mudaram `funcao`/`subfuncao`/`elemento` apos a migracao da 26.6 por empate (mesmo ano e data de empenho, subfuncao 361 e 364); defeito anterior, a ordem fisica mudou. Resolver antes do fechamento da epic 26, pois a migracao de producao pode reordenar de novo.

- source_spec: `_bmad-output/implementation-artifacts/28-21-fontes-em-lote-uma-leitura-para-todas-as-cidades.md`
  summary: Story 28.21b: SICONFI só com o delta (RGF do período fechado, teto de paralelismo, `Retry-After`), sondagem do MSC com 3 a 5 simultâneas e do limite acima de 8, MSC opção 2 (`MONTHS`, 3 últimos meses), carga histórica única do MSC com custo medido, e lacunas de pesquisa (SIOPE Olinda, BNAFAR, ComprasGov x PNCP, PNCP por data).
  evidence: decisão do Julio (2026-12-02) de dividir a 28.21 em a e b; a b depende de sondagem que pode mudar o desenho e roda na mesma branch. Andamento (2026-12-03): delta do RGF, teto de 3 workers, `Retry-After` e MSC opção 2 travada por teste implementados; ComprasGov x PNCP e PNCP por data baixados (API do PNCP saiu na 28.22); sondagem feita (MSC limpa com 3 e 5 simultâneas; teto na 28.21c); SIOPE Olinda e BNAFAR documentadas com resposta parcial, sem nova sondagem.

- source_spec: none
  summary: Pendências (b) duplicação de compras em `int_licitacoes` e (c) Porciúncula sem as 43 compras da Licitanet: resolvidas na story 28.22 (implementada e mesclada em `feature/epic28` em 2026-12-03; a pendência (b) fecha como "não é duplicata": amostra dos 12 grupos locais de número igual entre ComprasGov e lista, todos em Natividade 2026, mostrou objeto, modalidade e valor diferentes em cada par, ou seja, compras distintas que dividem o número da modalidade; chave normalizada de número+ano, usada só contra a lista municipal, e licitação derivada dos empenhos); a API do PNCP sai do pipeline na mesma story, e os alertas de preço (`desagio_extremo_inexequibilidade`, `desconto_nulo_pregao`) foram removidos (alertas de preço removidos, não mais vazios).
  evidence: decisão do Julio (2026-12-02) de desligar o PNCP; conferido em leitura do código pelo orquestrador da epic 28. Descartados na mesma conferência: aviso ao cidadão (os textos de estado vazio da home e do radar não citam preço nem licitações) e soma de itens/anomalia de desconto (`compras-pncp.ts` filtra `origem = api_pncp`, então ficam vazias sem perda de tela). Alertas de preço vazios já registrados em `docs/atualizacao-de-fontes-e-copia-raw.md`.

- source_spec: 28-22-licitacao-derivada-dos-empenhos.md
  summary: Enriquecimento de `int_licitacoes` casa a lista municipal com o ComprasGov por `numero_compra = licitacao_numero` (ou processo/edital). O número do ComprasGov conta compras dentro da modalidade; o da lista municipal é o do processo. Se uma cidade futura tiver os dois iguais, a licitação real recebe o objeto de outra compra (`fonte_objeto = 'pncp'`). Salvaguarda possível: exigir `modalidade` compatível, ou valor e data próximos, quando o casamento for só por número.
  evidence: verificado no banco local em 2026-12-02: 0 licitações municipais enriquecidas pelo ComprasGov em Porciúncula e Natividade, por qualquer das três regras, então não há objeto errado hoje. Sem pares para calibrar a regra. A chave normalizada deixou de ser usada contra o ComprasGov na 28.22 (3 falsos positivos em Natividade); o anti-join da derivada contra o ComprasGov foi retirado.

- source_spec: `_bmad-output/implementation-artifacts/28-21b-siconfi-so-delta-e-sondagem-do-msc.md`
  summary: Baixa das lacunas de pesquisa "ComprasGov x PNCP" e "PNCP por data" da 28.21b: perderam o sentido porque a API do PNCP saiu do pipeline na 28.22. SIOPE Olinda e BNAFAR ficaram documentadas (28.21c).
  evidence: 28.22 mesclada em `feature/epic28` em 2026-12-03; compras vêm do ComprasGov e da lista municipal, sem origem `api_pncp`.

- source_spec: `_bmad-output/implementation-artifacts/28-23-empenhos-do-processo-e-link-pncp-com-municipio.md`
  summary: Consulta de empenhos do processo usa regex em toda `fct_despesas` a cada abertura do modal.
  evidence: revisão da 28.23 (2026-12-03), adiado por decisão do Julio; coluna pré-calculada (chave e ano do processo) em `fct_despesas` evitaria o regex; medir antes.

- source_spec: `_bmad-output/implementation-artifacts/28-23-empenhos-do-processo-e-link-pncp-com-municipio.md`
  summary: Custo do mart `fct_licitacoes_busca` no full-refresh.
  evidence: revisão da 28.23 (2026-12-03), adiado por decisão do Julio; filtrar `ano >= 2021` e pôr teto no `string_agg` das descrições; medir o build antes de mudar.

- source_spec: `_bmad-output/implementation-artifacts/28-23-empenhos-do-processo-e-link-pncp-com-municipio.md`
  summary: Nome da coluna `busca_fts` abrevia a métrica (Regra 9).
  evidence: revisão da 28.23 (2026-12-03), adiado por decisão do Julio; renomear para nome explícito em story própria.

- source_spec: `_bmad-output/implementation-artifacts/28-23-empenhos-do-processo-e-link-pncp-com-municipio.md`
  summary: Mapeamento de portal triplicado nas rotas e loaders de licitações.
  evidence: revisão da 28.23 (2026-12-03), adiado por decisão do Julio; centralizar em um helper da camada de dados.

- source_spec: `_bmad-output/implementation-artifacts/28-23-empenhos-do-processo-e-link-pncp-com-municipio.md`
  summary: Singular "1 processos" e estado vazio da seção de compras derivadas.
  evidence: revisão da 28.23 (2026-12-03), adiado por decisão do Julio; ajustar plural e texto do estado vazio.

- source_spec: `_bmad-output/implementation-artifacts/28-23-empenhos-do-processo-e-link-pncp-com-municipio.md`
  summary: `onTotalCarregado` de `EmpenhosDoProcessoTable` não é estável (depende do chamador memoizar).
  evidence: revisão da 28.23 (2026-12-03), adiado por decisão do Julio; estabilizar com ref ou exigir `useCallback`.

- source_spec: `_bmad-output/implementation-artifacts/28-23-empenhos-do-processo-e-link-pncp-com-municipio.md`
  summary: Falta teste de `observarUrl={false}` em `LicitacoesEmAndamentoSection`.
  evidence: revisão da 28.23 (2026-12-03), adiado por decisão do Julio; cobrir que a URL não muda quando desligado.

- source_spec: `_bmad-output/implementation-artifacts/28-23-empenhos-do-processo-e-link-pncp-com-municipio.md`
  summary: Hipótese: mesmo número e ano em modalidades diferentes na mesma empresa viram uma derivada só.
  evidence: revisão da 28.23 (2026-12-03), adiado por decisão do Julio; verificar no dado real; o agrupamento de `int_licitacoes` não usa modalidade.

- source_spec: `_bmad-output/implementation-artifacts/28-21c-teto-rgf-e-msc-concorrente.md`
  summary: Os tetos 3 e 5 estão escritos à mão nos textos de `--workers` (`atualizar_fontes_nacionais.py` e `run_national_sources.py`), em `plan_phases` e no docstring; derivar das constantes `SICONFI_RGF_MAX_CONCURRENCY` e `SICONFI_MSC_MAX_CONCURRENCY`.
  evidence: revisão da 28.21c (2026-12-04), adiado; trocar a constante deixa esses textos defasados.

- source_spec: `_bmad-output/implementation-artifacts/28-21c-teto-rgf-e-msc-concorrente.md`
  summary: `test_msc_nunca_roda_junto_com_outra_fonte` só rastreia comandos com `--only`; estender às fases de ComprasGov, UF e PNCP.
  evidence: revisão da 28.21c (2026-12-04), adiado; hoje o teste pega a MSC misturada com fontes por cidade, mas não com essas três fases.

## Deferred from: code review (2026-12-04)

- `packages/db/src/queries/obras.ts` — `id_projeto` com `%` ou `_` age como curinga no `LIKE` das buscas por obra. Pré-existente (a refatoração só moveu o texto para o CTE); `strpos` evitaria.
- `elt/transform/models/marts/fct_farmacia_estoque.sql` — nenhum teste confere o índice `(portal_slug, status_conformidade)` em `pg_indexes`; em `test_mode` o mart é view e o índice é ignorado. Exigiria build não-test_mode.
- `packages/db/src/queries/obras.ts` (`getContratosPorObrasBatch`) — mover o vínculo obra↔contrato para um mart dbt `fct_obras_contratos` (`portal_slug`, `id_projeto`, `contrato_id`, `tipo_vinculo` = `numero_obra` | `id_no_texto` | `projeto_no_texto`, mais `licitacao_ano` já resolvido). Hoje a regra de negócio roda por requisição em TypeScript (≈270 mil `LIKE`, ~272 ms mesmo após normalizar o texto uma vez); no mart rodaria uma vez por build e a query viraria um join por índice, com testes unitários dbt por tipo de vínculo (regras 14 e 22). Custo: mart novo com yml/contrato/testes, query reescrita, reconstrução em produção antes do deploy do web (exige autorização) e prova de equivalência lado a lado (roteiro com tabelas temporárias já usado na revisão); preservar a ordenação e o `DISTINCT ON (obra, contrato_numero)`. Decisão de 2026-12-04: feito como mudança separada, medindo no local antes e depois.

- source_spec: `_bmad-output/implementation-artifacts/spec-populacao-abaixo-de-cada-cidade.md`
  summary: A soma de habitantes da região (`populacaoResidenteTotal`) é parcial quando só parte das cidades tem população, mas aparece ao lado do total de cidades sem aviso.
  evidence: `sumPopulation` em `packages/db/src/portais-agrupamento.ts` soma só quem tem dado. Hoje as 92 cidades têm 2025, então não ocorre; passa a ocorrer ao cadastrar cidade sem população na fonte. Decidir com o Julio: ocultar a soma quando incompleta ou marcar como parcial.
