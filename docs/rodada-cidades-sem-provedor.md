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

Uma chamada por cidade e fonte, retomável. Fontes, na ordem: `obrasgov`, `emendas_federais`, `siope`, `siconfi_rgf` (anexos 01, 02 e 06), `tce_estadual` (contratos e licitações), `farmacia_sus`, `siconfi_msc` (a maior), `saude_datasus` (CNES, produção, população) e `siops` rodam **por UF**, depois de todas as fontes por cidade. O `siops` baixa o TABNET uma vez por ano para todas as cidades pendentes da UF e grava só as cidades completas ("tudo ou nada" por cidade): cidade com lacuna fica `failed` no log, com o motivo em `error`, e as demais seguem. Fora do ar o TABNET, todas as cidades do lote ficam `failed`.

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

Opções úteis: `FONTES="siops siope"` (só essas fontes), `YEARS="2024 2025"` (só esses anos)., `MONTHS="202510 202511"` (atualização mensal da MSC, abaixo).

### TCE-RJ (`tce_estadual`): ano inteiro pelo `jsonfull`

Contratos e licitações são lidos **um ano de cada vez, numa única chamada** (`jsonfull=true`), por conjunto: 12 chamadas por cidade (2021 até o ano corrente). A paginação da API foi abandonada porque ela muda a ordem e o conjunto das linhas conforme o tamanho da página e recusa (HTTP 422) a página inteira quando um registro da fonte tem campo nulo; o `jsonfull` não tem nenhum dos dois problemas.

- **Tempo:** ~10 s por cidade (7 a 14 s medidos em 11 cidades); para 92 cidades, cerca de 15 min. Antes, a mediana era de ~15 s por cidade, com picos de 43 s e 432 s.
- **Erro real continua erro:** qualquer HTTP 4xx ou 5xx (inclusive 422) falha o ano, e a fonte da cidade fica `failed`; nunca vira "sem contratos". O ente que não responde com nenhuma linha em nenhum ano falha com "nenhum registro para o ente" (nome do cadastro).
- **Recarga:** cada ano é substituído por inteiro (`DELETE` e `INSERT` numa transação), então o raw antigo da paginação sai por completo. Para refazer cidades já carregadas: `make elt/national-sources PORTAIS="<slugs>" FONTES="tce_estadual" FORCE=1`.
- **Paridade medida** (somente leitura, `elt/scripts/conferir_tcerj_com_raw.py`): `PYTHONPATH=. uv run --project elt python elt/scripts/conferir_tcerj_com_raw.py --portal <slug>` compara o que a via nova traria com o raw atual. Detalhes e resultados na seção 15.1 do relatório.

### Atualização mensal da MSC (`MONTHS`)

A MSC Patrimonial é a única fonte cujo ano é grosso demais para a atualização recorrente: a carga anual faz 12 requisições por cidade e ano (~95 a 109 s por cidade no lote 1), mas a fonte publica mês a mês. Com `MONTHS` (competências `AAAAMM`, o mesmo formato da CNES) o extrator faz **1 requisição por mês e por cidade** e só carrega esses meses.

```bash
# Os 3 últimos meses (a MSC chega com cerca de 60 dias de defasagem e pode ser reenviada):
make elt/national-sources PORTAIS="<slug> <slug> ..." MONTHS="$(date -v-3m +%Y%m) $(date -v-2m +%Y%m) $(date -v-1m +%Y%m)"
```

