# Story 28.20: Atualização das Fontes Nacionais e Cópia dos Dados Raw para Produção

Status: ready-for-dev (spec de planning, 2026-12-01; decisões da seção 6 aprovadas; sem código). Branch: `feature/epic28-story-28-20` (a partir de `feature/epic28`).
Origem: decisão do Julio (2026-12-01), escopo em `epics.md`, "Story 28.20". Dependências: 28.12, 28.18, 28.19 (todas mescladas).

**Regra 15 vale para a story inteira:** nenhum agente roda a ferramenta de cópia contra produção. Os testes usam só o banco efêmero (porta 5545) como destino. A execução em produção é do Julio, passo a passo, pelo `plano-producao-epic-28.md`.

## 1. O que existe hoje (descoberto)

**Orquestrador** `elt/scripts/run_national_sources.py` (`make elt/national-sources`): `SOURCES` = obrasgov, emendas_federais, siops (escopo UF), siope, siconfi_rgf, tce_estadual, pncp (serial, `supports_incremental`), farmacia_sus, siconfi_msc (serial, `supports_months`), saude_datasus (escopo UF). Log JSONL retomável, `--dry-run`, `--workers` (1 a 8, só fontes baratas), recusa `DATABASE_URL` fora de localhost. Lacunas para o objetivo:
- **`comprasgov` não está em `SOURCES`**: roda por `elt/extract/comprasgov.py` (`make elt/comprasgov`, arquivo nacional mensal filtrado por `cod_ibge`, controle em `raw_comprasgov.arquivos`).
- `emendas_estaduais` (por UF, `make elt/emendas-estaduais`) e `inep_censo` (anual) também ficam fora.
- **O log retomável pula o que já terminou `ok`**: uma segunda rodada, semanas depois, não atualizaria nada. Atualização exige log novo por rodada (ou `--force`, que repete tudo, caro).
- O padrão `--portal` é "portais sem provider"; decidido manter (Porciúncula e Natividade ficam fora, seção 6).

**Tabelas raw (banco local, 92 cidades):** ver tabela da seção 3. Todas as chaves únicas são PK. A maioria tem `portal_slug` na PK; as exceções são ComprasGov (tem `cod_ibge`, sem slug), PNCP (nem slug nem IBGE: só `cnpj_orgao`), emendas estaduais e controles por arquivo/UF.

**Como o loader grava (e por que não serve para a cópia):** upsert por PK (`ON CONFLICT DO UPDATE/DO NOTHING`: `run.py`, `pncp.py`, `obrasgov.py`, `comprasgov.py`), ou apaga por `portal_slug` (e `ano`) e reinsere (`emendas_federais.py`, `tcerj.py`, `farmacia_sus.py` nos estabelecimentos). Os loaders consomem arquivos de extração, não linhas de outro banco, e as tabelas de `ordem_linha` (emendas federais, TCE-RJ) têm chave posicional: upsert entre bancos mistura linhas. Conclusão: a cópia é SQL `COPY` filtrado, com regra por tabela, não reuso de loader. Reaproveita-se só a segurança (abaixo).

**Modelo de segurança** `elt/scripts/migrar_slug_portal.py` + `docs/migracao-de-slug-de-portal.md`: `pg_try_advisory_lock` de sessão (`ADVISORY_LOCK_KEY`, linha ~541), recusa pooler em modo transação (porta 6543 ou host com `pooler`; o lock não vale nele) na escrita, `--allow-remote` explícito (linha ~555), foto antes/depois (`table_photo`: contagem e soma das colunas numéricas), `--verify`, atomicidade por schema. **Conexão de produção:** a documentação exige conexão **direta** ao Postgres (host e porta do banco, não o pooler). Não há URL de produção no repositório (`.env.example` só tem o local 5544); o Julio fornece a URL direta na janela.

## 2. Entregável 1: um comando de atualização das fontes nacionais

