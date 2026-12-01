---
title: 'Compras do ComprasGov nas cidades sem portal próprio'
type: 'feature'
created: '2026-12-01'
status: 'ready-for-dev'
route: 'dispatch'
context:
  - '{project-root}/_bmad-output/planning-artifacts/epics.md'
  - '{project-root}/_bmad-output/implementation-artifacts/spec-28-14-licitacoes-do-pncp-no-visual-existente.md'
  - '{project-root}/_bmad-output/implementation-artifacts/spec-28-17-licitacoes-em-lista-unica-nas-cidades-sem-provedor.md'
  - '{project-root}/DESIGN.md'
  - '{project-root}/EXPERIENCE.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** a API do PNCP não escala (30–45 s por chamada, página máx. 50, filtro por CNPJ dá 504; o Rio levou 2h13 e falhou). Cidades sem portal próprio ficam sem licitações, ou dependem de uma carga lenta e frágil.

**Approach:** carregar o repositório mensal do ComprasGov (`https://repositorio.dados.gov.br/seges/comprasgov/pncp/`, arquivos `compra_`, `compra_item_` e `item_resultado_` `{ano}_{mes}.csv.zip`) filtrado pelo **código IBGE do município** (`unidade_orgao_codigo_ibge`, só esfera municipal), o que inclui Prefeitura, autarquias, fundos e Câmara, guardar a **origem** de cada compra e dizer ao cidadão, de forma explícita, que só aparecem as compras publicadas pelo ComprasGov.

## Fatos verificados (2026-12-01, arquivos de 2026/10)

- Separador `;`, UTF-8 com BOM, aspas duplas. Compra ≈ 28 mil linhas/mês (7 MB zip), item ≈ 31 MB zip, resultado ≈ 4,5 MB zip. Sem paginação, sem 504.
- Chave: `numero_controle_PNCP` na compra; `numero_controle_PNCP_compra` no item e no resultado; `orgao_entidade_cnpj` nos três. Sem duplicata de chave no mês testado.
- A compra traz `contratacao_excluida` (23 `True` de 27.954) e `ind_atual`: **excluídas não entram** (e saem se já carregadas).
- Particionamento pelo mês de `data_publicacao_pncp`; arquivo do mês vigente é regerado todo domingo 9h; meses antigos podem ser reescritos. `Last-Modified` e `Content-Length` vêm no HEAD.
- Filtro validado (2026/10): `unidade_orgao_codigo_ibge` tem 7 dígitos em 27.953 de 27.954 linhas (1 vazia, descartada); `orgao_entidade_esfera_id` ∈ {M, E, F, N, D}. Macaé (3302403, esfera M): 111 compras = Município 95 + Fundo Municipal de Saúde 11 + Câmara 5; as 95 do Município batem exatamente com as 95 do `raw_pncp` (API, CNPJ da prefeitura) no mesmo mês. Itaboraí (3301900): 14 no ComprasGov vs 15 na API (93%), só a Prefeitura. Magé (3302502): 0 vs 3 na API (confirma cobertura ~0%). São João de Meriti (3305109): 0.
- Consórcios intermunicipais aparecem com esfera `N` (92 no mês) e as linhas com `unidade_subrogada`/`orgao_subrogado` (122) têm esfera F, E ou N, nenhuma M: o filtro de esfera já os exclui.
- `raw_pncp.compras` local tem ~90 CNPJs (prefeituras, fundos, câmaras) de dez/2025 a nov/2026, sem coluna de origem.

## Decisões do planning

