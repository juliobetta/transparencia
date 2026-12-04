# Runbook: fallbacks de tenant, PNCP por CNPJ e ordem do deploy

Para o Julio rodar (Regra 15: nada disto roda pelo agente). Banco local = `5544`; produção só com a sua autorização.

## 1. Antes de mexer: foto dos marts do PNCP (código antigo)

Com o `dbt` ainda no código antigo (ou direto no banco que já tem os marts antigos), guarde as contagens por tenant:

```sql
create schema if not exists paridade;
create table paridade.pncp_antes as
select 'fct_pncp_compras' as mart, portal_slug, count(*) as linhas from analytics.fct_pncp_compras group by 2
union all
select 'fct_licitacoes_itens', portal_slug, count(*) from analytics.fct_licitacoes_itens group by 2;
```

Conte também o que o código antigo atribuía por padrão (CNPJs fora dos seeds de órgãos):

```sql
select cnpj_orgao, count(*) as linhas
from raw_pncp.compras
where regexp_replace(cnpj_orgao, '[^0-9]', '', 'g') not in (
  select regexp_replace(cnpj, '[^0-9]', '', 'g') from analytics.dim_orgao where cnpj is not null
)
group by 1 order by 2 desc;
```

Cada linha dessa consulta deixa de cair em Porciúncula e passa a ficar sem cidade (intencional). Se algum CNPJ for de uma Prefeitura que deve aparecer, preencha `cnpj_prefeitura` (e `empresa_padrao`) no cadastro antes do passo 2.

## 2. Ordem exata

1. `dbt seed` (cria `slugs_legados` e `cnpj_prefeitura` em `seed_portais`).
2. `dbt run` (cria `dim_portais` com as colunas novas e as novas consolidações).
3. `dbt test` (inclui `assert_cnpj_prefeitura_unico_e_sem_colisao_com_orgaos` e o `not_null` de `portal_slug` em `stg_pncp__compras` e `stg_pncp__itens`).
4. Só então o deploy do site.

Se o site subir antes do passo 2, `getPortalConfig`, `getEntidades` e `resolvePortalSlug` falham (a coluna `slugs_legados` não existe em `dim_portais`) e, como o fallback silencioso foi removido, toda página de toda cidade dá erro. Reverter o deploy resolve; rodar o dbt também.

**Cidade nova no PNCP:** cadastre `cnpj_prefeitura` **e** `empresa_padrao` no cadastro (yml e `seed_portais`) ANTES de extrair o PNCP (`--cnpj`) dessa cidade; senão o `dbt test` falha por `portal_slug` nulo e as compras dela ficam fora dos marts.

## 3. Depois: comparar e contar

```sql
with depois as (
  select 'fct_pncp_compras' as mart, portal_slug, count(*) as linhas from analytics.fct_pncp_compras group by 2
  union all
  select 'fct_licitacoes_itens', portal_slug, count(*) from analytics.fct_licitacoes_itens group by 2
)
select coalesce(a.mart, d.mart) as mart, coalesce(a.portal_slug, d.portal_slug) as portal_slug,
       a.linhas as antes, d.linhas as depois, coalesce(d.linhas, 0) - coalesce(a.linhas, 0) as diferenca
from paridade.pncp_antes a
full join depois d on d.mart = a.mart and d.portal_slug = a.portal_slug
order by 1, 2;

-- linhas do staging sem cidade (esperado: só os CNPJs listados no passo 1)
select cnpj_orgao, count(*) from public.stg_pncp__compras where portal_slug is null group by 1;
select cnpj_orgao, count(*) from public.stg_pncp__itens where portal_slug is null group by 1;
```

Esperado: `diferenca = 0` para Porciúncula e Natividade; qualquer diferença negativa tem que bater com os CNPJs sem cidade do passo 1. Se o staging mostrar linhas sem cidade, o `dbt test` do passo 3 também falha: é a trava para ninguém publicar dado trocado em silêncio.

Limpeza: `drop schema paridade cascade;`.

## 4. Redirects de slugs antigos (build do site)

`apps/web/lib/legacy-slug-redirects.json` é gerado do `seed_portais.csv` (coluna `slugs_legados`, a fonte única) e fica versionado dentro de `apps/web`, porque o build da Vercel pode não enxergar arquivos fora do Root Directory. Depois de mudar `slugs_legados`: `pnpm --filter web redirects:generate` e commitar o JSON. O teste `legacy-slug-redirects.spec.ts` falha se o JSON divergir do seed.

## 5. Rodada do PNCP das cidades sem provedor municipal

**Ordem** (cada passo só depois do anterior):

1. Proposta de CNPJ: `PYTHONPATH=. uv run --project elt python elt/scripts/propose_cnpj_prefeitura.py` (só leitura; fonte: API de entes do Tesouro). Porciúncula e Natividade saíram `confere`, o que valida a fonte.
2. Gravar o cadastro: `... propose_cnpj_prefeitura.py --apply` grava só as linhas `novo` (`cnpj_prefeitura` e `empresa_padrao`, nunca sobrescreve `confere` nem `divergente`; `--allow-divergent` é a flag explícita) e lista o que gravou. Já feito para as 11 cidades.
3. `dbt seed` (leva `cnpj_prefeitura` e `empresa_padrao` para `seed_portais`).
4. Foto "antes" (seção 1 deste runbook).
5. Extrair o PNCP em lote: `PYTHONPATH=. uv run --project elt python elt/scripts/run_national_sources.py --source pncp` (por cidade, retomável pelo JSONL, só roda com `DATABASE_URL` em localhost; `--portal <slug> ...` e `--limit N` para lotes). Cidade sem `cnpj_prefeitura` não chama nada e fica `no_data` com o motivo "cnpj_prefeitura não cadastrado".
6. `dbt run` e `dbt test`; comparar as contagens por tenant (seção 3).

**`empresa_padrao` das cidades sem provedor = `"1"`.** Evidência (5544, só leitura): as 11 cidades têm 0 linhas em `dim_orgao`; a tela de compras do PNCP lê `fct_pncp_compras` só por `portal_slug` (`getComprasPncp` não usa `empresa_id`); as chaves dos marts de licitações são `(portal_slug, empresa_id)`, então o código só precisa ser único dentro da cidade, que não tem outra entidade. `"1"` é a Prefeitura como entidade única, a mesma convenção de Natividade. Efeito colateral conhecido: `getRadarDigestMetrics` passa a usar `['1']` nessas cidades quando não há entidades; as consultas voltam vazias, como antes.

