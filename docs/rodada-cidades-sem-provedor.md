# Rodada de cidades só com dados federais e estaduais (runbook do Julio)

Cadastra os municípios de uma mesorregião do IBGE e roda, **só no banco local**, a extração e a carga das fontes nacionais e estaduais de cada um. A lista de cidades nunca fica no código: ela vem do argumento `MESORREGIAO` (API de localidades do IBGE) ou de `COD_IBGE`. O resultado alimenta o relatório `_bmad-output/implementation-artifacts/viabilidade-28-7-noroeste-fluminense.md`.

**Regra 15:** nada daqui roda em produção. O alvo de rodada recusa executar se o `DATABASE_URL` não apontar para `localhost`: também recusa URL com `host`, `hostaddr` ou `service` na query (o libpq os usa no lugar do host), com vários hosts e sem host. Os extratores, os loaders e o `run_dbt` só leem `DATABASE_URL` (conferido por busca no código; nenhum lê `PG*` nem outro DSN), então essa é a única variável a proteger. Não exporte esse `DATABASE_URL` junto de `make db/test/build`, `make test/ts` ou `pnpm test` (esses apagam o banco; ver a trava de `TEST_DATABASE_URL`, porta 5545).

## 0. Antes de começar

```bash
docker compose up -d postgres            # banco local, porta 5544
export DATABASE_URL=postgresql://postgres:postgres@localhost:5544/postgres
git status                               # árvore limpa na branch da rodada
make db/backup                           # cópia dos schemas raw* do banco local antes de mexer
```

## 1. Cadastro (passo humano: confirmar a tabela)

```bash
make elt/registrar-municipios MESORREGIAO=3301 DRY_RUN=1   # só imprime
```

A tabela traz `slug`, `nome`, `cod_ibge`, `populacao`, `brasao` (sim/nao) e `status`:

| status | significado |
|---|---|
| `a_criar` | cidade nova; será cadastrada na gravação |
| `ja_cadastrado` | já existe com o mesmo slug; nada é regravado (nem brasão) |
| `conflito_slug` | o código IBGE já está cadastrado com outro slug; pulado, o cadastro antigo não é tocado |
| `erro` | falha daquela cidade (API, Wikidata); as outras seguem. Rodar de novo resolve falha transitória |

Esperado para a mesorregião 3301: **10 `a_criar`**, 1 `ja_cadastrado` (Itaperuna) e 2 `conflito_slug` (as duas cidades com slug antigo). Conferir os slugs e quais ficam sem brasão (usam o selo neutro, sem curadoria). Se estiver certo:

```bash
make elt/registrar-municipios MESORREGIAO=3301            # grava seed_portais, elt/portals/*.yml e brasões
make elt/registrar-municipios MESORREGIAO=3301 DRY_RUN=1  # repetir: tudo deve sair ja_cadastrado/conflito_slug
git status                                                # revisar o que mudou antes de commitar
```

O cadastro mexe em `elt/transform/seeds/seed_portais.csv`, `elt/portals/<slug>.yml` e `apps/web/public/brasoes/`. Vários códigos avulsos também funcionam: `COD_IBGE="3300159 3302056"`.

## 2. Rodada das fontes nacionais

Uma chamada por cidade e fonte, retomável. Fontes, na ordem: `obrasgov`, `emendas_federais`, `siops`, `siope`, `siconfi_rgf` (anexos 01, 02 e 06), `tce_estadual` (contratos e licitações), `farmacia_sus`, `siconfi_msc` (a maior), `saude_datasus` (CNES, produção, população; roda **por UF**, depois de todas as fontes por cidade).

Cada tentativa vira uma linha em `data/rodadas/fontes-nacionais.jsonl` (`LOG=` troca o arquivo): `portal_slug`, `source`, `status`, `started_at`, `finished_at`, `duration_seconds`, `rows`, `rows_by_table`, `error`. Linha truncada no log (queda no meio da gravação) é ignorada com aviso e a retomada segue.

| status | significado | na retomada |
|---|---|---|
| `ok` | extraiu e carregou, com linhas | concluído, pulado |
| `no_data` | extraiu e carregou, zero linhas (a fonte respondeu vazia; não é erro) | concluído, pulado |
| `partial` | a carga terminou com sucesso, mas o extrator registrou requests que falharam (o motivo fica em `error` e entra no relatório) | **concluído, pulado**; `RETRY_PARTIAL=1` reprocessa só esses |
| `failed` | a extração ou a carga não ocorreu | pendente, roda de novo |

`FORCE=1` repete tudo. Decisão: um request que falhou (por exemplo um 404 de um ano) não pode inflar o tempo da rodada reextraindo a fonte inteira, por isso `partial` conta como concluído. A reprocessagem é segura porque a carga é idempotente: `_upsert_raw` e os loaders do Siconfi fazem upsert pela chave primária, e os de TCE-RJ, emendas e farmácia trocam as linhas do próprio portal (e ano ou dia) antes de inserir.