**D1. Destino do `raw_pncp` já carregado: manter e separar por origem.**
- Novo schema `raw_comprasgov` (`compras`, `itens`, `itens_resultados`, mesmas colunas TEXT do `raw_pncp`, Regra 16, mais `arquivo_origem` = `{ano}_{mes}`). O `raw_pncp` (API) não é tocado.
- Staging faz a união e carrega `origem_dado`, em lowercase snake_case (Regra 10): `api_pncp` ou `repositorio_comprasgov`. Mesma `numero_controle_pncp` nas duas origens: vale `api_pncp` (fonte direta, mais completa). Dedupe por `(portal_slug, numero_controle_pncp)` com prioridade explícita.
- `portal_slug` das linhas do ComprasGov vem de `cod_ibge` do cadastro (`dim_portais`), não de CNPJ. A API só traz o CNPJ da Prefeitura; o ComprasGov traz também fundos, autarquias e Câmara, então para esses órgãos a duplicata não ocorre e eles entram como `repositorio_comprasgov`, inclusive em cidades onde a API roda.
- Cobertura por cidade vem do dado, sem lista: o portal é `cobertura_compras = 'pncp_completo'` se tem ao menos uma compra `api_pncp`; senão `somente_comprasgov`. Calculada em dbt (mart pequeno por `portal_slug`), nunca em TypeScript, sem literal de tenant (Regra 23).
- A API continua como está, só para as cidades onde já roda. Não se expande mais.

**D2. Aviso ao cidadão (Regra 27) e lacuna conhecida.**
- Nova linha em `seed_lacunas_conhecidas.csv`: `compras_somente_comprasgov` (fonte `pncp`), aplicada só a portais `somente_comprasgov`, seguindo o padrão de condição das lacunas existentes (a Amelia confere como `condicao_de_aplicacao` é avaliada hoje).
- Texto proposto (passa pelo `editor-cidadao` antes do merge): *"Aqui aparecem as compras que a Prefeitura e os órgãos municipais (fundos, autarquias, Câmara) publicaram pelo ComprasGov, o sistema de compras do governo federal. Compras feitas em outros sistemas não aparecem nesta página, então a lista pode estar incompleta. Isso não quer dizer que a Prefeitura deixou de comprar. Para ver tudo o que foi publicado, consulte o Portal Nacional de Contratações Públicas (pncp.gov.br)."*
- Zero compras no repositório (caso de São João de Meriti, Magé, Cabo Frio): **nunca** "nenhuma compra". Texto: *"Não encontramos compras da Prefeitura ou de órgãos municipais publicadas pelo ComprasGov neste período."* mais o aviso acima.
- Cidades `pncp_completo` (API só da Prefeitura): texto próprio, *"Compras da Prefeitura publicadas no PNCP; dos demais órgãos municipais, só as publicadas pelo ComprasGov"* (o `editor-cidadao` ajusta).
- Sem percentual de cobertura na tela: não há denominador confiável. A medição (Itaboraí/São Gonçalo 100%, Macaé 96%, Belford Roxo 67%, Petrópolis 12%, Meriti/Magé/Cabo Frio 0%) fica no relatório de qualidade interno, não vira número para o cidadão.
- Data: "verificado em" = dia da última carga bem-sucedida (lacuna `verificado_em_mede_nossa_coleta` já cobre); acrescentar "a fonte atualiza uma vez por semana".

**D3. Carga idempotente com reescrita de meses, filtrada por município.**
- Tabela de controle `raw_comprasgov.arquivos` (`url`, `last_modified`, `content_length`, `sha256`, `linhas`, `carregado_em`).
- Cada execução faz HEAD de todos os meses do intervalo e baixa só o que mudou (ou nunca foi carregado). Intervalo: do `ano_inicial` do cadastro até o mês corrente; nada antes de 2021 (memória `anos-antes-de-2021-nao-importam`).
- Por arquivo, **uma transação**: apaga as linhas daquele `arquivo_origem` (cobre registro removido na reescrita) e insere as novas com `ON CONFLICT (numero_controle_pncp) DO UPDATE` (cobre compra que mudou de mês). Falha no meio não deixa mês pela metade.
- **Filtro:** `unidade_orgao_codigo_ibge` ∈ `cod_ibge` do cadastro **e** `orgao_entidade_esfera_id = 'M'` (decisão do Julio, 2026-12-01). Sem lista de CNPJs e sem `pncp_orgaos_por_cnpj`. Formato: o cadastro guarda `cod_ibge` como número de 7 dígitos; comparar como texto com `lpad(…, 7, '0')`; linha com IBGE vazio ou de outro tamanho é descartada e contada no log; teste dbt/Python garante 7 dígitos no cadastro.
- **Consórcios e `unidade_subrogada`:** ficam **fora**. Consórcios intermunicipais têm esfera `N`; compras subrogadas têm esfera F/E/N. Não são do município e juntar misturaria cidades (Regra 23). Registrado como limitação, sem texto ao cidadão.
- **Órgão por compra:** guardar `orgao_entidade_cnpj` e `orgao_entidade_razao_social`; o campo `orgao` do DTO (28.14) já mostra unidade primeiro e razão social em seguida, então Fundo e Câmara aparecem com o nome próprio, não como "Prefeitura".
- Streaming com `csv` (sem carregar o CSV inteiro), descartando cedo as linhas fora do filtro acima.
- Item e resultado só entram se a compra-pai entrou; resultado com `data_cancelamento_pncp` preenchida não conta como fornecedor vencedor (conferir contra `stg_pncp__itens_resultados`).
- Alvo `make elt/comprasgov` (`DESDE`, `ATE`, `CNPJ` opcionais). Primeira carga ≈ 70 meses × ~45 MB; rodar semanalmente após domingo 9h. Registrar a fonte em `fct_coletas_por_fonte` (`periodo_fim` = maior `data_publicacao_pncp`).

