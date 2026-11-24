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

**Cidade em que o CNPJ do Tesouro não é o usado no PNCP.** A extração volta sem compras e o runner registra `no_data` com a nota "PNCP sem compras para o CNPJ do cadastro: conferir se é o CNPJ que a Prefeitura usa no PNCP". O relatório da rodada lista essas cidades. Nada é carregado e nenhum dado de outra cidade entra. Na sondagem de 2026-11-24, `cambuci-rj` respondeu 404 em todos os sequenciais testados de 2025 (1, 5, 10, 20, 40, 80): ou não publicou no PNCP ou usa outro CNPJ (NÃO VERIFICADO qual dos dois).

**Correção feita antes da rodada:** o extrator varria no máximo 60 sequenciais por ano e parava depois de 5 respostas 404 seguidas. Itaperuna 2025 tem compras até pelo menos o sequencial 110 (com lacunas), então metade ficaria de fora sem erro. Agora o teto é 2000, a parada é depois de 20 respostas 404 seguidas, e o teto atingido vira aviso no log.

**Tempo (medido só com leitura leve em 2026-11-24).**
- Cada requisição ao PNCP custa cerca de 0,68 s (0,5 s de intervalo do extrator mais 0,1 a 0,3 s de resposta; 10 requisições seguidas em 6,8 s).
- Por compra o extrator faz 1 (itens) + 1 (arquivos) + 1 por item (resultados).
- Sequenciais com compra em 2025: itaperuna-rj até pelo menos 110; aperibe-rj entre 10 e 19; miracema-rj e santo-antonio-de-padua-rj entre 20 e 39; cambuci-rj nenhum.
- Estimativa (supondo 3 itens por compra, NÃO MEDIDO): cidade pequena ≈ 30 compras por ano ≈ 150 requisições ≈ 2 min por ano; Itaperuna ≈ 110 compras ≈ 6 a 7 min por ano. Com 2021 a 2026, ≈ 12 a 15 min por cidade pequena e ≈ 35 a 40 min para Itaperuna. As 11 cidades ≈ 2 a 2,5 h. Para 92 cidades ≈ 15 a 20 h em sequência (NÃO MEDIDO: volume dos anos anteriores a 2025 e de cidades maiores).

## 6. Spike: descobrir os órgãos de um município pelo PNCP, sem CNPJ prévio

Rede só leitura, user agent do extrator, intervalo de 0,5 s, nada gravado. API de consulta: `https://pncp.gov.br/api/consulta/v1/contratacoes/publicacao`.

**O que a API aceita (verificado).**
- `codigoMunicipioIbge` filtra pelo município da **unidade** (`unidadeOrgao.codigoIbge`); nas 87 compras de Itaperuna do 1º trimestre de 2025, nenhuma veio de outro município.
- `uf=RJ` também filtra (172 compras de uma única modalidade em 10 dias); `unidadeOrgao.ufSigla` é ignorado.
- `codigoModalidadeContratacao` é obrigatório (sem ele: HTTP 403). Há que varrer as modalidades 1 a 13.
- `tamanhoPagina=50` funciona e `500` dá HTTP 400 (o limite máximo exato NÃO FOI VERIFICADO).
- O parâmetro `cnpj` na consulta voltou 204 numa janela de 10 dias (NÃO VERIFICADO se o nome do parâmetro está certo).

**(a) Órgãos encontrados por município.**
- `itaperuna-rj` (sem provedor, 1º trimestre de 2025, 87 compras, 8 órgãos): Município de Itaperuna (CNPJ 28916716000152, o mesmo do Tesouro), Câmara Municipal, Fundo Municipal de Assistência Social, de Educação, dos Direitos do Idoso e de Saúde, mais dois consórcios intermunicipais de saúde.
- `porciuncula_prefeitura` (com provedor, 2025 inteiro): só o Município (4 compras). Dos 6 órgãos que o seed conhece, os 5 fundos **não apareceram**: não publicaram no PNCP em 2025.
- `natividade_prefeitura` (com provedor, 2025 inteiro): só o Município (3 compras). Os 6 fundos e o NATPREVI conhecidos não apareceram. As 3 compras batem com as 3 de 2025 que já temos em `fct_pncp_compras`; em Porciúncula a consulta deu 4 contra 5 do nosso mart (provável diferença entre data de publicação e ano da compra; NÃO VERIFICADO).
- Conclusão: o PNCP só revela as entidades que **publicaram compras** no período. Descobrir todos os fundos e institutos por ele é impossível; o que aparece é um subconjunto.

**(b) Separar o Executivo municipal do resto.** Cada compra traz `orgaoEntidade` com `cnpj`, `razaoSocial`, `esferaId` e `poderId`.
- Prefeitura: `esferaId=M` e `poderId=N`, e o CNPJ é o `cnpj_prefeitura`.
- Fundos municipais: `esferaId=M` e `poderId=E`.
- Câmara Municipal: `esferaId=M` e `poderId=L`.
- Consórcios intermunicipais: `esferaId=N` (e `poderId=E`), com a unidade física no município. Servem a várias cidades e não são da Prefeitura.
- Regra proposta: manter `esferaId=M` com `poderId` em `N` ou `E`; tirar `L` (Câmara) e `esferaId=N`; listar consórcios e Câmara à parte para conferência. (Combinação de `esferaId` e `poderId` verificada só em Itaperuna; NÃO VERIFICADO em outras UFs.)

**(c) Volume e tempo.** A consulta custou entre 3 e 5 s por requisição (40 requisições em 128 s e 26 em 120 s, incluindo o intervalo de 0,5 s). Uma cidade por janela exige no mínimo 13 requisições (uma por modalidade) mais páginas extras: Itaperuna teve 14 páginas para um trimestre. Descobrir órgãos com uma janela de 12 meses ≈ 20 a 25 requisições ≈ 1,5 a 2 min por cidade; para 92 cidades ≈ 2,5 a 3,5 h (NÃO MEDIDO em escala). O filtro por `uf` varre o Estado inteiro de uma vez: 172 compras por 10 dias em uma só modalidade; o total do Estado por ano NÃO FOI MEDIDO.

**(d) Modelo proposto.**
1. **Descoberta, não carga:** um passo de leitura por UF (`uf=` mais janela de 12 meses e 13 modalidades) agrupa por `unidadeOrgao.codigoIbge`, resolve a cidade pelo `cod_ibge` do cadastro e gera uma proposta de entidades (CNPJ, razão social, esfera, poder, número de compras) para conferência do Julio, como o `propose_cnpj_prefeitura.py` já faz para a Prefeitura. Também confere o `cnpj_prefeitura` contra o órgão `poderId=N` da cidade.
2. **Carga continua por CNPJ confirmado** (cadastro), porque o tenant e o `empresa_id` precisam de uma entidade conhecida; resolver o tenant só pelo IBGE traria consórcios e Câmara para dentro da cidade.
3. **Melhoria barata:** usar a mesma consulta por município como lista de `(cnpj, ano, sequencial)` e extrair só as compras que existem, no lugar da varredura cega de sequenciais (hoje 20 requisições 404 no fim de cada ano e nenhuma garantia contra lacunas maiores). NÃO IMPLEMENTADO.