**Casos reais da rodada (2026-11-24).** O CNPJ do Tesouro nem sempre é o que a Prefeitura usa no PNCP: Bom Jesus do Itabapoana tinha o do Tesouro (`28812972000108`, 404 no PNCP) e publica como `29112760000172`, órgão "Prefeitura" com `esferaId=M` e `poderId=E`; o cadastro foi corrigido para esse. Portanto a Prefeitura pode vir como poder `E`, não só `N` (a regra "Prefeitura = poder N" da §6 não vale), e o `cnpj_prefeitura` só é confirmado por compra real (`compras/{ano}/1/itens` responde 200), nunca só pela esfera e poder. `cambuci-rj`, `italva-rj` e `laje-do-muriae-rj` não publicam no PNCP como Prefeitura (a investigação está na §8); o cadastro delas foi mantido e a rodada seguirá registrando `no_data` até que passem a publicar.

**Cidade em que o CNPJ do Tesouro não é o usado no PNCP.** A extração volta sem compras e o runner registra `no_data` com a nota "PNCP sem compras para o CNPJ do cadastro: conferir se é o CNPJ que a Prefeitura usa no PNCP". O relatório da rodada lista essas cidades. Nada é carregado e nenhum dado de outra cidade entra. Na sondagem de 2026-11-24, `cambuci-rj` respondeu 404 em todos os sequenciais testados de 2025 (1, 5, 10, 20, 40, 80): ou não publicou no PNCP ou usa outro CNPJ (NÃO VERIFICADO qual dos dois).

**Correção feita antes da rodada:** o extrator varria no máximo 60 sequenciais por ano e parava depois de 5 respostas 404 seguidas. Itaperuna 2025 tem compras até pelo menos o sequencial 110 (com lacunas), então metade ficaria de fora sem erro. Agora o teto é 2000, a parada é depois de 20 respostas 404 seguidas, e o teto atingido vira aviso no log.

**Tempo (medido só com leitura leve em 2026-11-24).**
- Cada requisição ao PNCP custa cerca de 0,68 s (0,5 s de intervalo do extrator mais 0,1 a 0,3 s de resposta; 10 requisições seguidas em 6,8 s).
- Por compra o extrator faz 1 (itens) + 1 (arquivos) + 1 por item (resultados).
- Sequenciais com compra em 2025: itaperuna-rj até pelo menos 110; aperibe-rj entre 10 e 19; miracema-rj e santo-antonio-de-padua-rj entre 20 e 39; cambuci-rj nenhum.
- Estimativa (supondo 3 itens por compra, NÃO MEDIDO): cidade pequena ≈ 30 compras por ano ≈ 150 requisições ≈ 2 min por ano; Itaperuna ≈ 110 compras ≈ 6 a 7 min por ano. Com 2021 a 2026, ≈ 12 a 15 min por cidade pequena e ≈ 35 a 40 min para Itaperuna. As 11 cidades ≈ 2 a 2,5 h. Para 92 cidades ≈ 15 a 20 h em sequência (NÃO MEDIDO: volume dos anos anteriores a 2025 e de cidades maiores).

## 6. Spike: descobrir os órgãos de um município pelo PNCP, sem CNPJ prévio

Rede só leitura, user agent do extrator, intervalo de 0,5 s, nada gravado. API de consulta: `https://pncp.gov.br/api/consulta/v1/contratacoes/publicacao`.

> **Correções posteriores (medição da §8, 2026-11-24).** (1) A consulta **recusa janela maior que 365 dias** (HTTP 422); as leituras desta seção que usaram janela de um ano ou menos valem, qualquer leitura com mais de 365 dias voltou vazia por erro. (2) Tamanho de página: máximo 50 (100 e 200 dão 400). (3) Modalidades: das 13, só 1, 4, 5, 6, 7, 8, 9, 10 e 12 tiveram compras em 2.050 compras de 8 cidades; 2, 3, 11 e 13 nunca apareceram, mas não dá para pular. (4) A Prefeitura pode vir com `poderId=E` (Bom Jesus): a regra "Prefeitura = poder N" abaixo **não vale**. (5) Latência da consulta: média de 7,3 s por requisição, não 3 a 5 s; o 0,5 s desta seção causou HTTP 429. **Regra para a consulta por município: rodar lenta e separada da carga, 1 s entre requisições e espera de 30 s a cada 429, nunca junto da carga do PNCP nem em paralelo com ela.**

**O que a API aceita (verificado).**
- `codigoMunicipioIbge` filtra pelo município da **unidade** (`unidadeOrgao.codigoIbge`); nas 87 compras de Itaperuna do 1º trimestre de 2025, nenhuma veio de outro município.
- `uf=RJ` também filtra (172 compras de uma única modalidade em 10 dias); `unidadeOrgao.ufSigla` é ignorado.
- `codigoModalidadeContratacao` é obrigatório (sem ele: HTTP 403). Há que varrer as modalidades 1 a 13 (só 9 delas tiveram compras, ver correção acima).
- `tamanhoPagina=50` funciona e `100`, `200` e `500` dão HTTP 400 (máximo 50; de 51 a 99 NÃO verificado).
- O parâmetro `cnpj` na consulta voltou 204 numa janela de 10 dias (NÃO VERIFICADO se o nome do parâmetro está certo).

**(a) Órgãos encontrados por município.**
- `itaperuna-rj` (sem provedor, 1º trimestre de 2025, 87 compras, 8 órgãos): Município de Itaperuna (CNPJ 28916716000152, o mesmo do Tesouro), Câmara Municipal, Fundo Municipal de Assistência Social, de Educação, dos Direitos do Idoso e de Saúde, mais dois consórcios intermunicipais de saúde.
- `porciuncula-rj` (com provedor, 2025 inteiro): só o Município (4 compras). Dos 6 órgãos que o seed conhece, os 5 fundos **não apareceram**: não publicaram no PNCP em 2025.
- `natividade-rj` (com provedor, 2025 inteiro): só o Município (3 compras). Os 6 fundos e o NATPREVI conhecidos não apareceram. As 3 compras batem com as 3 de 2025 que já temos em `fct_pncp_compras`; em Porciúncula a consulta deu 4 contra 5 do nosso mart (provável diferença entre data de publicação e ano da compra; NÃO VERIFICADO).
- Conclusão: o PNCP só revela as entidades que **publicaram compras** no período. Descobrir todos os fundos e institutos por ele é impossível; o que aparece é um subconjunto.