**D4. Rio e cidades grandes.**
- Entram pelo mesmo caminho, sem exceção de código: bastam cadastro e `cnpj_prefeitura`. Antes de ligar cada uma, a Amelia mede cobertura (mês fechado: compras do repositório vs. amostra da API) e registra no relatório; **não há corte mínimo**, porque o aviso é explícito e cobertura 0 vira o texto de "não encontramos".
- Métricas e alertas derivados do conjunto de compras (percentual por modalidade, "muitas dispensas", `test_fct_anomalias_fiscais_licitacoes_pncp`) ficam **desligados** para `somente_comprasgov`: um subconjunto de 12% não sustenta comparação nem suspeita. A lista, os itens e os valores aparecem.

## Boundaries & Constraints

**Always:** Regras 9, 10, 15, 16, 19, 23 (sem CNPJ, slug, UF ou ano fixos; todo join com `portal_slug`; `GROUP BY` com `portal_slug`), 25, 27. Código técnico novo em inglês, domínio fiscal em português. Regra e dado em dbt e `@transparencia/db`; UI só renderiza e traduz códigos. Pinned versions para qualquer dependência nova (preferir só stdlib + `requests`, já usados).

**Never:** rodar carga, dbt ou DDL fora do banco local `5544` (Regra 15); push; apagar ou reescrever `raw_pncp`; afirmar ou sugerir irregularidade pela ausência de compra; mostrar "nenhuma compra"; percentual de cobertura ao cidadão.

## I/O & Edge-Case Matrix

| Cenário | Estado | Resultado |
|---|---|---|
| Mês sem mudança | HEAD igual ao registrado | não baixa, não escreve |
| Mês reescrito | `Last-Modified` novo, compra sumiu do arquivo | linhas do `arquivo_origem` substituídas; compra some do raw |
| Compra excluída | `contratacao_excluida = True` | não entra; se já entrou, sai |
| Mesma compra nas duas origens | `api_pncp` e `repositorio_comprasgov` | uma linha, `origem_dado = api_pncp` |
| Fundo/Câmara municipal | esfera M, IBGE da cidade, CNPJ diferente da Prefeitura | entra como `repositorio_comprasgov`, órgão com razão social própria |
| Órgão estadual/federal na cidade | esfera E ou F, mesmo IBGE | não entra |
| Consórcio ou unidade subrogada | esfera N, ou `unidade_subrogada` preenchida | não entra |
| IBGE vazio ou ≠ 7 dígitos | linha ou cadastro | linha descartada e contada; cadastro reprova no teste |
| Mesmos números em duas cidades | `numero_compra` igual, CNPJ diferente | sem mistura (`portal_slug` em todo join) |
| Cidade com 0 compras no repositório | CNPJ ausente nos CSVs | tela com aviso de "não encontramos", sem lista vazia nem alerta |
| Cidade com portal municipal | tem licitações do portal | continua só com o portal, sem aviso do ComprasGov |
| Download falha no meio | zip truncado, HTTP erro | transação não confirma; controle não atualiza; próxima execução repete |

