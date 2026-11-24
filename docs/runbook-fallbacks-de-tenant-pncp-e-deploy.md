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
