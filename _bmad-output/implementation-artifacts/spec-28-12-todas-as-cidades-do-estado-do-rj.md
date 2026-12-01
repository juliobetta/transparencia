---
title: 'Todas as cidades do estado do RJ com dados federais e estaduais (carga por ondas)'
type: 'feature'
created: '2026-11-28'
status: 'ready-for-dev'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/planning-artifacts/epics.md'
  - '{project-root}/_bmad-output/implementation-artifacts/epic-28-context.md'
  - '{project-root}/_bmad-output/implementation-artifacts/spec-28-7-mais-cidades-do-rj-so-com-dados-federais-e-estaduais.md'
  - '{project-root}/_bmad-output/implementation-artifacts/viabilidade-28-7-noroeste-fluminense.md'
  - '{project-root}/docs/rodada-cidades-sem-provedor.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** o portal tem 13 das 92 cidades do RJ. A 28.7 provou o caminho no noroeste (lotes, relatório, regras de sanidade), mas o cadastro corta por mesorregião inteira, a rodada de SIOPS/ObrasGov custa horas por cidade, a MSC é o gargalo, nada diz ao Julio quais cidades têm dado bom o bastante para ir ao ar, e as cidades grandes (volume e portal próprio) não foram tratadas à parte.

**Approach:** cadastrar e carregar as 79 cidades restantes **por ondas de mesorregião do IBGE, das menores às maiores**, com as cidades acima do corte de população **fora das ondas e por último**. Cada onda: `--dry-run` confirmado pelo Julio, rodada local retomável, relatório de viabilidade, reconferência da sanidade da RCL e leitura no painel interno de qualidade. Todas entram **sem provedor municipal** (`base_host` vazio), só com dados federais e estaduais. Ajustes de extração (SIOPS por UF; ObrasGov por UF só se a rodada exigir) e o plano de produção entram como código/documento; **nenhuma carga em produção** nesta story.

## Boundaries & Constraints

**Always:** Regras 9, 10, 12, 15 (só 5544/5545 locais; a rodada é do Julio), 19, 23 (a lista de cidades, o corte e as mesorregiões são argumento de execução ou dado do IBGE, nunca constante; `join`/`group by` com `portal_slug`), 25, 27. Textos de tela passam pelo editor-cidadao; norma pelo jurista-fiscal; leitura contábil pelo contador-publico. Identificadores novos em inglês. Correção sempre genérica, com fixture sintética sem nome de cidade.

**Never:** lista de mesorregiões, cidades ou população no código; `if` por município; alterar `itaperuna-rj`, `porciuncula_prefeitura`, `natividade_prefeitura` e as 10 cidades da 28.7; ajustar seed de qualidade para "fazer passar" uma cidade; recarregar anos anteriores do PNCP em produção (decisão do Julio: PNCP segue a janela de 12 meses + incremental da 28.15); seletor/agrupamento de cidades na UI (é a 28.18); rodar extração, carga ou dbt fora do local; push; commit (o orquestrador commita).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Onda normal | `--mesorregiao <id>` + corte de população | tabela do `--dry-run` só com cidades abaixo do corte; cadastro idempotente | conflito de slug pulado com log |
| Cidade acima do corte | população > corte | aparece no dry-run como `adiada_grande`, não é gravada | listada no resumo da onda |
| Mesorregião inexistente | id inválido | recusa com mensagem do IBGE | exit ≠ 0, nada gravado |
| SIOPS por UF, uma cidade sem indicador | lote da UF | cidades completas gravadas; a falha é registrada **só da cidade** (regra tudo-ou-nada vale por cidade) | status `erro` no JSONL, onda segue |
| MSC rate-limited | HTTP 429 ou timeout | runner pausa e retoma da cidade/mês pendente | nunca paraleliza a MSC |
| Cidade sem CNPJ da Prefeitura | `cnpj_prefeitura` vazio | PNCP `sem dado` com motivo; vira linha no relatório | rodar `propose_cnpj_prefeitura` por onda |
| Cidade com dado ausente em seção | fonte vazia | tela mostra a lacuna (28.2/28.9/28.16), nunca "0" nem "dentro do limite" | achado no painel |