`make elt/atualizar-fontes [PORTAIS="..."] [FONTES="..."] [WORKERS=3] [DRY_RUN=1] [LOG=...]` → novo `elt/scripts/atualizar_fontes_nacionais.py` (orquestrador fino sobre `run_national_sources.py`; não duplica a lógica de rodada). Banco local por padrão; reusa `assert_local_database`.

**Fases, na ordem (cada fase só começa quando a anterior termina; MSC e PNCP nunca em paralelo, nem entre si nem com o ComprasGov):**
1. **Baratas por cidade, com `WORKERS`:** obrasgov, emendas_federais, siope, siconfi_rgf, tce_estadual, farmacia_sus (dias úteis bastam; ver memória da coleta). Janela de anos: ano corrente e anterior.
2. **Por UF, uma vez por estado:** siops, saude_datasus (já `scope=state`), emendas_estaduais (`--fonte` por UF do cadastro; nova UF cai na regra 28 do dbt-sql).
3. **ComprasGov:** `elt/extract/comprasgov.py` sem `--cod-ibge` (todas as cidades do cadastro). Incremental pelo controle `arquivos` (`last_modified`/`sha256`): só baixa mês cujo arquivo mudou. Primeira carga: 2021-08 ao mês corrente (~3 GB). Obrigatório `DRY_RUN` antes (HEAD, lista de meses).
4. **PNCP, serial:** `--incremental` para cidades com raw existente; janela completa (12 meses) para cidade sem raw.
5. **MSC, serial:** `--months` dos últimos N meses fechados (padrão 3) para quem já tem raw; histórico completo para quem não tem.
6. `inep_censo`: só com `FONTES=inep_censo` (anual, fora do padrão).

**Mudanças necessárias em `run_national_sources.py`:** (a) (sem `--all-portals`: decisão 2); (b) log por rodada (`data/rodadas/atualizacao-AAAAMMDD.jsonl`), retomável dentro da rodada (reexecutar o mesmo comando no mesmo dia continua de onde parou); (c) incluir `comprasgov` como fonte `scope=national` (executada uma vez, não por cidade) ou chamá-lo direto do novo script, o que o dev achar menor; decisão do dev, registrar no spec.

**Relatório final** (`data/rodadas/atualizacao-AAAAMMDD.md`): por fonte e cidade, status (`ok`, `no_data`, `partial`, `failed`, `pulada_por_cnpj_ou_ibge`), linhas **antes e depois** (foto por `schema.tabela` e `portal_slug`/`cod_ibge`/`cnpj`), duração. "Só o que mudou" = diferença de contagem e `arquivos` do ComprasGov inalterados; cidade sem mudança aparece como `sem_novidade`. `DRY_RUN=1` imprime o plano por fase e por cidade e a janela que cada fonte usaria, sem tocar a rede nem o banco.

**Fora de escopo:** fiorilli (provedor municipal), dbt e relatório de qualidade (passos à parte).

## 3. Entregável 2: ferramenta de cópia raw

`elt/scripts/copiar_raw.py` + `make elt/copiar-raw` (sempre com `DRY_RUN=1` por padrão no alvo; escrita exige `EXECUTAR=1`).

### 3.1 Conexões e trava (Regra 15)
- **Origem:** `DATABASE_URL`, que **precisa** ser localhost (reusa `assert_local_database`).
- **Destino:** só por `DESTINATION_DATABASE_URL` (variável de ambiente, nunca argumento de linha de comando: senha no histórico do shell). Sem ela, a ferramenta não roda. Recusa destino igual à origem.
- Destino não localhost exige `--allow-remote` (uso exclusivo de quem executa a janela). Escrita em pooler em modo transação (porta 6543 ou host com `pooler`) é recusada; sem `--allow-pooler` (existe só como o do `migrar_slug_portal`, e a documentação diz para não usar). Leitura (`--dry-run`, `--verify`) funciona em qualquer conexão.
- `pg_try_advisory_lock` (chave própria, distinta da do `migrar_slug_portal`) no destino: segunda execução de escrita falha. `SET lock_timeout` curto no destino; `statement_timeout` desligado só na sessão de cópia.
- **Refator curto de segurança:** mover pooler/lock/localhost para `elt/core/db_guard.py`, usado pelos três scripts; testes do `migrar_slug_portal` e do `run_national_sources` seguem verdes.