**(b) Separar o Executivo municipal do resto.** Cada compra traz `orgaoEntidade` com `cnpj`, `razaoSocial`, `esferaId` e `poderId`.
- Prefeitura: `esferaId=M` e `poderId=N` (**ou `E`**, como em Bom Jesus, ver correção acima), e o CNPJ é o `cnpj_prefeitura`.
- Fundos municipais: `esferaId=M` e `poderId=E`.
- Câmara Municipal: `esferaId=M` e `poderId=L`.
- Consórcios intermunicipais: `esferaId=N` (e `poderId=E`), com a unidade física no município. Servem a várias cidades e não são da Prefeitura.
- Regra proposta: manter `esferaId=M` com `poderId` em `N` ou `E`; tirar `L` (Câmara) e `esferaId=N`; listar consórcios e Câmara à parte para conferência. (Combinação de `esferaId` e `poderId` verificada só em Itaperuna; NÃO VERIFICADO em outras UFs.)

**(c) Volume e tempo.** A consulta custou entre 3 e 5 s por requisição (40 requisições em 128 s e 26 em 120 s, incluindo o intervalo de 0,5 s). Uma cidade por janela exige no mínimo 13 requisições (uma por modalidade) mais páginas extras: Itaperuna teve 14 páginas para um trimestre. Descobrir órgãos com uma janela de 12 meses ≈ 20 a 25 requisições ≈ 1,5 a 2 min por cidade; para 92 cidades ≈ 2,5 a 3,5 h (NÃO MEDIDO em escala). O filtro por `uf` varre o Estado inteiro de uma vez: 172 compras por 10 dias em uma só modalidade; o total do Estado por ano NÃO FOI MEDIDO.

**(d) Modelo proposto.**
1. **Descoberta, não carga:** um passo de leitura por UF (`uf=` mais janela de 12 meses e 13 modalidades) agrupa por `unidadeOrgao.codigoIbge`, resolve a cidade pelo `cod_ibge` do cadastro e gera uma proposta de entidades (CNPJ, razão social, esfera, poder, número de compras) para conferência do Julio, como o `propose_cnpj_prefeitura.py` já faz para a Prefeitura. Também confere o `cnpj_prefeitura` contra o órgão `poderId=N` da cidade.
2. **Carga continua por CNPJ confirmado** (cadastro), porque o tenant e o `empresa_id` precisam de uma entidade conhecida; resolver o tenant só pelo IBGE traria consórcios e Câmara para dentro da cidade.
3. **Melhoria barata:** usar a mesma consulta por município como lista de `(cnpj, ano, sequencial)` e extrair só as compras que existem, no lugar da varredura cega de sequenciais (hoje 20 requisições 404 no fim de cada ano e nenhuma garantia contra lacunas maiores). NÃO IMPLEMENTADO.

## 7. Tempo da rodada do PNCP: análise, carga incremental e paralelismo

**(a) Onde foram os ~69 min do piloto** (Varre-Sai, 2024–2026, `4140 s`, 7.192 linhas = 265 compras + 3.924 itens + 3.003 resultados). Contagem de requisições reconstruída do que foi gravado, não de um log de requisições (NÃO MEDIDO diretamente):

| Tipo | Requisições | Parte |
|---|---|---|
| Resultados (uma por item, `.../itens/{n}/resultados`) | 3.924 | ~85% |
| Itens (1 por compra, mais 1 página extra quando a compra tem 10 ou mais itens: 49 compras) | ~265 + ~90 | ~8% |
| Arquivos (1 por compra) | 265 | ~6% |
| Sequenciais 404 no fim de cada ano (20 por ano) | ~60 | ~1% |
| Total | ~4.600 | |

- 1.582 dos 3.924 itens (40%) nunca tiveram resultado. A API de itens devolve `temResultado` (verdadeiro/falso) e `dataAtualizacao` por item; o extrator ignorava o campo e consultava o resultado de todos.
- 1.417 itens (36%) seguem "em andamento" (situação `1`); 100 das 265 compras têm pelo menos um. Em 2024, 33 de 43 compras ainda constam abertas (cadastro parado na Prefeitura, não é erro nosso).
- Intervalo mínimo imposto por nós: era 0,5 s entre requisições. Latência medida em 2026-11-24: ~0,09 s por requisição (itens, resultados, arquivos e 404, user agent do extrator ou de navegador, sem diferença); com conexão reaproveitada ~0,04 s. Média do piloto: 4140/4600 ≈ 0,9 s por requisição, mais do que 0,5 + 0,1. **Causa NÃO IDENTIFICADA** (servidor mais lento naquele momento, retentativas com espera de 2^n s, ou mais requisições do que a reconstrução): o log do runner não registra requisições nem retentativas.
- Rajada medida: 60 requisições a ~5/s e 30 a ~4/s, sem nenhum HTTP 429 (só 200 e 404). **O limite oficial do PNCP NÃO foi verificado.**

**(b) Cortes implementados.**
1. `temResultado` falso: não consulta resultado. Campo ausente: consulta (conservador). Corte esperado ≈ 40% das requisições de resultado em Varre-Sai (1.582 de 3.924), o que equivale a ~34% do total. Só conferido por amostra (itens 1 e 2 da compra 2025/1 e 2025/45): falta validar em lote que `temResultado` falso nunca tem linha em `itens_resultados`.
2. Paginação de itens: a página extra só é pedida quando a anterior veio cheia (50). Antes era com 10 ou mais itens. Confirmado que o servidor devolve páginas de 50 (compra com 212 itens: 50 na primeira página). Economiza ~49 requisições no piloto.
3. Intervalo mínimo: 0,5 s para 0,25 s (`PNCP_MIN_INTERVAL_SECONDS` muda o valor), valendo para a máquina inteira (item d).
4. `Retry-After` numérico em 429/5xx amplia a espera da retentativa.
5. **Carga incremental** (`--incremental`, ou `make elt/national-sources INCREMENTAL=1`): lê no raw as compras do CNPJ sem nenhum item em andamento (`read_settled_compras`, só leitura) e não as consulta de novo; compras novas e as ainda abertas são lidas como na carga completa. Sem a flag, carga completa. Em Varre-Sai: 165 de 265 compras encerradas, 100 abertas; com `temResultado`, uma compra aberta custa ~2 a 3 requisições. Estimativa ~350 requisições (≈2 a 5 min) contra ~3.000 da carga completa. Em carga incremental sem nenhuma compra nova o resultado é `no_data` com a nota "incremental: nenhuma compra nova ou em andamento", não "CNPJ errado".
   - Limite: uma compra encerrada que depois é anulada ou alterada só aparece na carga completa. Recomendação: incremental no dia a dia e carga completa mensal.