## Decisões do Julio (2026-11-28, seguindo a análise da Mary)

1. **Cidades grandes:** corte em 200 mil habitantes (14 cidades, ~75% da população do RJ). Todas são carregadas localmente em qualquer cenário. A publicação é decidida cidade a cidade pela régua do item 3: publica só com a página dizendo com clareza o que a cidade tem e não tem (cobertura da 28.2/28.9); quem não passar na régua fica carregada e não publicada, como exceção registrada no relatório da onda.
2. **Painel de qualidade:** consulta SQL versionada e relatório Markdown por onda; rota interna na web só se o volume pedir.
3. **Régua de "fica no ar":** piso objetivo por cidade: RGF e SIOPS presentes e nenhum `dado_a_conferir` aberto sem classificação. "Presente" = série esperada para a periodicidade da cidade (RGF semestral não é ausência) e o período mais recente dentro do prazo esperado. Classificação do período marcado em snake_case: `erro_da_fonte`, `variacao_real`, `indeterminado` (indeterminado não passa). Exceções caso a caso ficam registradas no relatório da onda. A régua é critério de publicação do portal, não certificação contábil; limitações aceitas (risco de falso negativo, ex.: pessoal a 88,5% em Miracema 2024p2) constam no relatório.
4. **Sitemap e OpenGraph:** só medir na 28.12 (nº de URLs e tempo do build local); correção na 28.18.

**Ajustes do contador-publico (revisão, não substitui contador CRC):** (a) SIOPS por UF casa a linha do TABNET com o cadastro pelo `cod_ibge` (6 dígitos) e grava sempre com `portal_slug` na chave; nunca grava linha de cidade fora da onda; (b) "tudo ou nada" por cidade = todos os indicadores esperados de todos os anos da onda, senão nada daquela cidade; (c) quando as duas vias do 3.1 divergem acima do limiar, a cidade passa na régua só com a nota de divergência já exibida; (d) o corte de 200 mil é parâmetro de volume do portal, sem base legal, e a população do corte (Censo) não é a do art. 63 da LRF; (e) SIOPE entra no relatório como indicador desejável, não como piso.

</frozen-after-approval>

## Code Map

- `elt/scripts/registrar_municipio.py:395` (`registrar_lote`), `:153` (`fetch_municipios_da_mesorregiao`), `:167` (`fetch_populacoes`), `:471` (`format_batch_table`) -- cadastro em lote já com `--mesorregiao`, `--dry-run`, população por SIDRA 4714; **falta** filtro por população (`--populacao-maxima`/`--populacao-minima`) e status `adiada_grande`.
- `elt/scripts/propose_cnpj_prefeitura.py` -- `--apply` grava só `novo`; o PNCP (28.15) exige `cnpj_prefeitura`; o cadastro **não** o preenche.
- `elt/scripts/run_national_sources.py` (`SOURCES`, `run_round`, `--workers` máx. 8, `--limit`, `--incremental`, `--months`, pausa de rate limit do PNCP) -- rodada retomável por cidade e fonte em `data/rodadas/fontes-nacionais.jsonl`; `list_portals_without_provider` escolhe os tenants. Reusar; não paralelizar MSC/PNCP.
- `elt/extract/run.py:393-405` -- SIOPS chama `extrair_siops([portal], ...)` com um portal só; `elt/extract/siops.py` (`extrair_siops`, `SiopsExtractor`) já aceita lista.
- `elt/extract/obrasgov.py` -- por cidade (~100 s). Varredura por UF só com necessidade medida (viabilidade §13.3).
- `elt/extract/siconfi_msc.py` -- `--months` mensal (2–3 min/mês para 92 cidades); carga anual ~95 s/cidade (~2,1 h para 79).
- `elt/transform/seeds/seed_constantes_fiscais.csv` (`qualidade_dado`) e `fct_divida_rgf_metricas.sql`/`fct_pessoal_rgf_metricas.sql` -- regras de sanidade da RCL e de pessoal; só reconferir.
- `docs/rodada-cidades-sem-provedor.md` -- runbook da 28.7; estender com ondas. `viabilidade-28-7-noroeste-fluminense.md` -- modelo do relatório por onda.
- `apps/web/app/sitemap.ts`, `getAllPortais()` em `packages/db/src/queries/metadata.ts` -- só medir (OQ 4).