## Acceptance Criteria

1. `make elt/comprasgov` carrega os três CSVs do intervalo no banco local, filtrados por `cod_ibge` do cadastro e esfera municipal, e a segunda execução sem mudança na fonte não baixa nem altera nada.
2. Reescrita de mês e exclusão (`contratacao_excluida`) refletem no raw em uma única transação por arquivo.
3. `stg_pncp__*` unem as duas origens com `origem_dado`; `fct_pncp_compras` e `fct_licitacoes_itens` expõem a origem; `dbt test` passa (unicidade por `portal_slug` + `numero_controle_pncp`, `accepted_values` de `origem_dado`, `portal_slug` não nulo).
4. Mart de cobertura por `portal_slug` (`pncp_completo` ou `somente_comprasgov`) calculado em dbt; o loader TypeScript só repassa.
5. Em cidade `somente_comprasgov`, `/licitacoes` mostra a lista de 28.14/28.17 com o aviso de D2 acima da lista; sem compras, mostra o texto de "não encontramos"; nenhuma métrica de comparação nem alerta de licitação aparece.
6. Em cidade `pncp_completo` o texto não diz "só ComprasGov".
7. Contagem real conferida em duas cidades com os CSVs de um mês fechado: uma de cobertura alta (Macaé: esperado 111 = 95 Município + 11 Fundo de Saúde + 5 Câmara) e uma de 0% (Magé: 0); resultado registrado no relatório do item 8.
8. Relatório interno da cobertura medida para cada cidade ligada (inclui Rio e grandes), em `_bmad-output/implementation-artifacts/relatorio-cobertura-comprasgov-28-19.md`.
9. `make test`, `make check`, `make test/ts`, `pnpm typecheck` passam. Nada em produção.

## Testes mínimos

- Python (fixtures de zip pequenos): filtro por IBGE + esfera M (estadual, federal, consórcio e subrogada fora; fundo e Câmara dentro); IBGE de 6 dígitos ou vazio; excluída; idempotência (2ª execução = 0 escritas); reescrita removendo compra; rollback em zip truncado; item/resultado órfão descartado.
- dbt: prioridade `api_pncp`; dois tenants com mesma chave interna sem vazamento; cobertura por portal.
- TypeScript: texto por `cobertura_compras` (3 estados: completo, parcial com compras, zero compras); métricas ocultas em `somente_comprasgov`.

## Revisões antes do `ready-for-dev` → implementação

Feitas aqui pelas lentes do spec, sem subagentes (CLAUDE.md §3); a Amelia confirma os itens marcados. Ajuste de 2026-12-01 (filtro por IBGE) incorporado.

- **Mary (analista):** separar por origem resolve o texto errado sem perder a cobertura da API; filtro por IBGE + esfera M inclui os órgãos municipais e os testes reais batem (Macaé 95 = API). Fica a conferir a regra de cancelamento de resultado.
- **Sally (UX):** aviso acima da lista, não em rodapé; reusar `AlertBox` e o padrão de lacuna; estado "não encontramos" distinto de lista vazia.
- **jurista-fiscal:** a Lei 14.133/21 (art. 174) manda publicar no PNCP; ausência aqui pode ser só o sistema usado, portanto o texto não pode insinuar descumprimento nem de LAI nem da lei de licitações. Pede ressalva de que o portal não substitui a consulta oficial no PNCP.
- **contador-publico:** valores estimado e homologado já seguem 28.14; sem totais agregados por cidade em `somente_comprasgov` (subconjunto), para ninguém ler soma parcial como gasto da Prefeitura.
- **editor-cidadão:** texto de D2 em linguagem comum, sem "PNCP" antes de explicar; "ComprasGov" explicado na primeira frase. Rever a versão final em `texto_cidadao`.

## Risco aceito

Cobertura baixa em cidades que usam outras plataformas (Julio, 2026-12-01). Mitigação: aviso explícito, sem métricas derivadas, relatório interno de cobertura e link para o PNCP.

</frozen-after-approval>