### 3.2 Quais schemas e cidades
- **Lista explícita de schemas copiáveis (allow-list no código)**, e teste que **falha se surgir `raw_*` no banco de teste que não esteja nem na allow-list nem na lista de excluídos** (mesmo espírito da regra 28). Excluídos: `raw_fiorilli` (só migração de slug pelo `migrar_slug_portal.py`) e os legados `raw_<slug>` (`raw_porciuncula_prefeitura`, `raw_natividade_prefeitura`).
- Copiáveis: `raw_siconfi`, `raw_siope`, `raw_siops`, `raw_tcerj`, `raw_obrasgov`, `raw_emendas_federais`, `raw_emendas_estaduais`, `raw_farmacia_sus`, `raw_saude_rede`, `raw_inep_censo`, `raw_coletas`, `raw_comprasgov`, `raw_pncp`.
- Cidades: `--portal slug ...` ou `--todas` (as do cadastro `elt/portals/`); `--schema` e `--limit` para lotes. O mapeamento tenant → chave de filtro vem só do cadastro (Regra 23: sem literal).

### 3.3 Regra por classe de tabela (o ponto crítico)

| Classe | Tabelas | Filtro de cidade | Regra |
|---|---|---|---|
| A. `portal_slug` na PK | siconfi (msc_patrimonial 3,1M linhas / 1,3 GB; rgf 349 mil / 164 MB), siope, siops, tcerj (contratos 315 mil / 244 MB; licitacoes), obrasgov (5), emendas_federais (convenios, parcerias, plano_transferencia_especial, por_favorecido, principal), farmacia_sus (coletas, estabelecimentos_cnes, estoque_medicamentos), saude_rede (5), inep_censo, `raw_coletas.registro_coletas` | `portal_slug = cidade` | **Substituição por cidade e tabela só quando o destino não tem nenhuma linha da cidade** (ver 3.4). |
| B. `cod_ibge`, sem slug | `raw_comprasgov.compras`, `itens`, `itens_resultados` (28 mil / 250 mil / 173 mil linhas, 190 MB) | `cod_ibge` do cadastro | Igual à A, com `cod_ibge` no lugar do slug. |
| C. só `cnpj_orgao` | `raw_pncp.compras` (14 mil), `itens`, `itens_resultados` | `cnpj_orgao` normalizado (só dígitos) = `cnpj_prefeitura` do cadastro; `itens` e `itens_resultados` pelo `numero_controle_pncp` das compras copiadas | Igual à A, por CNPJ. O `numero_controle_pncp` embute o CNPJ: sem colisão entre cidades. |
| D. controle e referência, sem cidade | `raw_comprasgov.arquivos` (PK `url`), `raw_emendas_*.arquivos_fonte`, `raw_farmacia_sus.municipios_por_sistema`, `raw_emendas_estaduais.*` (chave `codigo_fonte`, UF) | ver abaixo | `INSERT ... ON CONFLICT DO NOTHING` pela PK; **nunca atualiza** linha existente. |

Regras da classe D (explícitas, pedido da story):
- **`raw_comprasgov.arquivos`:** copia as linhas cujo `url` ainda não existe no destino, **na mesma transação** das tabelas B copiadas. Motivo: sem o controle, a primeira carga em produção rebaixaria os ~3 GB; com ele, o destino enxerga o que já tem. Se a cópia da cidade é pulada (3.4), as linhas de controle dela não entram. O dev confere o significado da coluna `filtro` e registra: se um arquivo foi carregado com filtro diferente do destino, não copiar (relatar).
- **`raw_emendas_estaduais.*` e `arquivos_fonte`:** só as linhas das UFs das cidades escolhidas (mapa UF → `codigo_fonte` pelo `elt/fontes/emendas_estaduais.yml`); `arquivos_fonte` só dos `(codigo_fonte, nome_arquivo)` copiados.
- **`municipios_por_sistema`:** só `codigo_ibge6 = left(cod_ibge, 6)` das cidades escolhidas.
- **`raw_coletas.registro_coletas`:** é log de coleta (PK inclui `coletado_em`): classe A.