## Ondas (ordem proposta; população IBGE Censo 2022, lista confirmada pelo `--dry-run`)

| Onda | Mesorregião (id) | Cidades (sem as grandes) | Fica para a onda das grandes |
|---|---|---|---|
| 0 | Noroeste Fluminense (3301) | 13, **feita na 28.7** | nenhuma |
| 1 | Centro Fluminense (3303) | 16 | nenhuma |
| 2 | Baixadas (3304) | 9 | Cabo Frio |
| 3 | Norte Fluminense (3302) | 7 | Campos, Macaé |
| 4 | Sul Fluminense (3305) | 13 | Volta Redonda |
| 5 | Metropolitana do RJ (3306) | 20 | 10 cidades (Rio, Duque de Caxias, S. Gonçalo, Nova Iguaçu, Belford Roxo, Niterói, S. J. de Meriti, Petrópolis, Magé, Itaboraí) |
| 6 | Grandes (>200 mil) | 14, à parte | conforme OQ 1 |

Total: 65 nas ondas 1–5 + 14 grandes = 79 novas (92 menos 13).

## Tasks & Acceptance

**Execution (código e documentos):**
- [ ] `elt/scripts/registrar_municipio.py` -- filtro de população por argumento e status `adiada_grande` no resumo -- permite a onda "mesorregião sem as grandes" sem lista fixa
- [ ] `elt/scripts/__tests__/` (teste do cadastro) -- lote com corte, conflito, repetição e IBGE mockado, fixtures sintéticas -- cobre a matriz
- [ ] `elt/extract/run.py`, `elt/extract/siops.py`, `elt/scripts/run_national_sources.py` -- SIOPS por UF: um TABNET por ano para todas as cidades da onda, gravação e falha por cidade -- corta ~55 para ~17 min sem derrubar o lote
- [ ] `elt/extract/obrasgov.py` -- varredura por UF **somente se** a onda 1 mostrar ObrasGov como gargalo -- evita mudança grande sem medição
- [ ] consulta SQL do painel de qualidade (e UI só se OQ 2 = B) -- por cidade: períodos `dado_a_conferir`, séries curtas, fontes ausentes, contratos sem área, cod_ibge órfão -- insumo da decisão "fica no ar"
- [ ] `_bmad-output/implementation-artifacts/viabilidade-28-12-<onda>.md` -- relatório por onda (cidade × fonte, tempo, volume, RCL, achados) -- modelo da 28.7
- [ ] `docs/rodada-cidades-sem-provedor.md` -- runbook por onda: dry-run, `propose_cnpj_prefeitura`, rodada, `dbt`, painel -- passos humanos explícitos
- [ ] `_bmad-output/implementation-artifacts/plano-producao-28-12.md` -- plano próprio (tamanho do banco, tempo do `dbt run`, backup antes, ordem das ondas, sem recarga de PNCP anterior); **não executa** -- Regra 15
- [ ] medição local de tamanho do banco, tempo do `dbt run` com 92 cidades e custo do build (sitemap/OG) -- índices ou partição só com número
- [x] itens herdados da 28.7 -- **verificados em 2026-11-28: todos já resolvidos, nada a fazer** (SIOPS 3.1 duas vias: `035dba66`, `65deca75`; LGPD do `objeto` definitiva: `09306567`; Natividade empresa 0: `e1e1da38`; os 30 testes `coletas_por_fonte`/`cobertura_secao` passam); Miracema 2024p2 segue risco aceito
- [ ] `apps/web` (texto de cobertura da cidade grande, só se a revisão mostrar lacuna) -- aviso do que a cidade tem e não tem, texto pelo editor-cidadao -- condição para publicar via régua
- [ ] `CHANGELOG.md`, `llms.txt` se aplicável; `make test`, `make check`, `make test/ts`, `pnpm typecheck`