**(c) Estimativa** (por tamanho de cidade parecido com o piloto; as outras cidades NÃO foram medidas, nem anos antes de 2024):

| | Antes | Carga completa agora | Incremental agora |
|---|---|---|---|
| 1 cidade (piloto) | 69 min | ~3.000 requisições: 13 min se a latência for a de hoje (0,25 s por requisição) até ~45 min se o ritmo do piloto (0,9 s) se repetir | ~2 a 5 min |
| 11 cidades em sequência | ~12,6 h | ~2,4 h a ~8 h | ~0,4 a 1 h |
| 92 cidades em sequência | ~105 h | ~20 h a ~67 h | ~3 a 8 h |

Os intervalos extremos vêm da incerteza sobre a latência. Nenhum número acima é medida de rodada nova.

**(d) Paralelismo** (`--workers N`, `make elt/national-sources WORKERS=3`)
- A unidade é cidade×fonte; a CNES por UF segue uma execução por UF depois das fontes por cidade. Cada tarefa roda em um subprocesso com a própria conexão com o Postgres; teto de 8 workers (limite do Postgres local: 100 conexões).
- Log JSONL: uma linha por tentativa, escrita sob trava; fica na ordem de término, o retorno e o resumo seguem a ordem do plano. A retomada continua por cidade e fonte. Falha de uma cidade (inclusive exceção inesperada) vira `failed` e as outras seguem.
- **Limite de taxa:** `elt/core/host_rate_limit.py` guarda em `<pasta temporária do sistema>/transparencia-rate-limits/<host>.last` (`python -c 'import tempfile; print(tempfile.gettempdir())'`; no macOS fica em `/var/folders/...`, não em `/tmp`) o instante da última requisição e serializa com `flock`. Vale para todos os processos da máquina que usem o extrator novo, incluindo vários terminais. N workers **não multiplicam** a taxa: o PNCP segue em no máximo 1 requisição a cada 0,25 s no total. Consequência: com latência ~0,1 s, mais de 1 worker quase não encurta a rodada; o ganho vem dos cortes de (b) e do intervalo. Mais workers só ajudam se a latência passar do intervalo.
- Processos antigos já em execução (iniciados antes desta mudança) não usam o limitador e mantêm o intervalo de 0,5 s; a soma deles com os novos pode passar do total desejado.
- Fontes fora do PNCP: teto de cidades ao mesmo tempo por fonte (`max_concurrency`): RGF 5, MSC 3 (ambos observados em sondagem limpa) e uma por vez nas demais, porque não há observação do que cada servidor aguenta. A MSC nunca roda junto com outra fonte.

**(e) N seguro, por observação.** PNCP: `--workers 3` e intervalo de 0,25 s (nenhum 429 em ~90 requisições a 4 a 5 por segundo; o limite oficial NÃO VERIFICADO). Se aparecer 429 ou "Todas as tentativas falharam" no log, voltar a `PNCP_MIN_INTERVAL_SECONDS=0.5` e `--workers 1`. Demais fontes: `--workers` só mistura fontes diferentes; teto por fonte: RGF 5 e MSC 3 (observados em sondagem limpa); as demais 1, NÃO observado para mais.

## 8. Medição: cabeçalhos pela consulta por município e os 4 `no_data`

Medição de leitura em 2026-11-24, sem alterar extrator nem gravar no banco (5544 só com `SELECT`). Rede: `consulta/v1/contratacoes/publicacao` por `codigoMunicipioIbge`, user agent do extrator, 1 s entre requisições (o 0,25 s da carga não serve para a consulta, item d), janelas anuais 2021 até hoje, modalidades 1 a 13. Os scripts e as respostas completas ficaram fora do repositório.

**(a) O que a API de consulta aceita (verificado).**
- **Janela máxima de 365 dias:** acima disso, HTTP 422 ("Período inicial e final maior que 365 dias"). A seção 6 e a primeira tentativa desta medição usaram janelas maiores e nada voltou; o "vazio" daquelas leituras não vale.
- **Tamanho de página máximo: 50.** 100 e 200 dão HTTP 400. Não testei de 51 a 99.
- `codigoModalidadeContratacao` obrigatório (uma consulta por modalidade); 13 modalidades × 6 anos = 78 requisições mínimas por cidade, mais páginas.
- Existe também `consulta/v1/contratacoes/atualizacao` (filtra pela data de atualização, mesmos parâmetros; 1 requisição de teste devolveu 200). Serve ao incremental. NÃO medido além dessa requisição.
- Limite de taxa: 429 apareceu na consulta a 4 req/s (~50 pedidos seguidos); até um pedido isolado foi recusado por ~1,5 min; sem `Retry-After` no cabeçalho. Com 1 s entre requisições e espera de 30 s por 429, nenhum 429 nas 647 requisições da medição. A API de compras (`/api/pncp`) não deu 429 nas medições. Limite oficial NÃO VERIFICADO.
- Latência da consulta: 5,8 a 11 s por requisição na medição (média 7,3 s); respostas isoladas de 8 a 20 s. É a API de compras que responde em ~0,1 s.

**(b) Custo de listar todos os cabeçalhos (6 janelas anuais × 13 modalidades, 2021 até hoje).**

| Cidade | Compras no município | Da Prefeitura | Requisições | Tempo |
|---|---|---|---|---|
| varre-sai-rj | 360 | 265 | 79 | 872 s |
| sao-jose-de-uba-rj | 14 | 8 | 78 | 690 s |
| aperibe-rj | 142 | 64 | 79 | 456 s |
| itaperuna-rj | 829 | 236 | 89 | 782 s |
| bom-jesus-do-itabapoana-rj | 703 | 675 (CNPJ diferente do cadastro) | 88 | 535 s |
| cambuci-rj | 2 | 0 | 78 | 460 s |
| italva-rj | 0 | 0 | 78 | 442 s |
| laje-do-muriae-rj | 0 | 0 | 78 | 463 s |
| Total (8 cidades) | 2.050 | | 647 | 4.700 s (média 9,8 min por cidade) |