- `MONTHS` vale só para `siconfi_msc` (sem `FONTES`, o plano usa só ela); com outra fonte, ou junto de `YEARS`, o comando recusa. Competência inválida (mês fora de 01 a 12) também.
- **Retomada por janela:** o log guarda a janela (`window`, as competências ordenadas). Concluir a carga anual não pula a atualização mensal e vice-versa; repetir o mesmo `MONTHS` retoma só o que falhou, e meses diferentes são janelas diferentes. `FORCE=1` repete mesmo assim.
- **Carga idempotente:** o `load` é upsert pela chave primária (que inclui o mês de referência). Reprocessar um mês não duplica nem apaga os outros meses da cidade; um mês ainda sem dado na fonte vem vazio e não é erro (a fonte não é marcada como "resposta vazia suspeita").
- **Falha:** diferente da carga anual (que registra o erro do mês e segue), na janela mensal a falha de um mês falha a tentativa da cidade (`failed`) e ela roda de novo na próxima execução.
- **Tempo:** ~1,5 s por cidade por mês medido em 2 leituras (0,1 a 1,5 s mais o intervalo de 1 s do extrator); para 92 cidades, **2 a 3 min por mês**, contra ~2,4 h da carga anual das 92.
- **Paridade (medida, somente leitura):** `italva-rj` 2026-09 (165 linhas) e `itaperuna-rj` 2025-12 (201 linhas) pela via mensal são idênticas, linha a linha e valor a valor, ao mesmo mês já carregado pela carga anual (1 requisição cada).

As demais fontes por período não precisam de uma janela nova: `YEARS="<ano corrente>"` já funciona como janela (diagnóstico na seção 13.8 do relatório).

### Farmácia sem estoque

Para a farmácia o log conta **só as linhas do estoque** (`estoque_medicamentos.json`). A extração grava também o histórico de coletas, mesmo quando a cidade não tem estoque na base federal; sem essa regra a cidade sairia `ok` com uma ou duas linhas em vez de `no_data`, e o relatório perderia a distinção entre "sem dado" e "erro".

### CNES, produção e população (`saude_datasus`): uma execução por UF

A CNES lê os mesmos arquivos mensais da UF (`.dbc`, DATASUS) para qualquer município; rodá-la por cidade baixava tudo de novo a cada uma (cerca de 20 minutos por cidade no lote 1). Por isso o runner a trata como fonte de **escopo UF**: depois de terminar as fontes por cidade, roda `saude_datasus.py --portais <cidades pendentes da UF>` **uma vez por UF**, e o tempo é o da UF (cerca de 20 minutos por UF, não por cidade).

- Só as cidades pedidas na rodada entram (`--portais`); os portais antigos da UF não são reprocessados.
- O log traz uma linha por cidade, com `shared_run: true` e o mesmo início, fim e duração da execução da UF. Para o tempo por fonte conte a execução uma vez (a consulta C do relatório já faz isso).
- Retomável como as demais: cidade concluída é pulada; cidade nova da mesma UF roda sozinha.
- **Se a execução da UF falhar** (FTP fora do ar, arquivo do mês ainda não publicado, queda no meio), **todas as cidades daquela UF ficam `failed`** com o mesmo erro, porque a execução é uma só. Repetir o mesmo comando roda a UF de novo (cerca de 20 minutos) e é seguro: o `load` é idempotente (upsert pela chave), então reprocessar não duplica nem apaga linhas.
- **UF sem fonte do DATASUS** (fora de `fontes` em `elt/fontes/saude_datasus.yml`, ou declarada em `ufs_sem_fonte`): o extrator só avisa e sai com código 0, então o runner confere a configuração antes e registra as cidades como `no_data` com o motivo "não coberto" (nunca `ok`); o extrator nem é chamado. Isso entra no relatório como lacuna de cobertura, não como erro.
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

## 5. Ondas por mesorregião (todas as cidades do estado)

As 79 cidades que faltam entram por mesorregião, das menores às maiores, com as cidades acima do corte de população **fora das ondas** e por último. A lista de cidades, o corte e a mesorregião são sempre argumento (nada fixo no código); a ordem e os números esperados estão na spec da story, seção "Ondas". Cada onda repete os passos abaixo. **Passos humanos em negrito.**

```bash
export DATABASE_URL=postgresql://postgres:postgres@localhost:5544/postgres   # só localhost
make db/backup
# 1. Cadastro: o corte de 200 mil é o POPULACAO_MAXIMA (parâmetro de volume do portal, sem base legal)
make elt/registrar-municipios MESORREGIAO=<id> POPULACAO_MAXIMA=200000 DRY_RUN=1
```