**Execution (rodadas humanas, uma por onda 1–6):** `make elt/registrar-municipios MESORREGIAO=<id> DRY_RUN=1` → Julio confirma tabela → grava → `propose_cnpj_prefeitura --apply` → `make elt/national-sources` retomável (`WORKERS` só nas fontes que permitem) → `dbt seed/run/test` local → relatório e painel. Entre ondas: reconferir a regra de sanidade da RCL com o contador-publico (falso positivo vira achado; reabrir o 30% só pela regra da 28.7).

**Acceptance Criteria:**
- Given mesorregião e corte, when roda `--dry-run`, then a tabela lista cidades, brasão, status e `adiada_grande` sem gravar nada e sem literal de cidade no código.
- Given as ondas 1 a 5 concluídas localmente, when o Julio roda `make elt/registrar-municipios` e a rodada, then cada cidade tem tenant `nome-uf`, `base_host` vazio e as seções mostram dado ou lacuna explícita.
- Given falha de uma cidade no SIOPS por UF, when o lote termina, then só essa cidade fica `erro` e as demais estão carregadas e idempotentes.
- Given o fim de cada onda, when o relatório é gerado, then há tabela cidade × fonte, tempo, volume, RCL reconferida e a leitura do painel.
- Given o plano de produção, when revisado, then nenhuma etapa foi executada fora do 5544/5545 e o PNCP não recarrega anos anteriores.

## Implementation Notes