- O tempo não segue o volume: uma cidade com 14 compras custou 690 s e uma com 829, 782 s. Quase tudo é a latência das 78 requisições base, das quais 57 a 78 voltam vazias (HTTP 204).
- 8 das 2.050 compras são de 2021 a 2023 (0,4%); 2024, 2025 e 2026 concentram o resto. Começar em 2024 corta 39 das 78 requisições base (metade do tempo); começar em 2023 corta 26. Decisão sobre o ano inicial é do produto; a Lei 14.133 e a obrigatoriedade no PNCP não foram verificadas aqui.
- Modalidades com compra nas 8 cidades: 1, 4, 5, 6, 7, 8, 9, 10 e 12. As 2, 3, 11 e 13 não apareceram em 2.050 compras. Pular as 4 não é seguro por princípio (uma modalidade rara some em silêncio); decisão fica para quem quiser trocar fidelidade por 30% de tempo.

**(c) A consulta devolve a lista exata de (cnpj, ano, sequencial)?** Sim, e **coincide com a varredura cega** onde comparei: Varre-Sai 265 de 265, São José de Ubá 8 de 8, Aperibé 64 de 64, Itaperuna 236 de 236 (e o mesmo sequencial máximo por ano), nos dois sentidos. A varredura cega não perdeu compra da Prefeitura nessas quatro. O que a lista tem a mais é de **outros órgãos do município** (item e). Custo da lista só dos anos com compra: o mesmo número de requisições por ano (13 por janela anual), sem saber de antemão quais anos têm compra; as cidades vazias custam as 78 requisições inteiras (~7,5 min), contra ~230 s da varredura cega que não acha nada.

**(d) O cabeçalho já traz os campos?** Sem segunda consulta por compra (campos preenchidos nas 2.050 compras):
- `processo`, `numeroControlePNCP`, `modalidadeNome` (real), `dataPublicacaoPncp`, `valorTotalEstimado`, `situacaoCompraNome`, `srp`, `orgaoEntidade` (cnpj, razão social, esfera, poder): 100%.
- `dataAberturaProposta`: 45% (Varre-Sai 76%). Hoje o mart tem 0% porque o extrator monta a compra a partir dos itens. Também `processo` está nulo em 100% das compras do raw por isso.
- `valorTotalHomologado`: 80% (59% em Varre-Sai); nulo quando a compra não foi homologada. Conferência na Prefeitura de Varre-Sai: 160 compras com valor tanto no cabeçalho quanto no raw; soma 83,27 mi no cabeçalho contra 83,38 mi no raw (0,13% de diferença); estimado 386,19 mi contra 390,66 mi (1,1%): o raw soma itens, o cabeçalho é o valor oficial.
- `linkSistemaOrigem`: 32% preenchido (muitos com espaço em branco).
- `situacaoCompraNome` é quase só "Divulgada no PNCP" (98%; o resto Revogada, Suspensa, Anulada). A situação por item, como "Homologado", só vem na API de itens.

**(e) Quatro `no_data`.**
- **bom-jesus-do-itabapoana-rj: CNPJ do cadastro errado para o PNCP.** O PNCP traz 703 compras no município: 675 do órgão `29112760000172` ("BOM JESUS DO ITABAPOANA PREFEITURA", esfera M, **poder E**, não N), 21 do Estado do RJ com unidade em Bom Jesus e 7 da Câmara. O CNPJ do cadastro (`28812972000108`) não aparece. Confirmado por consulta direta: compras/2025/1 do `29112760000172` responde 200, o do cadastro responde 404. 2024: 143, 2025: 231, 2026: 301 compras (sequencial máximo), última publicação em 2026-11-23. **CNPJ proposto: `29112760000172`. NÃO foi gravado** (instrução do pedido: nada gravado); depende da confirmação do Julio. Detalhe: a regra "Prefeitura é poder N" da seção 6 **não vale** aqui.
- **cambuci-rj: cidade sem publicação da Prefeitura.** Só 2 compras no município: 1 da Câmara (`30414056000153`) e 1 sob o CNPJ do Estado do RJ com unidade "Prefeitura Municipal de Cambuci" (publicada em 2026-11-18, aparentemente lançada no órgão errado). Nenhum órgão municipal do Executivo.
- **italva-rj e laje-do-muriae-rj: nenhuma compra no PNCP** em 2021 até 2026-11-24 (78 requisições, todas HTTP 204). Sem publicação; os CNPJs do cadastro ficam como estão.
- Dos 4, só Bom Jesus tinha CNPJ errado. As hipóteses (a) e (b) estavam certas: (b) em Bom Jesus, (a) nas outras três. A lei de prazo para município pequeno NÃO foi verificada.

**(f) O município tem mais órgãos que a Prefeitura.** Na lista por município, a Prefeitura é 28% das compras de Itaperuna (236 de 829), 45% de Aperibé (64 de 142) e 74% de Varre-Sai (265 de 360). O resto é de fundos (saúde, educação, assistência social, direitos do idoso e da criança), Câmara, consórcios intermunicipais (esfera N), caixa de previdência e compras sob o CNPJ do Estado. A carga por CNPJ da Prefeitura não pega nenhuma delas. Incluir esses órgãos exige decisão: cadastrar os CNPJs deles (seed de órgãos) e definir `empresa_id` para cada, ou aceitar só a Prefeitura.

**(g) Custo do complemento de itens e resultados** (dados já carregados no 5544, 9 cidades, `SELECT`):

| | Compras | Itens | Itens com resultado |
|---|---|---|---|
| Tudo carregado (2021 a 2026) | 1.082 | 22.104 | 16.057 |
| Compras de 2025 e 2026 | 775 | 13.282 | 9.800 |
| Compras em andamento (qualquer item aberto), todos os anos | 298 | 6.798 | n/d |
| Em andamento, 2025 e 2026 | 214 | 4.305 | n/d |