**1. Conferir a tabela.** Esperado: as cidades abaixo do corte como `a_criar`; as acima como `adiada_grande` (não são gravadas; entram na onda das grandes). `POPULACAO_MINIMA` serve à onda das grandes (use corte + 1, por exemplo 200001, porque os dois limites são inclusivos). Piso maior que o corte é recusado. Com corte e população indisponível a cidade vira `erro` e nada é gravado dela.

```bash
make elt/registrar-municipios MESORREGIAO=<id> POPULACAO_MAXIMA=200000         # grava
PYTHONPATH=. uv run --project elt python elt/scripts/propose_cnpj_prefeitura.py            # proposta (só leitura)
PYTHONPATH=. uv run --project elt python elt/scripts/propose_cnpj_prefeitura.py --apply    # grava só as linhas "novo"
git status && git diff --stat                                                              # revisar e commitar o cadastro
```

**Brasão e Wikidata:** as consultas ao Wikidata e ao Commons são seriais (intervalo mínimo de 2 s), com User-Agent descritivo e retry que respeita o `Retry-After` (até 4 tentativas). Se o Wikidata seguir recusando (HTTP 429), a cidade **não vira erro**: é cadastrada com o selo neutro e a coluna `detalhe` avisa. Para buscar só o brasão depois, com alguns minutos de espera: `make elt/registrar-municipios MESORREGIAO=<id> POPULACAO_MAXIMA=200000 COMPLETAR_BRASOES=1` (cidade já cadastrada **sem brasão** busca só o brasão; o resto não é regravado). Cuidado: a opção vale para toda cidade sem brasão da mesorregião, inclusive as antigas; confira o `--dry-run` antes.

**2. Conferir a proposta de CNPJ** antes do `--apply`: cidade sem `cnpj_prefeitura` fica com o PNCP `no_data` e vira linha do relatório.

```bash
make elt/national-sources PORTAIS="<slugs da onda>" DRY_RUN=1   # plano
make elt/national-sources PORTAIS="<slugs da onda>"             # retomável; repetir o comando retoma só o pendente
```

- `WORKERS` (até 8) só acelera as fontes por cidade que permitem; **PNCP nunca em paralelo; MSC até 3 cidades ao mesmo tempo (nunca junto com outra fonte)**. A sondagem de 2026-12-03 mediu cerca de 21 s por cidade-ano só de latência serial (sem 429 com 3 e 5 simultâneas; não prova carga de horas); depois da carga anual use só `MONTHS`.
- Se a rodada pausar por HTTP 429, esperar o tempo indicado e repetir o mesmo comando.
- O ObrasGov por UF só entra se a onda 1 mostrar o ObrasGov como gargalo (medir pelo `duration_seconds` do log antes de mudar o código).

```bash
make dbt/seed && make dbt/run && make dbt/test     # banco local
make elt/relatorio-qualidade ONDA="<nome>" PORTAIS="<slugs da onda>" \
  CLASSIFICACOES=<onda>-classificacoes.csv SAIDA=_bmad-output/implementation-artifacts/viabilidade-28-12-<onda>.md
```

### Ano recente e período oculto por ano anterior

Só o **ano recente** bloqueia a cidade. O ano de referência é o último com RGF da própria cidade (`ano_referencia_rgf` em `fct_qualidade_por_cidade`, calculado dos dados) e o ano recente vai dele até `anos_recentes_que_bloqueiam - 1` anos antes. `anos_recentes_que_bloqueiam` está no `seed_constantes_fiscais` (domínio `qualidade_dado`, hoje 2; é parâmetro do portal, sem base legal). Com `ano_referencia_rgf = 2026` e `2`, são recentes 2025 e 2026; nenhum ano é escrito no código.