- Régua no código (`elt/scripts/relatorio_qualidade_onda.py`): série curta no RGF de pessoal e divergência entre as vias do 3.1 do SIOPS (limiar da tela, `fct_saude_minimo_constitucional`) entram como motivo explícito; só o arquivo de exceções libera. Decisão de engenharia a confirmar com o contador-publico: série curta bloqueia (a marcação de qualidade não é confiável sem os vizinhos).
- Janela "no prazo": duração da periodicidade em meses de calendário (2, 4 e 6) mais a defasagem do `seed_fontes_coleta`, sem a tolerância, que só entra quando o catálogo não informa a defasagem (hoje o SIOPS) (revisão do contador-publico); prazo legal do SIOPS não verificado.
- "Contratos sem área": o modelo só tem `area_unidade_gestora` nas licitações do TCE; o painel mede licitações do TCE com área `outras`.
- Julio aprovou (2026-11-28) o CSV de classificações propostas das 13 cidades do noroeste (`classificacoes-propostas-28-12-noroeste.csv`: 38 `erro_da_fonte`, 28 `indeterminado`, 3 `variacao_real`). Com isso, 7 das 13 passam na régua; as demais ficam carregadas e não publicadas.
- Wikidata (dry-run da onda 1, 16 cidades com HTTP 429): causa provável, User-Agent de navegador (a Wikimedia limita primeiro o genérico) e chamadas sem intervalo nem retry, sobre um IP que já tinha feito as rodadas da 28.7; não foi possível confirmar por consulta ao vivo. Correção: User-Agent descritivo, consulta serial com intervalo de 2 s, retry com `Retry-After` e, persistindo o 429, cadastro com selo neutro e aviso (`--completar-brasoes` busca o brasão depois).
- Bom Jesus do Itabapoana: os dois CNPJs são válidos e da mesma cidade (cadastro `29112760000172`, "Bom Jesus do Itabapoana Prefeitura", usado pelo PNCP; Tesouro `28812972000108`, "Município de ..."). Divergência benigna, mantido o do cadastro.
- CNPJs da onda 1 conferidos pelo orquestrador na BrasilAPI (16 "Município de X", RJ, ATIVA), e gravados nos 16 `yml` (o seed não tem essa coluna, por isso cadastro e CNPJ foram um commit só).
- Resíduo da MSC com o código de Nova Friburgo: 12.311 linhas de `raw_siconfi.siconfi_msc_patrimonial` com `cod_ibge = 3303401` sob `portal_slug = 'natividade-rj'` (68 meses, 2021-01 a 2026-08, carregadas numa só rodada em 10/10/2026). Causa: a Natividade esteve cadastrada com o código errado (3303401, o de Nova Friburgo) até o commit `daa7162b` (10/10/2026, 23:18); a carga feita nessa janela gravou o código errado e a recarga corrigida não apagou o que ficou. Não é bug do extrator (ele lê o `cod_ibge` do cadastro). Não se repete com a carga de Nova Friburgo, porque a chave inclui `portal_slug` (as linhas dela entram como `nova-friburgo-rj`), mas o resíduo segue sob a Natividade e dispara o aviso de `assert_raw_siconfi_cod_ibge_no_cadastro_do_slug`. Natividade tem 11.577 linhas com o código próprio (3303104), que a limpeza não toca.
- Limpeza no banco local 5544: backup `docker/backups/raw-20261128-013257.dump` feito; contagens conferidas (resíduo 12.311 só em `natividade-rj`; próprias 11.577; total 167.928). O `DELETE` restrito (`portal_slug = 'natividade-rj' and cod_ibge = 3303401`, com rowcount 12.311 verificado dentro do bloco) foi **barrado pelo hook de segurança do projeto** (SQL destrutivo só no banco de teste 5545) e fica **pendente: o Julio roda o script** e confere o resultado.
- Lacuna de teste: a SQL do painel tem teste de fumaça no banco efêmero (sintaxe, colunas e uma linha por cidade); o caso positivo (RGF no prazo, dívida a conferir) exigiria fixtures nos marts, que no teste são views, e não foi coberto.

- **Licitações do TCE-RJ removidas (decisão do Julio, 2026-11-28, pedida nesta sessão):** "não faz sentido exibir as licitações do TCE em lugar nenhum; as outras seções que precisam delas vão ser removidas também; o mais lean possível; depois decidimos o que fazer". Saíram a carga, os modelos (`stg_tcerj__licitacoes`, `fct_tcerj_licitacoes`, `fct_tcerj_completude`, `seed_unidade_gestora_area`), a coluna do relatório, o aviso de completude dos contratos e os blocos de licitações de `/saude` e `/educacao`. Ficam os contratos do TCE-RJ e as emendas federais de "Para fiscalizar". Commits `a329659d`, `a2cf3aac`, `c9603ab5`, `b7285196` (changelog). O orquestrador não pediu isso: a decisão veio do Julio direto na sessão da 28.12. Pendente: renomear `getContratosLicitacoesTce`; tabelas antigas continuam no banco local.
- **Carmo (onda 1), RGF fora do prazo:** não é falha de extração. O extrato do Siconfi mostra que a Prefeitura entregou 2024 T1-T3 e 2025 T1-T2 (todos em out/2025, com atraso) e nada de 2025 T3 nem de 2026; as entregas de 2025 T3 e 2026 listadas são só da Câmara, e a API de dados devolve 0 linhas para o Executivo nesses períodos. Periodicidade quadrimestral. Veredito do relatório mantido (carregada, não publicada) até decisão de exceção.