### 3.4 Sem duplicar nem sobrescrever o que a produção já tem
- Antes de escrever, por `(tabela, cidade)`, conta as linhas da cidade no destino. **Se > 0: `skip_existing`**, nada é escrito, e o relatório mostra as contagens origem x destino (destino menor ou maior que a origem aparece como `divergente_nao_alterada`; quem decide é o Julio). Vale para Porciúncula, Natividade e as 10 cidades da 28.7.
- A checagem considera também os **slugs legados** da cidade (`slugs_legados` no cadastro): se o destino tem linhas sob slug antigo (28.11 ainda não aplicada ali), a cidade é **recusada**, não copiada, com a mensagem "rode a migração de slug antes". Sem isso, a cidade duplicaria sob o slug novo.
- Sem modo de "completar chaves faltantes" na v1: nas tabelas de `ordem_linha` (posicional) seria incorreto. Fica como não objetivo.
- Dentro de cada lote, `COPY` não faz upsert: se houver conflito de PK (destino mudou durante a cópia), a transação desfaz e a cidade vai para `failed`.

### 3.5 Transação, retomada e custo
- **Unidade atômica: cidade × schema** (todas as tabelas do schema da cidade na mesma transação). Falha ou queda de rede desfaz a unidade; o resto segue. Retomar = rodar o mesmo comando (as unidades já copiadas viram `skip_existing`); o **log JSONL de cópia** (`data/rodadas/copia-raw-AAAAMMDD.jsonl`: unidade, tabelas, linhas origem/antes/depois, bytes, duração, status) distingue "copiei" de "já existia".
- **Antes de escrever:** pré-voo que compara colunas e tipos origem x destino por tabela. Qualquer diferença, schema ou tabela ausente no destino aborta tudo sem escrever. **A ferramenta nunca cria DDL** (DDL em produção só com autorização). `--print-ddl` imprime o DDL das tabelas faltantes (a partir da origem; caso do `raw_comprasgov`, criado pelo extrator) e os `GRANT` da role de leitura (`elt/migrations/grant_readonly.sql`) para o Julio revisar e aplicar.
- **Transferência:** `COPY (SELECT ... WHERE ...) TO STDOUT` da origem ligado a `COPY ... FROM STDIN` do destino, em fluxo (sem carregar em memória), formato binário com mesmos tipos garantidos pelo pré-voo. `pg_dump` não filtra linhas por cidade, então não serve. Volume estimado, sem contar `raw_fiorilli` nem legados: ~2,0 GB no banco local com índices, dos quais `raw_siconfi` 1,4 GB, `raw_tcerj` 250 MB, `raw_comprasgov` 190 MB, `raw_pncp` 31 MB, `raw_farmacia_sus` 64 MB, resto abaixo de 20 MB cada; os dados em si (sem índices) pesam menos. Custo no destino: o índice da PK de 12 colunas da MSC e o WAL dobram o espaço temporário; conferir disco com folga de 30% antes (passo do plano). Tempo depende do upload: 2 GB em 10 Mbps passa de 25 min; rodar de máquina com boa saída e em lotes (`--schema raw_siconfi --limit 10`).
- **Dry-run** (`DRY_RUN=1`, padrão do alvo): só leitura nos dois bancos; tabela por cidade × tabela com linhas na origem, linhas no destino, ação (`copiar`, `skip_existing`, `origem_vazia`, `recusada_slug_legado`, `divergente_nao_alterada`) e bytes estimados; total por schema.
- **`--verify`** (só leitura): para cada unidade copiada no log, contagem e soma das colunas numéricas origem x destino (reusa `table_photo`); qualquer diferença é erro e código de saída diferente de zero. Antes e depois da cópia a ferramenta imprime a mesma contagem.
- **`--revert-from-log <arquivo>`** (reversão, com `--allow-remote`): apaga do destino **somente** as unidades que o log marca `copied`, e só se a contagem atual do destino da unidade for igual à registrada em `depois` (se alguém escreveu depois, aborta). Cidades `skip_existing` jamais são tocadas.