- **Bloqueia:** `dado_a_conferir` sem classificação que resolva, e divergência do indicador 3.1 do SIOPS acima do limiar sem exceção, **em ano recente**; RGF ou SIOPS ausente, vazio ou fora do prazo (o RGF vencido só deixa de bloquear nas condições de lacuna de fonte abaixo); série curta no RGF de pessoal; `cod_ibge` ausente ou repetido.
- **Não bloqueia, mas fica oculto na tela:** período marcado (`dado_a_conferir` em dívida ou pessoal, ou 3.1 divergente acima do limiar) de ano anterior ao recente, qualquer que seja a classificação (inclusive `erro_da_fonte` e `variacao_real`: a tela já não diferenciava as classificações). A tela não mostra o número (célula, card ou percentual), mostra o motivo no lugar e, em pessoal, o resumo "Não mostramos N períodos de anos anteriores" uma vez na página. No SIOPS só o 3.1 do ano some; os outros indicadores seguem. Em ano recente nada muda.
- **Relatório:** a seção "Períodos ocultos por ano anterior" lista cidade, fonte, ano, período, classificação e motivo, na ordem sem classificação ou `indeterminado`, `erro_da_fonte`, `variacao_real` (consulta `siops_divergencias_por_ano.sql` e `periodos_a_conferir.sql`, flag `periodo_recente`).
- **Risco aceito:** ocultar não corrige o dado nem afirma erro da Prefeitura; só informa que o portal não o mostra. A régua segue critério de publicação do portal, não certificação contábil (contador-publico e jurista-fiscal).

### Régua "fica no ar" e classificação dos períodos marcados

Piso por cidade: **RGF e SIOPS presentes**, **nenhum período recente `dado_a_conferir` sem classificação**, cadastro íntegro (`cod_ibge` presente e único), **sem série curta no RGF de pessoal** (a regra dos vizinhos não se aplica; cidade recém-criada com série legítima só publica por exceção registrada) e **sem divergência, em ano recente, entre as vias do indicador 3.1 do SIOPS** (só passa com a nota de divergência já exibida na tela, registrada como exceção). "Presente" é a série esperada para a periodicidade da cidade (RGF semestral não é ausência) com o período mais recente dentro do prazo. A janela de prazo é uma aproximação: o próximo período (fim + 2, 4 ou 6 meses, conforme bimestre, quadrimestre ou semestre) só vence depois da defasagem de publicação da fonte (`seed_fontes_coleta`; a tolerância de coleta só entra quando o catálogo não informa a defasagem, hoje o SIOPS); **revisada pelo contador-publico, e o prazo legal de transmissão ao SIOPS segue não verificado (jurista-fiscal)** (fica em `elt/analysis/qualidade_onda/painel_por_cidade.sql`).


### Prazo da régua e lacuna de fonte (`periodo_no_prazo`)

O período mais recente de uma fonte está **no prazo** quando a data de referência é no máximo o fim do período mais a duração do período (macro `periodo_no_prazo`, única ocorrência das durações) mais os dias de prazo da fonte, na ordem `prazo_regua_dias`, `defasagem_publicacao_dias` e `tolerancia_dias` de `seed_fontes_coleta`. **Sem folga para o ano corrente:** período vencido está fora do prazo, em qualquer ano. A defasagem exibida nas telas (`frescor-fontes.ts`, `fct_cobertura_secao`) não muda com `prazo_regua_dias`.