- **Onda 1 (centro-fluminense), classificações aprovadas:** o Julio aprovou `classificacoes-propostas-28-12-centro.csv` (104 linhas: 67 `erro_da_fonte`, 1 `variacao_real`, 36 `indeterminado`) e decidiu manter `indeterminado` bloqueando a publicação, sem alteração. O contador-publico revisou: OK, com a ressalva de que as 39 diferenças de limite não foram recalculadas contra o Siconfi. Relatório final (`relatorio-qualidade-28-12-centro.md`): 8 publicam (cantagalo, cordeiro, paraiba-do-sul, santa-maria-madalena, sao-sebastiao-do-alto, sapucaia, trajano-de-moraes, tres-rios) e 8 ficam carregadas e não publicadas (areal, bom-jardim, carmo, comendador-levy-gasparian, duas-barras, macuco, nova-friburgo, sumidouro).

- **Onda 2 (baixadas litorâneas), aprovações do Julio (2026-11-28, via orquestrador):** (1) textos novos da régua aprovados (sem "só a Prefeitura pode corrigir…", "períodos próximos", "outros"); (2) `classificacoes-propostas-28-12-baixadas.csv` aprovado como está (7 linhas: 3 `erro_da_fonte` de dívida em Arraial do Cabo, Iguaba Grande e São Pedro da Aldeia; 4 `indeterminado` de Silva Jardim); (3) exceção do SIOPS 3.1 de Araruama aprovada (`excecoes-28-12.csv`): 3.1 de 2025 diverge (consulta por ano 21,14% e TABNET 72,16%, 51,02 pp, limiar 10 pp), mínimo de 15% cumprido, nota de divergência na tela; 2024 fica oculto pela régua por ano recente; o TABNET de 2024 (211,27%) é implausível, suspeita de erro da fonte. Silva Jardim segue `carregada_nao_publicada` (3.1 de 2025 + 2 períodos de 2025 `indeterminado`). Cabo Frio fica para a rodada das grandes. Vereditos finais das 38 cidades das ondas 0, 1 e 2 pela régua por ano recente: 29 `publica`, 1 `publica_por_excecao` (Araruama), 8 `carregada_nao_publicada` (Carmo, Laje do Muriaé, Miracema, Nova Friburgo, Santo Antônio de Pádua, São José de Ubá, Silva Jardim, Sumidouro; Pádua e Sumidouro mudaram depois, veja abaixo). Exceções do SIOPS 3.1 de 2025 aprovadas pelo Julio depois (`excecoes-28-12.csv`, que agora guarda as exceções de todas as ondas): Santo Antônio de Pádua (consulta por ano 75,15% e TABNET 102,49%, 27,34 pp, o TABNET acima de 100% é suspeito; 2024 com 23,14 pp fica oculto; mínimo de 15% cumprido com 20,39%) e Sumidouro (44,97% e 55,60%, 10,63 pp, passa só 0,63 pp do limiar de 10 pp, caso de borda; mínimo cumprido com 31,36%); nota de divergência exibida na tela nos dois casos. Vereditos finais atualizados das 38 cidades: 29 `publica`, 3 `publica_por_excecao` (Araruama, Santo Antônio de Pádua, Sumidouro) e 6 `carregada_nao_publicada` (Carmo, Laje do Muriaé, Miracema, Nova Friburgo, São José de Ubá, Silva Jardim).

## Spec Change Log

- **2026-11-28, régua "fica no ar" só olha o ano recente (decisão do Julio, via orquestrador).** Substitui, no que for contrário, o item 3 das decisões (o texto congelado fica como histórico). Palavras do Julio: "casos como esses de anos anteriores não devem ser critério para bloquear a cidade; somente se acontecer no ano atual. Para os anos anteriores, simplesmente não exibimos os dados na tela caso estejam fora dos critérios; em vez disso, exibimos uma mensagem para o usuário saber o motivo." Regras abaixo em "Régua por ano recente". Motivo: 8 cidades das ondas 1 e 2 (Silva Jardim, Bom Jardim, Sumidouro, Macuco, Comendador Levy Gasparian, Areal, Nova Friburgo, Duas Barras) estavam bloqueadas por períodos antigos.