- Requisições de complemento (API de compras, ~0,1 s e 0,25 s entre requisições): 1 de itens + 1 de arquivos por compra, mais 1 por item com resultado. Para todos os anos: ~18,3 mil. Só 2025 e 2026: ~11,4 mil (-38%; o corte por ano ganha pouco porque 60% dos itens são desses anos). Só em andamento 2025 e 2026: 214 × 2 = 428 mais os resultados dos itens com `temResultado` (NÃO MEDIDO; a maioria dos itens abertos não tem resultado), na ordem de 0,5 a 2 mil requisições para 9 cidades, ~1 a 2 min por cidade.
- "Homologadas há menos de N dias": o raw não guarda a data de homologação. O cabeçalho traz `dataAtualizacaoGlobal` e a consulta `atualizacao` filtra por data de atualização, o que resolveria. NÃO MEDIDO.

**(h) Extrapolação para 92 cidades** (base: 8 cidades medidas; cidades maiores não medidas; NÃO MEDIDO onde marcado).

| Alternativa | Por cidade | 92 cidades |
|---|---|---|
| Hoje: itens e resultados completos, varredura cega (batida do Julio, código antigo) | 38 a 71 min | ~58 a 109 h |
| Idem com os cortes da seção 7 (estimativa, NÃO medido em rodada nova) | 13 a 45 min | ~20 a 67 h |
| Só cabeçalhos pela consulta, 6 janelas × 13 modalidades (medido) | 9,8 min (7 a 15) | ~15 h |
| Só cabeçalhos, janelas de 2024 em diante (estimado: metade das requisições) | ~5 min | ~7,5 h |
| Incremental por `atualizacao`: janela de 30 dias × 13 modalidades (estimado; NÃO MEDIDO) | ~1,6 min | ~2,5 h |
| Complemento de itens só das compras em andamento de 2025 e 2026 (estimado) | ~1 a 2 min | ~1,5 a 3 h |

Listar o RJ inteiro por `uf=RJ` não serve: só o pregão eletrônico de 2025 tem 15.642 compras (313 páginas), contra poucas centenas por cidade.

**(i) O que o cidadão perde em cada alternativa.**
- A lista de compras da seção PNCP (`getComprasPncp`) lê só cabeçalho: número, processo, objeto, link, modalidade, situação, datas, valores, registro de preços. **Cabeçalhos servem a ela inteira** e melhoram: `processo`, modalidade real e `dataAberturaProposta` (hoje nulos ou derivados dos itens).
- Itens e vencedor por item alimentam `fct_licitacoes_itens` (itens de um processo, descrição, quantidade, valor unitário estimado e homologado, desconto, fornecedor vencedor) e a busca de contratos (`licitacoes-metrics.ts`, `licitacoes-contratos-search.ts`). Sem itens e resultados, essas telas ficam vazias para as cidades sem provedor. NÃO verifiquei quais telas das 11 cidades mostram hoje o modal de itens.
- Itens só de 2025 e 2026: o cidadão vê o item e o vencedor das compras recentes, não das de 2024.
- Itens só das compras em andamento: o cidadão vê o item de quem ainda está aberto e perde o vencedor de compras que já foram homologadas e saíram da janela.

**(j) Recomendação.**
1. **Cabeçalho via consulta por município como base para todas as cidades** (lista exata, sem varredura cega e sem os 230 s das vazias se a cidade tiver zero compras na primeira rodada: guardar "sem publicação" por ano), com janelas de 2024 em diante e rotina incremental por `atualizacao`. Custo ~7,5 h na primeira carga das 92 cidades, ~2,5 h por rodada incremental, ambos NÃO medidos em rodada nova e sujeitos ao 1 s entre requisições e à latência de 7 a 11 s.
2. **Itens e resultados como complemento** só das compras de 2025 em diante e, na rotina, só das que estão em andamento ou foram atualizadas, usando a lista exata do cabeçalho (API de compras, rápida). Mantém a tela de itens com custo de ~1 a 2 min por cidade.
3. **Decidir antes de implementar:** (i) o ano inicial (2024?), (ii) se entram fundos, Câmara e consórcios (28% a 74% das compras de uma cidade são da Prefeitura), e (iii) como tratar compra lançada no CNPJ do Estado com unidade municipal.
4. **Corrigir o CNPJ de Bom Jesus** (`29112760000172`) depois da confirmação do Julio.
5. Rodar a descoberta e a listagem em rodada lenta e separada (1 s entre requisições, 30 s de espera por 429), nunca junto da carga de itens.

**(k) Decisão de escopo (Julio, 2026-11-24): só a Prefeitura, nas cidades sem portal (provedor) cadastrado.**
- A carga do PNCP dessas cidades segue por `cnpj_prefeitura`; fundos, Câmara, consórcios, previdência e compras sob o CNPJ do Estado ficam de fora. As cidades com provedor mantêm as entidades dos seus seeds de órgãos como hoje.
- Consequência para o cidadão: a seção "Compras do PNCP" dessas cidades mostra só as compras da Prefeitura (28% a 74% do que o município publica nas 3 cidades medidas com mais de uma entidade) e hoje a tela não diz isso. Aviso na tela **não implementado**: texto ao cidadão e onde ele entra são decisão do Julio.
- A descoberta pela consulta por município continua útil só para conferir o `cnpj_prefeitura` (caso de Bom Jesus), não para ampliar a carga. Pendente: confirmação do Julio para trocar o CNPJ de Bom Jesus para `29112760000172`.

## 9. PNCP em escala: só o cabeçalho, por município (Story 28.15)

**O que mudou.** O extrator do PNCP deixou de varrer sequenciais e de buscar itens e resultados. Ele consulta `consulta/v1/contratacoes/publicacao` (carga completa) ou `.../atualizacao` (incremental) com `codigoMunicipioIbge`, uma requisição por vez, 1 s de intervalo (`PNCP_CONSULTA_MIN_INTERVAL_SECONDS`), página de 50 e timeout de 90 s. A carga completa é uma janela de 365 dias × as 13 modalidades (~14 requisições por cidade). Só entra em `raw_pncp.compras` a compra cujo `orgaoEntidade.cnpj` é igual ao `cnpj_prefeitura` do cadastro; as demais viram contagem por esfera e poder no log, nunca são atribuídas a outra cidade. Itens e resultados já carregados ficam intactos (`ensure_pncp_tables` continua criando as duas tabelas). Colunas novas em `raw_pncp.compras`: `razao_social_orgao`, `nome_unidade_orgao`, `data_atualizacao_global`.