- **RGF fora do prazo não bloqueia sozinho** quando o RGF está carregado e vencido (`rgf_carregado_e_vencido` em `fct_qualidade_por_cidade`, a mesma decisão da lacuna `rgf_ausente` que a tela mostra), o SIOPS está no prazo e ao menos uma entre **MSC e SIOPE** está no prazo (o TCE estadual é de contratos e não conta). Veredito `publica_por_lacuna_de_fonte`. Cidade sem RGF algum, ou com RGF em dia mas vazio, continua bloqueada. A exceção do SIOPS cobre só a divergência do 3.1.
- **`prazo_regua_dias` de SIOPS e SIOPE = 60 dias.** Parâmetro metodológico do portal, **NÃO VERIFICADO**: o prazo oficial do Ministério da Saúde (SIOPS; a LC 141/2012, art. 39, delega ao Ministério) e do FNDE (SIOPE) está pendente. Base empírica, medição de 2026-11-30 em 78 cidades (uma única coleta por cidade, então só limites do atraso): o atraso do período seguinte forma três grupos, até 30 dias, de 81 a 92 e acima de 146, com vazio entre 31 e 80; 44% das cidades já tinham o bimestre de 31/10 no SIOPS com 22 a 30 dias. Entre 30 e 91 dias nenhum veredito mudava; 60 fica no meio do vazio e só chama de atrasada a cidade que pulou um período.
- **Reavaliar no fim de dezembro:** em 2026-12-30 vencem 37 cidades de SIOPS e 54 de SIOPE que não publicarem o bimestre de outubro, e em 2027-03-01 outras 34 de SIOPS e 6 de SIOPE. O relatório imprime a data de referência; reconstrua `fct_coletas_por_fonte` no mesmo dia.
- Mudar o seed de `seed_fontes_coleta` (coluna nova) exige `dbt seed --full-refresh --select seed_fontes_coleta seed_lacunas_conhecidas`.

Cada período marcado recebe uma classificação em snake_case num CSV (`portal_slug,dominio,ano,periodicidade,periodo,classificacao,nota`):

| classificação | uso | passa na régua |
|---|---|---|
| `erro_da_fonte` | a evidência (valor, série da própria cidade e das vizinhas, comparação entre as duas vias) aponta lançamento errado na fonte | sim |
| `variacao_real` | a evidência mostra que o salto é real | sim |
| `indeterminado` | a evidência não decide | **não** |

A classificação é **proposta com evidência** e revista pelo contador-publico; o Julio só aprova ou ajusta a lista. O arquivo nasce do proponente, que lê o banco local e escreve a evidência (valor, mediana da série não marcada da própria cidade, gasto, percentuais) na `nota`:

```bash
PYTHONPATH=. uv run --project elt python elt/scripts/propor_classificacoes.py --portais <slugs da onda> --saida <onda>-classificacoes.csv
```

**Aprovar o CSV é decidir o que vai ao ar:** `erro_da_fonte` e `variacao_real` passam na régua, e só `indeterminado` de ano recente bloqueia (em ano anterior nada bloqueia: a tela oculta o período). Os limiares do proponente são heurísticas do portal, sem conferência na fonte. Antes de aprovar, leia a `nota` de cada linha `erro_da_fonte` e troque para `indeterminado` as que a evidência não sustentar.

`variacao_real` é rótulo fixo: a `nota` diz se é falso positivo da marca dos vizinhos ou diferença de base de cálculo do limite do Siconfi. `indeterminado` é o que a evidência não decide e não passa; o Julio pode trocar a linha (e o motivo fica na nota). Para as 13 cidades do noroeste a proposta está em `_bmad-output/implementation-artifacts/classificacoes-propostas-28-12-noroeste.csv`. Período marcado sem linha no CSV conta como sem classificação (não passa). Exceções de publicação, caso a caso, vão em `EXCECOES=` (CSV `portal_slug,nota`) e aparecem no relatório como `publica_por_excecao`. Quem não passar fica **carregada e não publicada**.

O relatório mostra os vereditos `publica`, `publica_por_excecao` e `carregada_nao_publicada`, a rodada cidade × fonte, as limitações aceitas (risco de falso negativo, SIOPE só desejável, corte sem base legal) e a seção da RCL. **3. Reconferir a regra de sanidade da RCL** entre as ondas (falso positivo vira achado; reabrir o 30% só pela regra da 28.7). Esta régua é critério de publicação do portal, não certificação contábil.

Publicação das cidades grandes: cidade acima do corte é carregada em qualquer cenário e publicada só se a página disser com clareza o que tem e o que não tem.

## O que a rodada não faz

- Não toca produção, `5545` nem `db/test/build`.
- Não cadastra UF nova: todas as cidades da mesorregião são da mesma UF do cadastro atual, então não há decisão pendente da Regra 28 (fonte de emendas estaduais).
- Não valida a UI nem corrige layout: isso vem depois, com o relatório preenchido.