## 4. Acceptance Criteria

1. **Given** o banco local **When** `make elt/atualizar-fontes DRY_RUN=1` **Then** imprime as fases e, por cidade, as fontes pendentes e a janela de cada uma; nada é executado.
2. **Given** uma execução real **Then** MSC e PNCP e ComprasGov nunca rodam ao mesmo tempo (teste com runner falso registra a sobreposição); siops e saude_datasus rodam uma vez por UF; segunda execução no mesmo dia retoma o log; no dia seguinte (log novo) volta a atualizar; relatório com linhas antes e depois por fonte e cidade.
3. **Given** `DATABASE_URL` não local **Then** o comando de atualização recusa (já existe) e a cópia recusa origem não local.
4. **Given** `copiar_raw.py` sem `DESTINATION_DATABASE_URL`, com destino igual à origem, destino remoto sem `--allow-remote`, ou pooler transação para escrita **Then** recusa antes de qualquer escrita (testes de unidade, sem conexão).
5. **Given** destino efêmero (5545) com a cidade X vazia e a cidade Y já carregada **When** copia X e Y **Then** X entra completa, Y é `skip_existing` sem escrita, e as contagens origem x destino batem (o teste cobre classes A, B, C e D).
6. **Given** destino com linhas da cidade sob slug legado **Then** a cidade é recusada e nada é escrito.
7. **Given** coluna ou tabela diferente no destino **Then** aborta antes de escrever, listando as divergências; `--print-ddl` imprime o DDL faltante sem executá-lo.
8. **Given** falha no meio da cidade (PK duplicada simulada) **Then** a unidade é desfeita e as demais continuam; reexecução termina o que faltou.
9. **Given** duas execuções de escrita simultâneas no mesmo destino **Then** a segunda falha pelo advisory lock.
10. **Given** `raw_fiorilli` ou um schema `raw_<slug>` legado **Then** nunca é copiado; um schema `raw_*` novo fora da allow-list e da lista de excluídos faz o teste falhar.
11. **Given** `--revert-from-log` **Then** remove só as unidades `copied` cuja contagem no destino confere; recusa o resto.
12. **Given** um ensaio completo local (5544) → destino efêmero (5545) por quem implementa **Then** o relatório de tempo e volume por schema fica registrado nesta story (insumo para a janela de produção). `make check` e `make test` verdes; sem alteração em `packages/db` nem em `apps/web`.

## 5. Tarefas (ordem sugerida)

1. Refator `elt/core/db_guard.py` (localhost, pooler, advisory lock, `--allow-remote`) com os testes existentes verdes.
2. `run_national_sources.py`: log por rodada, ComprasGov/emendas_estaduais como fases; `atualizar_fontes_nacionais.py`, alvo `make elt/atualizar-fontes`, relatório antes/depois.
3. `copiar_raw.py`: descoberta e allow-list, mapa tenant → filtro (slug, `cod_ibge`, CNPJ, UF), pré-voo de esquema, `skip_existing` e slug legado, `COPY` em fluxo por cidade × schema, log, `--verify`, `--revert-from-log`, `--print-ddl`; alvo `make elt/copiar-raw`.
4. Testes com dois bancos descartáveis na instância 5545 (origem e destino; tabelas raw criadas pelo mesmo caminho do `build_test_db.py`) e testes de unidade das travas. **Cuidado:** `make db/test/build` apaga o banco 5545; o teste não pode tocar o 5544 (memória "db/test/build apaga o banco local").
5. Ensaio local 5544 → 5545; registrar tempos e volumes.
6. Atualizar `docs/` com um runbook curto (ou ampliar `docs/migracao-de-slug-de-portal.md`) e o `plano-producao-epic-28.md` (feito neste planning).