**Todas as cidades usam o novo extrator**, inclusive Porciúncula e Natividade (decisão do Julio, 2026-11-25). O objeto exibido passa a ser o oficial do cabeçalho, e o valor estimado, o oficial (não mais a soma dos itens; ~1,1% de diferença medida em Varre-Sai). Antes de rodar nelas, tire a foto do objeto: `select numero_controle_pncp, objeto from analytics.fct_pncp_compras where portal_slug in ('porciuncula-rj','natividade-rj')`; depois da carga, compare. NÃO FEITO nesta story (só validei Varre-Sai).

**Formato da chave.** Conferido no 5544 (só `SELECT`): as 1.757 linhas antigas de `numero_controle_pncp` estão todas em `CNPJ-1-000123/2025`, o mesmo formato que a consulta devolve, então o upsert atualiza a linha antiga em vez de duplicar.

**Rodada.**

```
PYTHONPATH=. uv run --project elt python elt/scripts/run_national_sources.py --source pncp            # carga completa, retomável
PYTHONPATH=. uv run --project elt python elt/scripts/run_national_sources.py --source pncp --incremental
```

- Serial: `max_concurrency=1` e `--workers` não se aplica ao PNCP.
- `--incremental` consulta `atualizacao` desde a última `data_extracao` da cidade menos 2 dias (máximo 365; sem carga anterior vira completa). Rode a carga completa uma vez por mês para pegar anulações antigas. Frequência recomendada: semanal para o RJ.
- Cada cidade grava `pncp/requests.json` no `run_dir` e o `Attempt` (campo `requests_log`, também no JSONL) traz `requests`, `retries`, `responses_429`, `timeouts`, `imposed_wait_seconds` (limitador, 429 e recuo) e `server_seconds` separados, mais `discarded_other_organ`.

**429.** Um 429 isolado: espera 30 s e repete. O segundo seguido na mesma requisição levanta `PncpRateLimited`: nada da cidade é gravado, o `Attempt` fica `partial` com `retry_after`, **a rodada do PNCP pausa** (as cidades seguintes ficam sem registro) e a retomada recomeça nessa cidade sem refazer as `ok`. `partial` com `retry_after` conta como pendente no `read_completed`. Espere alguns minutos antes de retomar (o spike viu recusa de requisição isolada por ~1,5 min).

**`no_data` com motivo próprio.** `sem publicação no período` (nenhum órgão do município publicou na janela); `CNPJ do cadastro não confere` (há compras de outros órgãos e nenhuma com o CNPJ da Prefeitura); `cnpj_prefeitura não cadastrado` e `cod_ibge não cadastrado` (nada é chamado). Casos conhecidos sem publicação como Prefeitura: Cambuci (compras sob o CNPJ do Estado), Italva e Laje do Muriaé (§8). Nenhuma delas foi rodada aqui.

**Onde roda.** GitHub Actions com retomada entre execuções na primeira carga (`ingestion-weekly`, desligado até `main` ter o código); reavaliar após a medição real. Autorização de produção é do Julio (Regra 15).

**Medição local (2026-11-25, só 5544, uma cidade).** Varre-Sai: 14 requisições, 0 retentativas, 0 429, 0 timeouts, 0,016 s de espera imposta e 159,7 s de servidor (160,9 s no total, ~11,4 s por requisição medidos), 118 compras da Prefeitura e 18 descartadas de outros órgãos (7 municipais do Executivo, 11 do Legislativo). Paridade: **só 118 dos 265 de antes estão na janela de 12 meses**; esses 118 foram atualizados pelo upsert e nenhum ficou de fora do conjunto novo (diferença zero na janela). Os outros 147 são de 2024 a 2025 e não foram reconferidos. Os 3.924 itens seguem intactos. Aperibé e Itaperuna não foram rodadas. Com ~11,4 s por requisição o RJ (92 cidades × 14 requisições) leva ~4,1 h, contra ~2,9 h do spike (NÃO MEDIDO em escala, uma cidade só). **A frequência semanal é recomendação apoiada em uma cidade**: reavalie com a medição real do RJ antes de fixar o gatilho.

**MG (só registro, sem código).** Plano por UF: a consulta aceita `uf` sem município e devolve o estado inteiro. Estimativa do spike: ~2.796 requisições × 12,8 s ≈ 9,9 h para 12 meses (NÃO MEDIDO em escala); precisaria de filtro por CNPJ das Prefeituras do estado e de retomada por modalidade e página.

**Link de fallback ("Ver compras no PNCP").** O formato do link de busca por município no portal do PNCP NÃO foi verificado; a tela é da Story 28.14 e a carga sob demanda fica na 28.15b.

### 9.1. Operação: janela, retomada, 429, rollback e pendências