- **2026-11-29, pendências da onda 4 (Norte Fluminense), sem bloquear a publicação.** (a) `saude_datasus` falhou nas 7 cidades (carapebus, cardoso-moreira, conceicao-de-macabu, quissama, sao-francisco-de-itabapoana, sao-fidelis, sao-joao-da-barra) por timeout no FTP do DataSUS (`PARJ2607a.dbc` e `RDRJ2607.dbc`, 5 tentativas); refazer depois com o mesmo comando das fontes, quando o FTP estiver estável. Por isso o relatório mostra `saude_producao` e `saude_rede` como fontes ausentes nas 7. (b) Saldo de caixa de Quissamã em jun/2023 (R$ 69 mi em `fct_saldo_caixa_siconfi`, contra cerca de R$ 240 mi em dez/2022 e dez/2023): investigar se é lançamento parcial da fonte. A MSC de Quissamã tem 118.413 linhas por causa da conta 111110200 enviada por conta bancária em 2021 e jul-set/2022; é padrão da fonte (mesmo padrão em arraial-do-cabo e iguaba-grande), sem duplicata.

- **2026-11-30, prazo da régua sem folga do ano corrente e lacuna de fonte (decisão do Julio, via orquestrador; revisão do contador-publico e do jurista-fiscal).** (a) `periodo_no_prazo` passa a valer por fim do período + duração + prazo para todas as granularidades, sem a folga "período do ano corrente conta como no prazo" (supera a decisão de 2026-11-28 sobre o ano corrente). (b) RGF carregado e vencido deixa de bloquear quando o SIOPS e ao menos uma entre MSC e SIOPE (TCE estadual fora) estão no prazo: `publica_por_lacuna_de_fonte`, com o aviso `rgf_ausente` nas telas de pessoal e dívida; a decisão mora em `fct_qualidade_por_cidade.rgf_carregado_e_vencido`. (c) A exceção do SIOPS cobre só a divergência do 3.1. (d) `prazo_regua_dias` = 60 dias para SIOPS e SIOPE na coluna nova de `seed_fontes_coleta` (parâmetro metodológico NÃO VERIFICADO; LC 141/2012, art. 39, §3º delega o prazo ao Ministério da Saúde e a portaria não foi verificada; prazo do FNDE para o SIOPE também pendente), com base na medição de 2026-11-30 em 78 cidades (detalhe em `docs/rodada-cidades-sem-provedor.md`). Contagem com data de referência 2026-11-30: 56 publica, 10 publica_por_excecao, 2 publica_por_lacuna_de_fonte, 10 carregada_nao_publicada (antes da correção do bloqueante do review). **Lembrete: reavaliar no fim de dezembro; em 2026-12-30 vencem 37 cidades de SIOPS e 54 de SIOPE (e em 2027-03-01 outras 34 e 6).**

## Review Triage Log

## Régua por ano recente (2026-11-28; recomendação da Mary, pendente de aprovação do Julio nos itens marcados)