## 6. Decisões (aprovadas pelo Julio em 2026-12-01)

1. **URL de produção: direta** (porta do banco, sem pooler). Pooler em modo sessão não é aceito; a recusa de pooler fica como está.
2. **Porciúncula e Natividade ficam fora da atualização nacional.** O padrão continua "portais sem provider" (`list_portals_without_provider`); `--all-portals` **não** é criado, e a seção 2 vale com esse padrão. Elas continuam podendo ser pedidas com `--portal`.
3. **Janela padrão:** ano corrente e anterior (RGF, SIOPE, SIOPS) e 3 meses fechados de MSC.
4. **Divergência em cidade já existente em produção:** só relatada (`divergente_nao_alterada`); completar é story à parte.

## 7. Riscos

- Dados copiados de uma origem que a produção já tinha em versão anterior (cidade parcial no destino) ficam sem atualização até decisão do Julio.
- Slug legado ainda presente no destino é o risco de duplicação mais provável; a ordem do plano de produção coloca a migração de slug antes da cópia.
- Espaço em disco e tempo de transferência (seção 3.5); mitigados por lotes e checagem prévia.
- Nenhum texto de UI, jurídico ou contábil é tocado: sem revisão do jurista-fiscal, do contador-publico ou do editor-cidadao.

## 8. Registro da implementação (2026-12-02)

**Decisões do Julio aplicadas:** URL direta de produção (pooler transação recusado na escrita); Porciúncula e Natividade fora da atualização nacional (padrão = portais sem provedor, sem `--all-portals`); janela ano corrente e anterior, 3 meses fechados de MSC; divergência em cidade existente só relatada (`divergente_nao_alterada`).

**Entregáveis:** `elt/core/db_guard.py` (travas compartilhadas), `elt/scripts/atualizar_fontes_nacionais.py` (`make elt/atualizar-fontes`), `elt/scripts/copiar_raw.py` (`make elt/copiar-raw`), `docs/atualizacao-de-fontes-e-copia-raw.md`. ComprasGov e emendas estaduais são chamados direto pelo novo script (decisão do dev), sem alterar `SOURCES`.

**Controle do ComprasGov:** `raw_comprasgov.arquivos` só é copiado se as cidades da execução formarem o conjunto do `filtro` da carga; em lote a ferramenta avisa. Rode `raw_comprasgov` com `--todas` numa execução só. Controles compartilhados (`ON CONFLICT DO NOTHING`) são replanejados por unidade: só a primeira cidade da UF os transmite; a reversão desfaz só a unidade que os inseriu.

**Ensaio local (5544 → banco `copiar_raw_ensaio` na 5545, todas as 92 cidades, DDL gerado por `--print-ddl`):** 972 unidades cidade × schema, 0 falhas, 1 min 45 s (processos locais; sem custo de rede). Contagens por tabela idênticas entre origem e destino; `--verify` conferiu contagem e soma numérica; `--revert-from-log` deixou o destino com 0 linhas; nova cópia sobre destino cheio: 0 unidades (idempotente).
Bytes transmitidos (MB, formato binário): raw_siconfi 770,5; raw_tcerj 213,2; raw_comprasgov 166,4; raw_farmacia_sus 38,2; raw_pncp 25,2; raw_obrasgov 11,6; raw_emendas_federais 10,6; raw_emendas_estaduais 1,9; demais < 2. Total ≈ 1,24 GB. Em 10 Mbps de upload isso é ~17 min só de transferência, fora índice da PK da MSC e WAL no destino.