Atenção ao que o `load/run.py` faz hoje: quando o extrator registra uma falha para uma fonte, o loader **ignora aquela fonte naquela rodada** (preserva o dado anterior) e sai com código 1. Nesse caso o runner registra `failed`, não `partial`, e a fonte continua pendente. `partial` só aparece quando a carga é aceita (código 0) apesar de requests registrados como falhos.

Ver o plano sem executar nada:

```bash
make elt/national-sources PORTAIS="<slug> <slug> <slug>" DRY_RUN=1
```

### Lote 1: 3 cidades de perfis diferentes

Antes da extração só se sabe o porte, então a sugestão é um de cada porte: uma das maiores, uma média e uma das menores (a lista da seção "Lista de cidades" da spec traz a população). Os eixos que dependem do dado (RGF Q ou S, com ou sem estoque de farmácia, com ou sem Anexo 02) só aparecem depois da extração; se faltar algum eixo, o lote 2 cobre.

```bash
make elt/national-sources PORTAIS="<grande> <media> <pequena>"
```

O tempo por fonte fica em `duration_seconds` (é o primeiro número medido; as estimativas da spec são por extrapolação). Falha de uma cidade ou fonte não derruba as outras; no fim a tabela-resumo sai no terminal e o código de saída é 1 se algo falhou. Repetir o mesmo comando retoma só o que falhou.

### Lote 2: as demais

```bash
make elt/national-sources PORTAIS="<slug> <slug> ..."    # as outras cidades novas
```

Sem `PORTAIS`, a rodada pega todos os portais sem `provider` (inclui cidades que já têm carga); `LIMIT=N` limita a N cidades com fonte pendente, o que também serve para avançar em lotes.

Opções úteis: `FONTES="siops siope"` (só essas fontes), `YEARS="2024 2025"` (só esses anos).

### Farmácia sem estoque

Para a farmácia o log conta **só as linhas do estoque** (`estoque_medicamentos.json`). A extração grava também o histórico de coletas, mesmo quando a cidade não tem estoque na base federal; sem essa regra a cidade sairia `ok` com uma ou duas linhas em vez de `no_data`, e o relatório perderia a distinção entre "sem dado" e "erro".

### CNES, produção e população (`saude_datasus`): uma execução por UF

A CNES lê os mesmos arquivos mensais da UF (`.dbc`, DATASUS) para qualquer município; rodá-la por cidade baixava tudo de novo a cada uma (cerca de 20 minutos por cidade no lote 1). Por isso o runner a trata como fonte de **escopo UF**: depois de terminar as fontes por cidade, roda `saude_datasus.py --portais <cidades pendentes da UF>` **uma vez por UF**, e o tempo é o da UF (cerca de 20 minutos por UF, não por cidade).

- Só as cidades pedidas na rodada entram (`--portais`); os portais antigos da UF não são reprocessados.
- O log traz uma linha por cidade, com `shared_run: true` e o mesmo início, fim e duração da execução da UF. Para o tempo por fonte conte a execução uma vez (a consulta C do relatório já faz isso).
- Retomável como as demais: cidade concluída é pulada; cidade nova da mesma UF roda sozinha. Se a execução da UF falhar, todas as cidades dela ficam `failed` e rodam de novo na próxima.
- Não informa linhas ao log (`rows` fica `null`). A contagem vem do banco: o script registra a coleta em `raw_coletas.registro_coletas` (fontes `saude_rede` e `saude_producao`, com `total_linhas`) e as consultas A e J do relatório mostram o número por cidade.
- Se a CNES do estado foi rodada fora do runner (por exemplo `make elt/saude-datasus`), o log não sabe. Rodar `make elt/national-sources` repetiria a CNES (idempotente, cerca de 20 minutos); use `FONTES` sem `saude_datasus` para pular.

## 3. dbt (banco local)

```bash
make dbt/seed
make dbt/run
make dbt/test
```

Esperado no `dbt test`: um **WARN** de `assert_raw_siconfi_cod_ibge_no_cadastro_do_slug` enquanto existir a carga órfã do código `3303401` em `siconfi_msc_patrimonial` (resíduo antigo, não contamina os marts). O teste só acusa; a limpeza é decisão sua e vem depois da rodada. Qualquer outro `cod_ibge` fora do cadastro aparece na mesma linha do teste.

## 4. Relatório

Preencher `viabilidade-28-7-noroeste-fluminense.md`: o log da rodada dá linhas e tempo por cidade e fonte; as consultas SQL (só `SELECT`) estão no próprio relatório.

Resumo rápido do log (precisa de `jq`):

```bash
jq -r '[.portal_slug, .source, .status, (.rows // "n/d"), .duration_seconds, (.error // "")] | @tsv' data/rodadas/fontes-nacionais.jsonl
```

## O que a rodada não faz

- Não toca produção, `5545` nem `db/test/build`.
- Não cadastra UF nova: todas as cidades da mesorregião são da mesma UF do cadastro atual, então não há decisão pendente da Regra 28 (fonte de emendas estaduais).
- Não valida a UI nem corrige layout: isso vem depois, com o relatório preenchido.