1. **"Ano recente" (precisa do OK do Julio):** não é o calendário. É o último exercício **com dado do RGF da própria cidade** (`ano_referencia` = maior ano do RGF da cidade, calculado, nunca literal) mais os `N-1` anteriores. `N` é parâmetro: `seed_constantes_fiscais` (`dominio = 'qualidade_dado'`, chave `anos_recentes_que_bloqueiam`). Recomendação: `N = 2` (exercício mais recente + o anterior), porque o ano corrente costuma ter 1 ou 2 quadrimestres e a leitura estrita ("só 2026") esconderia 2025 sem que a cidade seja punida nem a tela avise. `N = 1` é a leitura literal do Julio; troca de valor, sem código. Cidade sem RGF no ano de referência continua bloqueada por "fora do prazo" (ex.: Carmo).
2. **Tela, período antigo fora do critério:** não mostra o número (célula, série, card, percentual); mostra o motivo em linguagem do cidadão, sem acusar a Prefeitura. Texto-base (editor-cidadao revisa): "Não mostramos este período: os valores enviados ao Tesouro Nacional são inconsistentes entre si. Os demais períodos continuam disponíveis." Aparece no lugar do dado e uma vez no resumo da página, com a contagem de períodos ocultos. Gráfico com lacuna (linha interrompida, sem interpolar). Hoje a tela já troca o número por "a conferir" (`apps/web/lib/dado-a-conferir.ts`, `divida-lrf.ts`); a mudança é o texto do motivo e o resumo, a verificar na leitura dos componentes.
3. **Escopo (precisa do OK do Julio no SIOPS):** vale para `dado_a_conferir` do RGF (dívida e pessoal) e para a divergência entre as vias do 3.1 do SIOPS. No SIOPS, ano antigo divergente deixa de bloquear e a tela oculta o 3.1 daquele ano com a mesma mensagem; divergência no ano recente continua só passando com exceção. Série curta no RGF de pessoal continua bloqueando (afeta a regra dos vizinhos do ano recente).
4. **Continua bloqueando:** `dado_a_conferir` sem classificação que resolva em ano recente; RGF ou SIOPS ausente, vazio ou fora do prazo; série curta; `cod_ibge` ausente ou repetido.
5. **Relatório e runbook:** veredito recalculado só com os períodos do ano recente; nova coluna "períodos ocultos por ano anterior" (lista cidade, ano, período, classificação) para o Julio ver o que a tela esconde; runbook §5 e o texto da régua em `docs/rodada-cidades-sem-provedor.md` reescritos.
6. **Classificações já aprovadas:** `erro_da_fonte` e `variacao_real` não mudam e seguem valendo (os CSVs ficam). `indeterminado` em ano antigo deixa de bloquear e passa a ocultar; `indeterminado` em ano recente continua bloqueando.
7. **Regra 23:** sem literal de cidade, UF ou ano; `ano_referencia` vem dos dados da cidade, `N` do seed.
8. **Risco aceito (contador-publico/jurista-fiscal):** a régua continua critério de publicação do portal, não certificação; ocultar o período não corrige o dado nem afirma erro da Prefeitura, só informa que o portal não o exibe.

## Design Notes

- Ordem das ondas = menor população da mesorregião (sem as grandes) para a maior: Centro (494 mil), Baixadas (868 mil), Norte (921 mil), Sul (1,08 mi), Metropolitana (12,4 mi). Metropolitana fica por último entre as ondas porque concentra 20 das 65 cidades restantes.
- MSC fica serial e no intervalo atual de 1 s (limite de taxa do Tesouro **NÃO VERIFICADO**): ~95 s/cidade, ~2,1 h para as 79, diluídas nas ondas; depois, só `--months` (2–3 min/mês).
- SIOPS por UF: a regra "tudo ou nada" passa a valer **por cidade** (cidade com lacuna não grava nada), não por lote. Revisar com o contador-publico.
- Aviso da cidade sem portal municipal (revisão do editor-cidadao; sem lei citada, jurista-fiscal não se aplica): "Aqui estão os dados que o Governo Federal e o Estado publicam sobre a cidade: saúde, educação, repasses, obras, emendas e contratos acompanhados pelo Tribunal de Contas. As despesas do dia a dia da Prefeitura vêm do portal dela e não estão nesta página. Por isso, algumas seções podem aparecer vazias ou com menos detalhe." Usar só se o texto de cobertura da 28.2/28.9 não disser o mesmo; sem cidade, UF ou ano fixos.
- Cidades grandes têm portal próprio com dado mais rico; página só federal passa impressão de pouco dado (por isso a OQ 1).

## Verification

**Commands:**
- `make test` e `make check` -- expected: verdes
- `make test/ts` e `pnpm typecheck` -- expected: verdes
- `make elt/registrar-municipios MESORREGIAO=3303 DRY_RUN=1` -- expected: 16 linhas, nada gravado

**Manual checks:**
- Julio confirma a tabela do `--dry-run` de cada onda antes de gravar; relatórios por onda em `implementation-artifacts/`.