- **Depois da migração:** rode uma carga completa por cidade após a migração para preencher o cabeçalho (razão social etc.) das compras antigas.
- **Janela fixa de 12 meses.** `--years` e `YEARS=` deixaram de valer para o PNCP: o extrator e o runner avisam no log se forem passados. Compras mais antigas que a janela já no raw (varredura antiga) continuam lá, mas **não são atualizadas**.
- **Marca da carga anterior.** O incremental parte do maior `data_extracao` do CNPJ (comparado como instante, CNPJ normalizado para dígitos), e conta também as linhas do extrator antigo: aquele extrator varria tudo até a sua data. Valor que não é data ISO é ignorado; se nada for legível, a carga é completa. Cidade que termina `no_data` não grava nada e **não avança a marca**: a janela do incremental cresce a cada semana até o teto de 365 dias.
- **429.** A pausa sugerida à rodada é de 90 s por padrão (`PNCP_RATE_LIMIT_PAUSE_SECONDS`, ~1,5 min vistos no spike). O segundo 429 seguido **ou um 429 na última tentativa** pausam a rodada; o resumo imprime "N cidades pendentes". "Seguido" vale dentro da mesma requisição: um 429 isolado em cada uma de várias requisições, com sucesso entre eles, não pausa nada (limite do PNCP NÃO VERIFICADO).
- **Erros que não são vazio.** Só HTTP 204 é "sem compra". 404 e demais 4xx (sem nova tentativa), tentativas esgotadas, página seguinte vazia, `totalPaginas` ausente com registros e total coletado diferente de `totalRegistros` deixam a cidade `failed` (com `error` em `requests.json`), nunca `ok`; a retomada repete só ela. No incremental, outros órgãos sem a Prefeitura são "sem publicação no período", não "CNPJ não confere".
- **Rollback.** Nada foi apagado: itens, resultados e compras antigas seguem no raw. Para voltar ao comportamento anterior reverta os commits da 28.15; as 3 colunas novas em `raw_pncp.compras` são nulas para quem não as preenche e podem ficar. Linhas já atualizadas pelo upsert mantêm o objeto e os valores novos (não há cópia do cabeçalho antigo): para desfazer, recarregue a cidade pelo extrator antigo (git) ou restaure o backup (`make db/backup`) feito antes da primeira carga.
- **Leitores do valor e do objeto (conferido por leitura do código).** `int_licitacoes` já lê objeto, `valor_total_estimado` e `valor_total_homologado` de `stg_pncp__compras`, então passam a ser os oficiais do cabeçalho (antes, soma de itens). `fct_licitacoes_itens` e a anomalia de desconto (`fct_anomalias_fiscais_metricas`, `licitacoes_itens_agrupadas`) usam só a soma dos itens, que **fica congelada** (compras novas não trazem itens). Uma compra pode então mostrar valor de cabeçalho (seção PNCP/licitações) diferente da soma de itens (itens e desconto): ~1,1% medido em Varre-Sai. A tela não foi alterada; decisão da 28.14.
- **RESOLVIDO na Story 28.11 (§9.2): comparação antes/depois do objeto e do valor em Porciúncula e Natividade.** Texto original da pendência: O "depois" só existe com chamada ao PNCP, que esta story não fez nessas cidades. Tire a foto do "antes" (§9, consulta do objeto) e, quando houver autorização de rodar, compare por `numero_controle_pncp`.
- **Registradas, sem tratamento nesta story:** a incremental usa as 13 modalidades (as 9 com compra só se o Julio aceitar o risco); `data_atualizacao_global` fica como texto; registros de outros tenants só são contados por esfera e poder, nunca guardados; o limitador do host é por máquina, então duas rodadas em máquinas distintas somam requisições.
- **Riscos residuais (aceitos nesta story):** (1) as checagens de paginação (`totalRegistros`, `totalPaginas`) foram validadas só com respostas falsas; rode 1 cidade local antes de ligar o `ingestion-weekly`, com autorização do Julio. (2) O `regexp_replace` no `WHERE` de `read_last_extraction` impede o uso de índice (a tabela é pequena; revisar se crescer). (3) "4xx sem retry" inclui 408 e um 403 temporário, que também deixam a cidade `failed` até a retomada. (4) `extract/run.py` executado direto termina com código 0 num 429 (o motivo fica em `pncp/requests.json`); só o runner pausa a rodada.

### 9.2. Comparação antes/depois em Porciúncula e Natividade (Story 28.11, 2026-11-25, só 5544)

Foto por `SELECT` em `paridade.pncp_objeto_antes_28_11` (schema local fora do `make db/backup`; o `migrar_slug_portal.py` ignora o schema `paridade`), carga do PNCP nas duas cidades com o extrator novo, serial, **antes** de renomear os slugs, e `dbt run` de `stg_pncp__compras` e `fct_pncp_compras`. Junção por `numero_controle_pncp`.

| Cidade | Compras antes | Compras depois | Saíram | Entraram | Objeto mudou | Estimado mudou | Homologado mudou |
|---|---|---|---|---|---|---|---|
| Porciúncula | 43 | 43 | 0 | 0 | 39 | 2 | 1 |
| Natividade | 29 | 29 | 0 | 0 | 18 | 2 | 0 |

Carga: Porciúncula 39 compras em 205,5 s; Natividade 18 em 114,6 s (janela de 12 meses; as demais ficaram intactas, por isso 4 e 11 compras antigas não mudaram de objeto).

- **Objeto:** passou do rótulo genérico (ex.: "Obras Civis Públicas ( Construção )", "Veículo Utilitário") ao texto oficial do cabeçalho (ex.: "Construção de Unidades Habitacionais no Município de Natividade…"). Esperado.
- **Valor estimado, 4 linhas mudaram por diferença entre soma de itens e cabeçalho:** `28920304000196-1-000003/2025` 19.288,22 → 19.008,22 (-1,45%). Três compras passaram a **0,00** porque o cabeçalho oficial traz 0: `28920304000196-1-000003/2026` (Anulada, antes 3.027.104,65), `28920999000106-1-000024/2026` (Anulada, antes 299.666,67) e `28920999000106-1-000002/2026` (Divulgada, antes sem valor; o objeto é uma escavadeira).
- **Valor homologado:** `28920999000106-1-000012/2026` 193.322,00 → 143.672,00 (cabeçalho oficial).
- **Para o Julio/contador-publico conferir:** a tela não pode mostrar R$ 0,00 como fato para compra anulada ou sem valor estimado no cabeçalho; decisão de exibição é da 28.14. Nada foi corrigido aqui.
- **Licitações −1 em cada cidade depois do dbt (fct_licitacoes, int_licitacoes):** vem da recarga do PNCP local (a chave `numero_controle_pncp` e as compras anuladas passaram a ser lidas do cabeçalho oficial), não da troca de slug. A migração em si não muda contagem nenhuma (paridade por tabela conferida pelo script).

## 10. Painel interno de qualidade por cidade (`/interno/qualidade`)

- **O que é:** tabela da equipe com, por cidade, os períodos de pessoal e de dívida marcados `dado_a_conferir`, as séries de pessoal curtas demais para a regra dos vizinhos e as fontes sem nenhuma coleta registrada. Marcar é indício de erro de lançamento na fonte, não prova.
- **Variável de ambiente:** `QUALIDADE_INTERNA_HABILITADA` (`true` ou `false`, padrão `false`; documentada em `apps/web/.env.example`). Sem `true`, a rota responde 404 e nem consulta o banco. Com `true`, a página aparece para quem souber o endereço: **não há login**, então ligue só onde o acesso for restrito (ambiente local ou Preview) e nunca de forma permanente em produção pública.
- **Fora dos buscadores e do menu:** a página tem `noindex` e `/interno/` está em `Disallow` no `robots.txt`; não há link para ela no site.
- **Dados:** vêm do mart `fct_qualidade_por_cidade`. O mínimo de períodos de uma série (regra dos vizinhos e "série curta" do painel) é uma constante só: `periodos_minimos_serie_vizinhos` em `seed_constantes_fiscais` (domínio `qualidade_dado`).
