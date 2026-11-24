# Relatório de viabilidade: cidades do noroeste fluminense só com dados federais e estaduais

**Status:** esqueleto. Preencher depois da rodada local (ver `docs/rodada-cidades-sem-provedor.md`). Nada aqui foi medido ainda.
**Banco:** local (5544), Regra 15. **Rodada:** início `____`, fim `____`. **Lote 1:** `____`. **Lote 2:** `____`.
**Fonte dos números:** `data/rodadas/fontes-nacionais.jsonl` (tempo, linhas, falhas por cidade e fonte) e as consultas abaixo (só `SELECT`; rodar com um usuário somente leitura ou no `psql` local).

Convenção das células: número = linhas carregadas; `sem dado` = a fonte respondeu vazia (não é erro); `erro:<código>` = falha da coleta; `n/a` = fonte não se aplica à cidade. `parcial` = carga feita, mas com requests que falharam (motivo na seção 11).

## 1. Resumo

- Cidades cadastradas: `__` de `__` esperadas (conflitos pulados: `__`).
- Fontes que carregaram para todas: `____`. Fontes com lacuna ou erro: `____`.
- Tempo total da rodada: `__`. Fonte mais lenta: `____`.
- Achados que viram Open Question: `____` (seções 7 e 8).
- Veredito: a extração e as páginas `semProvedorMunicipal` `aguentam / não aguentam` cidades dos perfis encontrados. `____`

## 2. Cadastro

Saída do `--dry-run` confirmada pelo Julio (colar a tabela): slug, nome, `cod_ibge`, população, brasão, status.

| Slug previsto | cod_ibge | Status | Brasão | Observação |
|---|---|---|---|---|
| `aperibe-rj` | 3300159 | | | |
| `bom-jesus-do-itabapoana-rj` | 3300605 | | | |
| `cambuci-rj` | 3300902 | | | |
| `italva-rj` | 3302056 | | | |
| `itaocara-rj` | 3302106 | | | |
| `laje-do-muriae-rj` | 3302304 | | | |
| `miracema-rj` | 3303005 | | | |
| `santo-antonio-de-padua-rj` | 3304706 | | | |
| `sao-jose-de-uba-rj` | 3305133 | | | |
| `varre-sai-rj` | 3306156 | | | |

Os slugs são previsão da spec; vale o que o `--dry-run` imprimiu.

## 3. Cidade × fonte

Última coleta por cidade e fonte (consulta A). `linhas / anos cobertos / defasagem` na mesma célula, quando couber.

| Cidade | SIOPS | SIOPE | CNES e produção | Siconfi RGF | Siconfi MSC | ObrasGov | Emendas federais | Farmácia | TCE-RJ contratos | TCE-RJ licitações |
|---|---|---|---|---|---|---|---|---|---|---|
| `aperibe-rj` | | | | | | | | | | |
| `bom-jesus-do-itabapoana-rj` | | | | | | | | | | |
| `cambuci-rj` | | | | | | | | | | |
| `italva-rj` | | | | | | | | | | |
| `itaocara-rj` | | | | | | | | | | |
| `laje-do-muriae-rj` | | | | | | | | | | |
| `miracema-rj` | | | | | | | | | | |
| `santo-antonio-de-padua-rj` | | | | | | | | | | |
| `sao-jose-de-uba-rj` | | | | | | | | | | |
| `varre-sai-rj` | | | | | | | | | | |

**CNES e produção:** o log da rodada não traz linhas dessa fonte (`rows` nulo, script próprio); usar as consultas A (`saude_rede` e `saude_producao`) e J. A fonte roda uma vez por UF (não por cidade) e o tempo no log é o da execução da UF.

**Notas por fonte:** `____` (ex.: farmácia sem estoque na base federal é "sem dado", nunca erro; Hórus vira e-SUS AF por volta de 15/12/2026).

## 4. Volume do raw

Estimativa da spec (extrapolação de 3 cidades, não medida): ~250 mil linhas novas. Medido: `____` (consulta B). Tabela maior: `____`.

## 5. Tempo por fonte

Do log da rodada (consulta C). O lote 1 dá a medida; o lote 2 confirma.

| Fonte | Mínimo (s) | Mediana (s) | Máximo (s) | Cidades com falha |
|---|---|---|---|---|
| `obrasgov` | | | | |
| `emendas_federais` | | | | |
| `siops` | | | | |
| `siope` | | | | |
| `siconfi_rgf` | | | | |
| `tce_estadual` | | | | |
| `farmacia_sus` | | | | |
| `siconfi_msc` | | | | |
| `saude_datasus` | | | | |

`saude_datasus`: tempo **por UF** (execução única, compartilhada pelas cidades; no lote 1, por cidade, eram ~19 a 20 minutos cada): `__`. Tempo total por cidade das demais fontes (média): `__`. Limite de taxa ou erro de API visto: `____`.

## 6. Periodicidade do RGF

Quais cidades publicam por quadrimestre (`Q`) e quais por semestre (`S`), e se alguma troca ao longo dos anos (consulta D). O texto da tela não pode tratar semestre como atraso (28.10).

| Cidade | Periodicidade (por ano) | Troca de Q para S? | Último período | Anexo 02 (dívida) no período? |
|---|---|---|---|---|
| | | | | |

Revisão pendente do **jurista-fiscal**: população usada para a opção semestral (art. 63 da LRF) e texto "publica a cada seis meses" sem afirmar obrigatoriedade.

## 7. Contratos do TCE-RJ sem área (corte de 30%)

Decisão do Julio: só medir por cidade. Acima de **30%** dos contratos da cidade sem área reconhecida pelos padrões do seed global, o caso vira Open Question; só padrão genérico entra no seed global, nunca linha por cidade (consulta E).

| Cidade | Contratos | Com área (saúde/educação) | Sem área | % sem área | Acima do corte? | Padrões frequentes sem área |
|---|---|---|---|---|---|---|
| | | | | | | |

Open Question (se houver): `____`.

## 8. Reconferência da regra de sanidade da RCL

Regra (28.10): `dado_a_conferir` quando a RCL ajustada foge de mais de 30% dos **dois** vizinhos da mesma série (`portal_slug` + periodicidade). **Não alterar o seed.** Falso positivo vira achado; reabrir o 30% só se **duas ou mais cidades** tiverem período legítimo marcado (decisão do Julio, caso a caso com o contador-publico).

### 8.1 Períodos marcados (consultas F e G)

| Cidade | Periodicidade | Ano | Período | RCL ajustada | Vizinhos (anterior; seguinte) | Classe: (a) erro na fonte, (b) variação real, (c) indeterminado | Como conferiu |
|---|---|---|---|---|---|---|---|
| | | | | | | | |

### 8.2 O que a regra não marca mas parece suspeito (consulta H)

Limitações aceitas: dois períodos seguidos com o mesmo erro, série de um período só, ponta de série.

| Cidade | Situação | Por que suspeito | Anotar como |
|---|---|---|---|
| | | | |

### 8.3 Pontos novos a olhar

1. Cidade que troca de Q para S parte a série em duas (poucos vizinhos): `____`
2. Cidade pequena, RCL baixa e volátil, tende a falso positivo: `____`
3. Pontas de série têm um só vizinho: `____`

### 8.4 Resultado

Falsos positivos: `__` em `__` cidades. Reabrir o 30%? `sim / não` (critério acima). Revisão do **contador-publico**: `____`.

### 8.5 Segunda regra de sanidade: teto de plausibilidade da receita (2026-11-23)

**Limitação encontrada na conferência do contador-publico:** a regra dos vizinhos não pega erro que dura vários períodos seguidos (os vizinhos também estão errados). `miracema-rj` tem RCL de ~23 a 33 mi de 2023p3 a 2025p2 contra 117 a 158 mi em 2021 e 2022, com gasto de pessoal de 366,1% (2024p1), 122,3% (2024p3) e 120,2% (2025p1) como `consistente`; `laje-do-muriae-rj` 2025p1 e 2025p2 trazem 303,1% e 311,7% como `consistente`.

**Regra nova (decisão do Julio), independente dos vizinhos:** despesa com pessoal acima de `percentual_pessoal_maximo_plausivel` da receita corrente líquida (parâmetro novo no seed, domínio `qualidade_dado`, valor 100) vira `qualidade_dado = 'dado_a_conferir'` com `motivo_dado_a_conferir = 'despesa_pessoal_acima_do_plausivel'`, com o mesmo tratamento do que já existia (valor oficial sem barra, sem "acima do limite", nota). É parâmetro **metodológico do portal**, não limite legal; sem base legal de lei. A comparação usa `>`: 100% exato não marca. Convive com `receita_destoa_dos_vizinhos`: com os dois, vale o dos vizinhos.
- **Pessoal** (`fct_pessoal_rgf_metricas`): usa o percentual oficial do Siconfi. Ganhou a coluna `motivo_dado_a_conferir` (nula quando consistente).
- **Dívida** (`fct_divida_rgf_metricas`): a marcação do pessoal **não é herdada**, porque a receita de cada demonstrativo pode estar certa em um e errada no outro no mesmo período (`laje-do-muriae-rj` 2025p2: RCL do pessoal 13,1 mi, da dívida 81,4 mi; em 2024 é o contrário). A dívida cruza a despesa de pessoal do mesmo período com a **própria** receita (Anexo 02), por `portal_slug`, ano, periodicidade e período (chave única nos dois marts, 201 períodos de pessoal e 201 chaves distintas), e usa o mesmo teto e o mesmo motivo. Sem pessoal publicado no período (3 períodos de dívida no banco local), não há cruzamento e nada é marcado. Com dívida líquida negativa, vale como a regra dos vizinhos (a receita errada mina o período).
- **Nota na tela:** o texto passou a dizer só que o valor "parece inconsistente" (antes: "com os períodos vizinhos"), para servir aos dois motivos. Revisão do editor-cidadao pendente.

**Períodos que passam a ser marcados (simulação somente leitura no 5544, 13 cidades, 201 períodos de pessoal):**

| Mart | Cidade | Período (ano e período) | Medida |
|---|---|---|---|
| Pessoal | `laje-do-muriae-rj` | 2025p1, 2025p2 | 303,1% e 311,7% |
| Pessoal | `miracema-rj` | 2024p1, 2024p3, 2025p1 | 366,1%, 122,3% e 120,2% |
| Dívida | `laje-do-muriae-rj` | 2023p3, 2024p1, 2024p2, 2024p3, 2025p1 | pessoal sobre a receita da dívida: 253,3%, 294,8%, 222,0%, 225,8% e 303,1% |
| Dívida | `miracema-rj` | 2024p1, 2024p3, 2025p1 | 366,1%, 122,3% e 120,2% |

Os outros períodos acima de 100% já estavam marcados pela regra dos vizinhos e continuam (`itaperuna-rj` 2023p2, 2023p3 e 2024p3, os três da 28.10, seguem como estão). Nenhum período tem exatamente 100%.

**Risco aceito:** `miracema-rj` 2024p2 (88,5% de pessoal, RCL ~25 mi) continua `consistente`: um teto de 100% não o pega, e isso é decisão aceita pelo Julio (baixar o teto marcaria períodos legítimos). A série de `/pessoal` mostra esse período normalmente.

## 9. Carga órfã de `cod_ibge`

O teste dbt `assert_raw_siconfi_cod_ibge_no_cadastro_do_slug` acusa linhas do raw do Siconfi com `cod_ibge` fora do cadastro do slug (consulta I). Conhecido: `3303401` sob o slug de uma das cidades antigas (12.311 linhas em `siconfi_msc_patrimonial`; não contamina os marts porque eles ligam por `cod_ibge`). Novos achados da rodada: `____`. Limpeza: decisão do Julio depois da rodada; conferir se a produção tem o mesmo resíduo só com autorização (Regra 15).

## 10. Perfis para a validação da UI

Preencher com o que o dado mostrou. Lacuna de eixo = registrar, não inventar fixture com nome.

| Eixo | Cidade que cobre | Lacuna? |
|---|---|---|
| Com estoque de farmácia na base federal | | |
| Sem estoque de farmácia | | |
| Muitas emendas e obras | | |
| Poucas (ou zero) emendas e obras | | |
| RGF trimestral (Q) | | |
| RGF semestral (S) | | |
| Com Anexo 02 (dívida) no período | | |
| Sem Anexo 02 no período | | |
| População abaixo de 10 mil | | |
| Contratos do TCE com unidade gestora reconhecida | | |
| Contratos do TCE sem unidade gestora reconhecida | | |
| Série curta de RCL | | |

## 11. Falhas e erros da rodada

Incluir aqui as tentativas `partial` (carga ok com requests falhos, conta como concluída) e as `failed` (carga não ocorreu), com o `error` do log.

| Cidade | Fonte | Status | Erro | Causa e tratamento |
|---|---|---|---|---|
| | | | | |

Cidade sem contratos no TCE-RJ: o nome do ente vem do cadastro (`cidade_clean`, hífen preservado). Listar a causa se houver.

## 12. Revisões pendentes

| Revisor | O quê | Quando |
|---|---|---|
| jurista-fiscal | população da opção semestral (art. 63 LRF); texto "publica a cada seis meses"; volta ao prazo quadrimestral (art. 63 §2º) | antes da validação da UI |
| contador-publico | classificação dos períodos marcados na seção 8; leitura das colunas Q e S; resíduo de carga (seção 9); zero em RGF de cidade pequena é "sem movimento" ou ausência | depois da rodada |
| editor-cidadao | textos que a validação da UI revelar como "presumem dado presente" | durante a validação |
| Sally | buracos de layout com perfis extremos (sem emendas, sem obras, série curta, nome longo, 13 cidades na lista da home e na sidebar) | durante a validação |

Sem revisão humana: risco aceito conforme a orientação do projeto; registrar aqui o que ficou sem parecer.

## 13. Extração em massa por UF: spike

**Pergunta (diretriz de 2026-11-23):** a meta é carregar as 92 cidades do RJ; para cada fonte que hoje roda por cidade, existe via por estado ou nacional (arquivo em massa, parâmetro de UF, endpoint sem filtro por ente) para extrair uma vez e filtrar por `cod_ibge`?

**Como foi feito:** só leitura, 2026-11-23, com o user agent e o intervalo mínimo dos extratores, poucas requisições por fonte (uma página pequena para ler totais e latência). Nada foi gravado, nenhum extrator foi alterado, o 5544 e o 5545 não foram tocados. Tempos de resposta abaixo são de uma ou duas chamadas, **não são benchmark**. Estimativas de ganho partem dos tempos medidos do lote 1 (RGF ~3 min, MSC ~95 s, ObrasGov ~100 s e SIOPS ~36 s por cidade) e do número de chamadas lido no código. O que não foi confirmado na fonte está marcado **NÃO VERIFICADO**.

### 13.1 Resumo

| Fonte | Via em massa? | O que reduz | Ganho estimado para 92 cidades | Risco |
|---|---|---|---|---|
| `siconfi_rgf` | **Não** há arquivo nem filtro por UF; `id_ente` é obrigatório. **Há** como cortar ~85% das chamadas: `/extrato_entregas` diz quais períodos e tipo o ente entregou, e `no_anexo` é opcional | chamadas por cidade e ano: de 30 para ~4 | ~4,6 h para ~35 min (**MEDIDO**: seção 13.7; implementado) | baixo |
| `siconfi_msc` | **Não**; `id_ente` obrigatório; só o extrato evita meses não entregues | poucas chamadas (os meses futuros e os não entregues) | desprezível no primeiro carregamento (~10%) | baixo |
| `obrasgov` | **Sim**: `geometria` e `projeto-investimento` filtram por UF; as demais tabelas são pequenas e paginam sem filtro | de ~100 s por cidade para uma varredura única (~930 chamadas) | ~2,6 h para ~15 min (**NÃO MEDIDO**) | médio |
| `siops` | **Já é em massa** para ano fechado (TABNET devolve os 5.568 municípios); o custo por cidade vem de repetir o TABNET a cada chamada | chamar o extrator com a lista de cidades da UF | ~55 min para ~17 min (**NÃO MEDIDO**, divisão inferida do código) | baixo a médio (tudo ou nada) |
| `tce_estadual` | **Sim**: omitindo `municipio`, a API devolve todos os entes do ano, paginado | uma varredura por ano e conjunto, filtrada pelo nome do ente | **NÃO VERIFICADO** (volume total desconhecido; ordem de minutos contra horas) | médio |
| `emendas_federais` | **Já é em massa** (zip nacional de ~47 MB, em cache por dia) | só a releitura do CSV a cada cidade | pequeno, **NÃO MEDIDO** | baixo |
| `farmacia_sus` | O estoque aceita `codigo_uf`, mas **não reduz chamadas** (as linhas são as mesmas, ~1.000 por página) | nada relevante | ~0 | n/a |
| `siope` | **Não**: com mais de um `codMuni` a API devolve o **agregado** dos municípios (um `codEnte` 0), não uma linha por município | só o cache dos metadados dos indicadores (segundos por cidade) | desprezível | n/a |
| `saude_datasus` | Já tratado: roda uma vez por UF | (feito) | ~20 min por UF, não por cidade | n/a |

### 13.2 Siconfi: RGF e MSC (API do Tesouro Nacional)

- **Via:** `https://apidatalake.tesouro.gov.br/ords/siconfi/tt/{rgf,msc_patrimonial,extrato_entregas,entes}`, JSON paginado (ORDS). Documentação OpenAPI em `https://apidatalake.tesouro.gov.br/docs/siconfi.yaml`. Não existe arquivo em massa de RGF nem de MSC: no Tesouro Transparente (CKAN) os conjuntos "Relatório de Gestão Fiscal (RGF)" e "Informações Patrimoniais da MSC" têm só o recurso "API" e o PDF de metadados. O download CSV por estado que o Siconfi oferece na consulta do Finbra é de outras tabelas (Finbra/DCA), por formulário, não do RGF nem da MSC (**NÃO VERIFICADO** na fonte além da página do manual).
- **Filtro por UF ou lista de entes:** não. Verificado: sem `id_ente` a resposta é `200` com `items: []`; os parâmetros `uf` e `q={"uf":"RJ"}` também devolvem vazio. O `id_ente` é um código IBGE único e obrigatório (RGF e MSC).
- **O que há de útil:**
  1. `/entes`: **todos os 5.598 entes em uma chamada** (867 KB, ~0,3 s), com `cod_ibge`, `uf`, `esfera` e `populacao`. Dá a lista das 92 cidades do RJ e a população (corte de 50 mil habitantes do RGF semestral) sem consulta por cidade.
  2. `/extrato_entregas?id_ente=&an_referencia=`: uma chamada (~0,5 s, ~11 KB) por cidade e ano diz o que o ente entregou. Para a Prefeitura (Porciúncula 2024): "Relatório de Gestão Fiscal" `Q` períodos 1 a 3, MSC Agregada meses 1 a 12. Para uma cidade semestral (Natividade 2024): "Relatório de Gestão Fiscal Simplificado" `S` períodos 1 e 2. As linhas da Câmara vêm misturadas na mesma resposta.
  3. `no_anexo` é opcional na documentação e foi confirmado: sem ele, **uma chamada devolve os seis anexos** (Porciúncula 2024 Q3: 427 linhas, 172 KB; os 174 do Anexo 01 são os mesmos da consulta com filtro). Uma primeira tentativa estourou 60 s e a repetição respondeu em 0,1 s (provável carga fria): manter o retry atual.
- **RGF hoje:** por cidade e ano, 5 períodos (Q 1 a 3 e S 1 e 2) × 2 tipos × 3 anexos = **30 chamadas**; seis anos dão 180 chamadas, o que coincide com ~3 min no intervalo mínimo de 1 s.
- **Mudança no extrator RGF:** por cidade e ano, uma chamada ao extrato; consultar só a periodicidade e os períodos entregues (`Relatório de Gestão Fiscal` = tipo `RGF`; `... Simplificado` = tipo `RGF Simplificado`), com `no_anexo` omitido e filtro local dos anexos 01, 02 e 06. Cerca de 1 + 3 chamadas por ano, ~24 por cidade (**de 180 para ~24**). Ganho: ~3 min para ~30 s por cidade, ou ~4,6 h para ~45 min em 92 cidades (**NÃO MEDIDO**, vem da contagem de chamadas).
- **Riscos RGF:** (a) a resposta sem `no_anexo` é maior (172 KB por período) e a paginação passa a importar, com `limit` de 5.000; (b) o extrato mistura Câmara e Prefeitura: usar a união das entregas como lista de períodos a consultar (consultar a mais é inofensivo, a API devolve vazio); (c) cidade que entregou fora do esperado ou retificou depois: a decisão do extrato vale no momento da leitura; (d) o que a API chama de "entregue" pode estar à frente da carga nos agregados (**NÃO VERIFICADO**).
- **MSC:** os 6 parâmetros são obrigatórios e a MSC não tem versão agregada por UF. Hoje são 12 meses × anos, ~72 a 82 chamadas por cidade (~95 s). O extrato só evita os meses futuros do ano corrente e os não entregues: ~10%. **O gargalo é o intervalo mínimo, não o servidor**: as respostas medidas levam 0,1 a 0,5 s e o extrator espera 1 s entre chamadas. Reduzir para 0,5 s dobraria a velocidade, mas o limite de taxa da API do Tesouro não está documentado (**NÃO VERIFICADO**); processar cidades em paralelo teria o mesmo risco.
- **Atualização:** a frequência de atualização do conjunto no Tesouro Transparente consta como "Mensal" (metadado do dataset do RGF); a do banco da API **NÃO VERIFICADO**. A defasagem do ente é a do prazo legal (30 dias após o fim do quadrimestre, segundo o guia do Siconfi).
- **Carga incremental (vale para RGF e MSC, não é "em massa"):** depois do primeiro carregamento, anos fechados quase não mudam (só retificação); reextrair só o ano corrente e o anterior corta o custo recorrente. É decisão de produto sobre retificações.

### 13.3 ObrasGov

- **Via:** `https://api-publica.obrasgov.gestao.gov.br/obras` (JSON paginado; `total_pages` e `total_items` na resposta; `tamanho_da_pagina` no máximo **200**, acima disso `422`). OpenAPI em `/obras/openapi.json`. `/data-atualizacao` devolve a data da última atualização da base (2026-11-23): serve de gatilho para pular a extração quando nada mudou.
- **Filtro por UF:**
  - `GET /geometria?sg_uf=RJ`: **6.880 geometrias, 35 páginas de 200** (~0,3 s cada), cada uma com `id_projeto_investimento`, `cod_ibge` e `no_municipio`. É o jeito de saber a qual município cada projeto pertence.
  - `GET /projeto-investimento?uf_principal=RJ`: **5.386 projetos, 27 páginas de 200** (~3,5 s por página, ~440 KB). Um pedido de 100 por página estourou 90 s uma vez: o endpoint é pesado e instável.
  - `execucao-fisica`, `empenho`, `historico-situacao-cancelada-paralisada` e `contrato` **não têm filtro por UF** (só por `id_projeto_investimento`), mas são pequenas no país inteiro: 74.485, 89.868, 8.373 e 7.626 linhas. Uma página de 200 leva 0,3 a 0,8 s. Varredura nacional: ~373, ~450, ~42 e ~39 páginas, filtradas depois pelos ids dos projetos do estado.
- **Hoje:** `geometria?cod_ibge=` e, para cada projeto da cidade, uma chamada ao detalhe, à execução física, às paralisações e aos empenhos (~100 s por cidade).
- **Mudança no extrator:** uma varredura por UF: `geometria` (35 chamadas) para mapear projeto a `cod_ibge`, `projeto-investimento` por UF (27) e as três tabelas de apoio por varredura nacional (~865), tudo filtrado em memória pelos projetos do estado. Cerca de **930 chamadas**, estimadas em **10 a 15 min** para o estado inteiro (**NÃO MEDIDO** de ponta a ponta), contra ~2,6 h por cidade (92 × 100 s). A saída continua por portal (mesmo contrato de arquivos).
- **Riscos:** (a) projeto de uma UF com `uf_principal` diferente da UF da geometria: tratar a `geometria` como autoridade da cidade e buscar o detalhe por id dos que faltarem; (b) mudança da base entre páginas (deriva de paginação) durante uma varredura de ~10 min: reler as primeiras páginas ao fim ou usar `data-atualizacao` antes e depois; (c) o extrator de empenhos hoje corta em 100 páginas por projeto, o que na varredura nacional (450 páginas de 200) precisa ser ajustado; (d) o endpoint de projetos já deu timeout: manter retry e backoff.

### 13.4 Demais fontes

- **SIOPS:** o TABNET (`siops-asp.datasus.gov.br`, `tabcgi.exe`) já é em massa: uma requisição por indicador e ano devolve os 5.568 municípios. O `extrair_siops` recebe uma **lista** de portais, mas o `run.py` o chama com um portal só, e então repete as ~30 requisições do TABNET (5 anos fechados × 6 indicadores) para cada cidade, o que explica a maior parte dos ~36 s (inferência do código, **NÃO MEDIDO** por requisição). Mudança: chamar com todas as cidades da UF. Por cidade ficariam só as consultas por ano (~10). Ganho estimado: de ~55 min para ~17 min em 92 cidades. Risco: a semântica é "tudo ou nada" (uma lacuna levanta `SiopsError`), então uma cidade com problema aborta o lote do estado; em modo lote seria preciso isolar por cidade, o que mudaria a regra de segurança atual.
- **TCE-RJ (`tce_estadual`):** `https://dados.tcerj.tc.br/api/v1/{contratos_municipio,licitacoes}`. Verificado: **sem o parâmetro `municipio`, a API devolve todos os entes do ano** (uma página de 1.000 linhas de 2025 trouxe 83 a 89 entes distintos, 0,8 MB, em 1,5 a 2,1 s). O campo `Count` devolve o tamanho da página, não o total; o volume estadual por ano **não foi medido**. A consulta filtrada por `municipio` foi mais lenta no teste (70 s para 5 linhas de Itaperuna, contra 13 s sem filtro): a API é lenta e variável. Mudança: paginar o ano inteiro (sem `municipio`) e filtrar por `Ente` normalizado (o mesmo `cidade_clean`, com hífen). Ganho: **NÃO VERIFICADO**; como a Itaperuna tem ~1,95 mil linhas, 92 cidades somariam da ordem de 200 mil linhas, cerca de 200 páginas por conjunto e ano em 2 s (**estimativa**), contra uma consulta lenta por cidade. Risco: nome do ente diferente do cadastro continua valendo (hoje ele falha cedo; em massa a cidade sumiria em silêncio, então é preciso listar as cidades sem linhas).
- **Emendas federais:** já é em massa. O extrator baixa o zip nacional de ~47 MB do Portal da Transparência (`https://portaldatransparencia.gov.br/download-de-dados/emendas-parlamentares/UNICO`) uma vez por dia (cache em `data/cache/emendas_federais`) e filtra por cidade lendo cinco CSV em streaming. Não há ganho de rede; uma passada única para todas as cidades economiza só a releitura (tempo **NÃO MEDIDO**).
- **Farmácia (BNAFAR e Hórus):** `https://apidadosabertos.saude.gov.br/daf/estoque-medicamentos-bnafar-horus` aceita `codigo_uf=33` (verificado: 1.000 linhas todas da UF 33, 2 s por página, 0,8 MB) e **sem nenhum filtro estoura 60 s**. Como as linhas do estado são a soma das linhas das cidades (~12 a 15 mil por cidade com estoque, ~15 páginas), consultar por UF não reduz chamadas. Sem mudança recomendada.
- **SIOPE (FNDE):** `https://www.fnde.gov.br/siope/relatorioGerencialIndicador.do`. O corpo aceita listas em `codMuni`, mas **verificado**: com dois ou três municípios a resposta traz as mesmas 4 linhas com `codEnte: 0`, ou seja, o valor agregado dos municípios, sem abertura por município. Não serve para lote. Sobra o cache dos metadados dos indicadores (`resolver_indicadores`, ~0,5 s por grupo por cidade).

### 13.7 RGF por extrato de entregas: implementado e medido

**Decisão do Julio (2026-11-23):** o RGF em massa entra na 28.7; SIOPS e ObrasGov em massa ficam para a 28.12. A mudança está no `siconfi_rgf.py`: por cidade e exercício, uma chamada ao `/extrato_entregas` diz o tipo de demonstrativo, a periodicidade e os períodos que o ente entregou; para cada um, uma chamada ao RGF **sem `no_anexo`** traz os seis anexos, e o extrator guarda só o 01, o 02 e o 06. Colunas, chave primária, normalização das colunas e o campo do tipo (RGF ou RGF Simplificado) são os mesmos de antes: o raw gravado é idêntico.

**Paridade, sem gravar nada** (`elt/scripts/conferir_rgf_com_raw.py`): extrai pela via nova (rede somente leitura, user agent e intervalo de 1 s do extrator) e compara, pela chave do raw, o conjunto de linhas com `raw_siconfi.siconfi_rgf` do banco local, lido em transação somente leitura. Compara também valor, conta e população; ignora só `data_extracao`. Anos 2021 a 2026, medido em 2026-11-23:

| Portal | Periodicidade | Linhas do raw | Linhas da via nova | Diferenças | Requisições HTTP | Segundos |
|---|---|---|---|---|---|---|
| `itaperuna-rj` | Q | 4.312 | 4.312 | 0 | 23 | 23,1 |
| `porciuncula_prefeitura` | Q | 4.137 | 4.137 | 0 | 23 | 23,2 |
| `santo-antonio-de-padua-rj` | Q | 3.560 | 3.560 | 0 | 23 | 22,7 |
| `varre-sai-rj` | Q | 3.776 | 3.776 | 0 | 23 | 22,7 |
| `italva-rj` | S (simplificado) | 2.387 | 2.387 | 0 | 17 | 16,7 |
| `natividade_prefeitura` | S (simplificado) | 2.483 | 2.483 | 0 | 17 | 17,0 |

- **Resultado: idêntico nos seis portais** (20.655 linhas): nenhuma linha só de um lado, nenhum valor, conta ou população diferente. Cobre os dois perfis (quadrimestral e semestral simplificado).
- **Ganho medido:** de 180 requisições e ~3 min por cidade (6 exercícios × 30) para **17 a 23 requisições e 17 a 23 s**, o que dá ~8 a 10 vezes menos chamadas e tempo. Para 92 cidades: de ~4,6 h para ~**35 min** (92 × ~23 s, com o intervalo de 1 s mantido). O ganho do relatório de ~85% de chamadas se confirmou.
- **Uso do `/entes`:** não entrou. O cadastro já traz a população pelo censo do IBGE (tabela 4714), e o `/entes` seria uma segunda fonte para o mesmo dado; sem necessidade agora. Segue disponível se a lista dos 92 vier a ser conferida contra o Tesouro.
- **Cuidados:** (a) linha sem `anexo` na resposta (não ocorreu nos seis portais) é descartada com aviso, pois sem `no_anexo` não há anexo pedido para assumir; (b) falha ao ler o extrato propaga como erro do ano (sem ele não dá para distinguir "não publicou" de "não sei"); (c) a paridade vale para o que o raw já tinha; cidade nova só se confirma depois da recarga.
- **Recarga:** a recarga com a nova via é do Julio, depois do commit: `make elt/national-sources PORTAIS="<cidades>" FONTES="siconfi_rgf" FORCE=1`, no banco local. O load é idempotente (upsert pela chave), então repetir é seguro.

### 13.8 MSC mensal e a janela das outras fontes por período

**MSC (implementado, decisão do Julio em 2026-11-23).** `--months AAAAMM...` no `siconfi_msc.py`, no `extract/run.py` e no runner (`MONTHS=` no make). Com `--months`: 1 requisição por mês e por cidade, um arquivo raw por mês, e só esses meses são carregados; sem `--months`, o ano inteiro continua igual. O `load` é upsert pela chave (que inclui `mes_referencia`) e um teste confirma que reprocessar um mês não duplica nem apaga os demais.
- **Paridade medida, sem gravar:** `italva-rj` 2026-09: 165 linhas pela via mensal, 165 no raw da carga anual, 0 diferenças (1 requisição, 0,1 s). `itaperuna-rj` 2025-12: 201 e 201, 0 diferenças (1 requisição, 1,5 s). Um teste sintético repete a conferência mês a mês contra `extract_ano`.
- **Estimativa de tempo:** ~1,5 s por cidade por mês (a conta de 1 requisição mais o intervalo de 1 s); para 92 cidades, **2 a 3 min por mês** contra ~2,4 h da carga anual.

**Diagnóstico: as outras fontes por período precisam de janela equivalente? Não implementado, só registrado.**

| Fonte | Custo por cidade hoje | Janela existente | Conclusão |
|---|---|---|---|
| `siconfi_rgf` | com o extrato, ~4 chamadas por ano (1 extrato + 1 por período entregue); 17 a 23 por carga de 6 exercícios | `YEARS` (o `run.py` já itera `--years`) | **Não precisa de opção nova.** A atualização recorrente é `YEARS="<ano corrente>"`: ~4 chamadas e ~4 s por cidade, ~6 min para 92. Incluir o ano anterior se houver retificação. |
| `siops` | `extrair_siops` por cidade: TABNET dos anos fechados (6 indicadores por ano) mais a consulta por ano | `YEARS` (o extrator só chama o TABNET para ano anterior ao corrente) | **Não precisa.** Com `YEARS="<ano corrente>"` não há chamada ao TABNET: só a consulta por bimestre (até 5 tentativas). O custo alto continua sendo o do TABNET repetido por cidade na carga completa (28.12, SIOPS por UF). |
| `siope` | por cidade: metadados dos indicadores mais uma consulta anual e uma bimestral por grupo | `YEARS` | **Não precisa.** `YEARS="<ano corrente>"` limita a consulta; o ganho de um recorte mensal seria de poucas chamadas. |

A MSC foi a exceção porque o ano é grosso demais para a periodicidade da fonte (12 meses por ano, publicados um a um); nas outras, a unidade de publicação já é o ano, o bimestre ou o quadrimestre, e `YEARS` já é um corte suficiente. Os custos recorrentes de SIOPS e SIOPE por cidade são **NÃO MEDIDOS** (inferidos do código).

### 13.5 Recomendação

1. **RGF primeiro** (maior ganho com menor risco): mesma API e mesmos campos, só menos chamadas (extrato mais `no_anexo` omitido). ~4,6 h para ~45 min em 92 cidades. Aproveitar a `/entes` para listar as 92 cidades e as populações.
2. **ObrasGov por UF** em seguida: ~2,6 h para ~15 min, mas é a mudança maior (varredura única, junção em memória, cuidado com deriva de paginação).
3. **SIOPS por UF:** troca pequena (o extrator já aceita lista), ~55 min para ~17 min; decidir como isolar a falha de uma cidade sem perder a regra "tudo ou nada" por cidade.
4. **TCE-RJ em massa:** só depois de **medir o volume estadual** (uma varredura de um ano e um conjunto, somente leitura) para confirmar o ganho.
5. **MSC:** sem via em massa; o que vale é decisão de intervalo mínimo e paralelismo (limite de taxa **NÃO VERIFICADO**) e, depois do primeiro carregamento, a carga incremental.
6. **Emendas, farmácia e SIOPE:** sem mudança.

**Total estimado para 92 cidades (medidos no lote 1, sem TCE-RJ, emendas, farmácia e SIOPE):** RGF 4,6 h + MSC 2,4 h + ObrasGov 2,6 h + SIOPS 0,9 h ≈ **10,5 h**. Com RGF, ObrasGov e SIOPS em massa: ~45 min + 2,4 h + ~15 min + ~17 min ≈ **3,7 h**, uma economia de ~6,8 h (**NÃO MEDIDO**: estimativa por contagem de chamadas). A MSC passa a ser o gargalo e só cai com decisão de intervalo mínimo ou paralelismo.

### 13.6 Não verificado

- Volume total estadual de contratos e licitações do TCE-RJ e o ganho real dessa fonte.
- Tempo de ponta a ponta da varredura do ObrasGov (as páginas foram medidas de forma isolada).
- Divisão do tempo do SIOPS entre TABNET e consulta por ano (inferida do código).
- Limite de taxa das APIs do Tesouro e do ObrasGov com intervalo menor que o atual.
- Existência de arquivo em massa do RGF ou da MSC fora da API (só se encontrou a API; o download por estado do Finbra cobre outras tabelas).
- Reflexo imediato no extrato de uma retificação do RGF.

## 14. Avisos do `dbt test` depois do lote 1

Resultado do `dbt test` do Julio no banco local (5544) depois do lote 1: 5 avisos (`warn`) e 2 erros. Os 2 erros (granularidade `bimestre` e natureza `cooperativa`) foram corrigidos à parte (valores legítimos que as cidades novas trouxeram). Os 5 avisos foram classificados em 2026-11-23 com `SELECT` somente leitura sobre o SQL compilado de cada teste. **Nenhum foi corrigido aqui**: o que é pré-existente fica registrado. Portais antigos = os três que já existiam antes da 28.7 (`itaperuna-rj`, `natividade_prefeitura`, `porciuncula_prefeitura`); portais novos = os cadastrados pela 28.7.

| Aviso | Linhas | Classe | O que é |
|---|---|---|---|
| `assert_fontes_stn_pendentes_de_conferencia` | 1 | **Pré-existente** | Código de fonte STN `1721` (descrição do portal "FEP") sem conferência na referência dos portais municipais; a descrição do seed STN é "Transferências da União Referentes a Cessão Onerosa de Petróleo". Os seeds de fonte STN não mudaram desde a base da 28.7. |
| `assert_fontes_stn_ausentes_no_seed` | 5 | **Pré-existente** | Códigos `1001`, `1212`, `1311`, `1312` e `1970` aparecem na receita de `porciuncula_prefeitura` (1 a 19 linhas cada) e não existem em `seed_fontes_recursos_stn`. **Não é falta de linha de fonte para as cidades novas**: elas não têm receita municipal (`fct_receitas`) e nenhum desses códigos vem delas. É lacuna do seed nacional de fontes. |
| `assert_raw_siconfi_cod_ibge_no_cadastro_do_slug` | 1 | **Esperado e pré-existente** | `siconfi_msc_patrimonial`, slug `natividade_prefeitura`, `cod_ibge` `3303401`, 12.311 linhas (a carga órfã já conhecida). Nenhuma carga órfã nova veio das cidades novas (RGF e MSC). |
| `fct_saude_minimo_constitucional`: `not divergencia_entre_vias` | 9 | **Misto** | Divergência entre as duas vias do SIOPS (TABNET e consulta por ano). 4 linhas de portais antigos (`itaperuna-rj` 2025, `natividade_prefeitura` 2024, `porciuncula_prefeitura` 2024 e 2025) e **5 de cidades novas** (`italva-rj` 2024 e 2025, `santo-antonio-de-padua-rj` 2024 e 2025, `varre-sai-rj` 2024). Detalhe abaixo. |
| `receitas_folhas_conciliam_com_topo_fct_receitas` | 21 | **Pré-existente** | Só `porciuncula_prefeitura` (10 anos, 2017 a 2026) e `natividade_prefeitura` (11 linhas: empresas 1 e 6); a soma das folhas da receita orçamentária não fecha com o topo (1 e 2). As cidades novas não têm receita municipal e não entram. Em `natividade_prefeitura` a empresa 6 destoa muito (folhas ~R$ 26 milhões contra topo ~R$ 6,7 milhões em 2025), o que merece olhar à parte. |

**Divergência do SIOPS: as duas vias (consulta K).** Diferença absoluta entre o valor do TABNET e o da consulta por ano, em ano fechado:

| Portal | Ano | Indicador | TABNET | Consulta por ano | Diferença |
|---|---|---|---|---|---|
| `italva-rj` | 2024 | 3.1 | 68,92 | 63,07 | 5,85 |
| `italva-rj` | 2025 | 3.1 | 70,55 | 65,64 | 4,91 |
| `itaperuna-rj` | 2025 | 3.1 | 72,38 | 71,29 | 1,09 |
| `natividade_prefeitura` | 2024 | 2.1 | 2.520,07 | 2.599,65 | 79,58 |
| `porciuncula_prefeitura` | 2024 | 2.1 | 2.768,73 | 2.855,86 | 87,13 |
| `porciuncula_prefeitura` | 2025 | 3.1 | 58,30 | 52,74 | 5,56 |
| `santo-antonio-de-padua-rj` | 2024 | 3.1 | 73,92 | 50,78 | 23,14 |
| `santo-antonio-de-padua-rj` | 2025 | 3.1 | 102,49 | 75,15 | 27,34 |
| `varre-sai-rj` | 2024 | 3.1 | 46,75 | 44,22 | 2,53 |

- O padrão é o mesmo nos portais antigos e nos novos: o 3.1 (transferências do SUS sobre a despesa total) vem **maior no TABNET do que na consulta por ano** em 7 das 9 linhas, e o 2.1 vem menor. Diferenças de 1 a 6 pontos podem ser de data de fechamento ou retificação entre as vias; as de **Santo Antônio de Pádua (23 e 27 pontos)** são grandes. **Causa NÃO VERIFICADA.**
- O TABNET de Pádua em 2025 passa de 100% (102,49) em ano fechado, o que confirma que o 3.1 não tem teto (a trava de faixa já foi corrigida).
- O mart usa a consulta por ano para o 3.1 e o 2.1 ("via oficial do município") e o `apps/web` não exibe o 3.1 hoje, então nada na tela depende desse número. Pedir ao **contador-publico** a leitura de qual via vale antes de o 3.1 aparecer em tela.

**Resumo:** dos 5 avisos, 3 são só pré-existentes (STN pendente, STN ausente e receita), 1 é a carga órfã esperada e 1 mistura os dois (SIOPS, com 5 linhas das cidades novas). Nenhum vem de falha das cidades novas na extração.

## 15. Achado do lote 2: HTTP 422 do TCE-RJ

**Sintoma (rodada do Julio, 2026-11-23):** 2 falhas em `tce_estadual`, ambas HTTP 422: `bom-jesus-do-itabapoana-rj` (`contratos_municipio`, ano 2024) e `itaocara-rj` (`licitacoes`, ano 2021). As outras cinco cidades novas passaram.

**Causa (reproduzida, só leitura):** o 422 não tem relação com o nome do município nem com o ano. O corpo é de validação da **resposta** da própria API (`{"detail": [{"loc": ["response", "Contratos", 93, "CNPJCPFContratado"], "msg": "none is not an allowed value"}]}`): um único registro da fonte tem um campo nulo que o modelo de saída da API não aceita, e ela recusa a página inteira.
- **Determinístico:** repetido três vezes (a rodada do Julio e duas minhas), com o mesmo resultado. Nome e acentuação batem: os registros devolvidos são do ente certo (a spec 28.7 conferiu os nomes em um ano; os nomes estão certos nos outros).
- **Alcance:** exatamente um ano de uma consulta por cidade. Verificados os 6 exercícios (2021 a 2026) dos dois conjuntos das duas cidades: só `contratos_municipio` 2024 de Bom Jesus (campo `CNPJCPFContratado`) e `licitacoes` 2021 de Itaocara (campo `NumeroEdital`) falham; os outros 22 anos respondem 200. É o mesmo comportamento que um registro novo pode causar em qualquer cidade, a qualquer momento.
- **O registro ruim é um só e "muda de posição":** no Itaocara 2021 o 422 apontou as posições 33, 22, 12, 26, 43, 54 e 60 conforme o `limite` pedido, mas o ano inteiro (90 linhas) tem **1** `NumeroEdital` nulo. A API devolve a ordem das linhas de forma diferente a cada tamanho de página. Por isso a ideia de pular a posição apontada foi descartada: ela jogaria fora linhas boas.

**Correção (`fetch_year` do `tcerj.py`):** quando o 422 tem exatamente o formato de recusa de resposta (todos os itens com `loc` começando por `response`), a extração lê o **ano inteiro** daquele conjunto com `jsonfull=true`, que ignora a paginação e traz todas as linhas, inclusive a do campo nulo (Bom Jesus 2024: 843 linhas; Itaocara 2021: 90 linhas; ~2 s). O fallback é registrado em aviso e em `full_year_fallbacks`. Qualquer outro 422 (corpo desconhecido, parâmetro inválido, ou misturado com erro de parâmetro) continua sendo erro real, sem fallback; erro no próprio `jsonfull` também propaga. O `jsonfull` vem com BOM UTF-8, tratado na leitura. O loader grava tudo como texto e substitui o ano numa transação, então a carga segue idempotente. As datas do `jsonfull` vêm com `T00:00:00.000`; o staging já usa `left(..., 10)`.

**A paginação em si não é estável (achado extra):** a ordem das linhas depende do `limite`, mesmo em ano sem erro (Itaocara 2022: páginas de 20 não reproduzem o conjunto da página de 1.000). Anos com até 1.000 linhas vêm numa consulta só e não são afetados. Medi os anos com mais de 1.000 linhas de Bom Jesus (contratos), comparando a leitura paginada (1.000 por página) com o `jsonfull`, depois de normalizar datas e números:

| Ano | Linhas (paginado) | Linhas (`jsonfull`) | Linhas diferentes (multiconjunto) |
|---|---|---|---|
| 2021 | 2.233 | 2.233 | 3 |
| 2022 | 2.309 | 2.309 | 0 |
| 2023 | 1.552 | 1.552 | 0 |
| 2025 | 1.215 | 1.215 | 0 |
| 2026 | 1.386 | 1.386 | 0 |

Os totais batem em todos os anos e só 3 de 2.233 linhas de 2021 diferem, então a perda observada é pequena, não grande; a API repete linhas idênticas (por isso os "distintos" são bem menos que as linhas), o que o mart já trata. **Recomendação (decisão do Julio): ler todo ano pelo `jsonfull`**, não só no 422: é uma chamada em vez de 2 a 3, determinística e sem a ordem instável. Não implementei, porque muda a via de leitura de todas as cidades; o teste de paridade seria o mesmo da medição acima, aplicado aos anos já carregados.

### 15.1 Decisão do Julio: todo ano de toda cidade pelo `jsonfull`, e a paridade medida

**Decisão (2026-11-23):** o `tce_estadual` lê todo ano de toda cidade pelo `jsonfull=true`: uma chamada determinística por ano e conjunto (12 por cidade, de 2021 ao ano corrente). A paginação por `inicio`/`limite` e o tratamento do 422 que só servia a ela saíram do `tcerj.py`; qualquer 422 volta a ser erro real, e erro no `jsonfull` propaga (nunca vira ano vazio). O loader continua substituindo o ano numa transação (`DELETE` do portal e ano, depois `INSERT`), e um teste confirma que um raw antigo com linha perdida ou repetida é trocado por inteiro, sem tocar nos outros anos nem portais.

**Paridade medida, sem gravar** (`elt/scripts/conferir_tcerj_com_raw.py`; rede somente leitura, raw lido em transação somente leitura; datas, números e tipos normalizados; comparação como multiconjunto, que conta as linhas repetidas que a API devolve). Anos 2021 a 2026, contratos e licitações, medido em 2026-11-23. O raw é de 2026-11-19 (lote 1) ou posterior.

| Portal | Linhas no raw | Linhas pela via nova | Diferem em algum campo | Só no raw (sem valores de execução) | Só na via nova (sem valores de execução) | Requisições / segundos |
|---|---|---|---|---|---|---|
| `itaperuna-rj` | 2.293 | 2.294 | 185 | 0 | 1 | 12 / 6,7 |
| `italva-rj` | 2.318 | 2.318 | 16 | 1 | 1 | 12 / 9,9 |
| `santo-antonio-de-padua-rj` | 1.768 | 1.768 | 0 | 0 | 0 | 12 / 9,9 |
| `sao-jose-de-uba-rj` | 2.007 | 2.007 | 0 | 0 | 0 | 12 / 9,8 |
| `cambuci-rj` | 1.274 | 1.274 | 0 | 0 | 0 | 12 / 9,8 |
| `varre-sai-rj` | 1.599 | 1.599 | 0 | 0 | 0 | 12 / 9,9 |
| `miracema-rj` | 196 | 196 | 0 | 0 | 0 | 12 / 9,7 |
| `aperibe-rj` | 519 | 519 | 0 | 0 | 0 | 12 / 9,7 |
| `laje-do-muriae-rj` | 33 | 33 | 0 | 0 | 0 | 12 / 9,7 |
| `bom-jesus-do-itabapoana-rj` (sem raw) | 0 | 10.379 | n/a | n/a | n/a | 12 / 7,8 |
| `itaocara-rj` (sem raw) | 0 | 2.684 | n/a | n/a | n/a | 12 / 13,6 |

- **Mesmas linhas em 7 das 9 cidades com raw**, com os mesmos totais por ano. As licitações são idênticas em todas. Em `itaperuna-rj` e `italva-rj` as diferenças estão só nos contratos e têm causa conhecida: o **raw é de 19/11 e a fonte atualiza os valores de execução** (empenhado, liquidado e pago). Ignorando esses três campos, Itaperuna fica com 0 linhas só no raw e 1 só na via nova (um contrato novo em 2026, 154 contra 155), e Italva com 1 e 1 (um contrato de 2026 teve `possui_recurso_da_uniao` mudado de "Outros" para "N" na fonte).
- **Nada indica linha perdida ou repetida pela paginação** nessas cidades: os totais batem ano a ano. A medição dos anos grandes de Bom Jesus (seção 15) já tinha mostrado só 3 linhas de 2.233 diferentes em 2021.
- **As duas cidades que davam 422 agora vêm completas:** Bom Jesus 2024 com 843 contratos, e Itaocara 2021 com 90 licitações; 12 chamadas cada, sem erro.
- **Tempo:** ~10 s por cidade (7 a 14 s, só a leitura; a carga vem à parte). No lote 1 e 2 a mesma fonte levou **mediana de 15 s por cidade (extração e carga), com picos de 43 s e 432 s** (a paginação com o filtro por município às vezes demora dezenas de segundos por página) e 2 falhas. Para 92 cidades: ~15 min a ~10 s, contra ~23 min na mediana anterior. **O ganho de tempo é pequeno no caso típico**; o ganho está na correção (sem 422, sem ordem instável, sem anos que mudam de conjunto conforme o `limite`) e no fim dos picos. Não medi se o `jsonfull` também tem picos de latência.
- **Recarga:** o Julio refaz as cidades depois do commit (`make elt/national-sources PORTAIS="..." FONTES="tce_estadual" FORCE=1`, banco local). Cada ano de cada cidade é substituído por inteiro; o raw antigo da paginação não sobra.

---

## Consultas (somente `SELECT`)

Cidades da rodada = portais sem portal municipal (`base_host` vazio em `analytics.dim_portais`).

### A. Última coleta por cidade e fonte

```sql
select distinct on (coleta.portal_slug, coleta.fonte)
  coleta.portal_slug,
  coleta.fonte,
  coleta.coletado_em,
  coleta.resultado,
  coleta.total_linhas,
  coleta.erro_codigo
from raw_coletas.registro_coletas as coleta
join analytics.dim_portais as portal
  on portal.portal_slug = coleta.portal_slug
where portal.base_host = ''
order by coleta.portal_slug, coleta.fonte, coleta.coletado_em desc;
```

### B. Volume do raw (linhas estimadas por tabela e por cidade nas tabelas grandes)

```sql
select schemaname, relname, n_live_tup as linhas_estimadas
from pg_stat_user_tables
where schemaname like 'raw%'
order by n_live_tup desc
limit 30;

select 'siconfi_msc_patrimonial' as tabela_raw, portal_slug, count(*) as linhas
from raw_siconfi.siconfi_msc_patrimonial
group by portal_slug
union all
select 'siconfi_rgf', portal_slug, count(*) from raw_siconfi.siconfi_rgf group by portal_slug
union all
select 'tcerj_contratos', portal_slug, count(*) from raw_tcerj.contratos group by portal_slug
union all
select 'farmacia_estoque', portal_slug, count(*) from raw_farmacia_sus.estoque_medicamentos group by portal_slug
order by tabela_raw, portal_slug;
```

### J. Linhas da CNES, produção e população por cidade

```sql
select 'leitos_competencia' as tabela_raw, portal_slug, count(*) as linhas
from raw_saude_rede.leitos_competencia
group by portal_slug
union all
select 'profissionais_competencia', portal_slug, count(*) from raw_saude_rede.profissionais_competencia group by portal_slug
union all
select 'populacao_residente', portal_slug, count(*) from raw_saude_rede.populacao_residente group by portal_slug
union all
select 'sia_competencia', portal_slug, count(*) from raw_saude_rede.sia_competencia group by portal_slug
union all
select 'sih_competencia', portal_slug, count(*) from raw_saude_rede.sih_competencia group by portal_slug
order by tabela_raw, portal_slug;
```

### C. Tempo por fonte (do log da rodada, não do banco)

```bash
jq -s 'map(select(.shared_run | not)) + (map(select(.shared_run)) | unique_by([.source, .started_at])) | group_by(.source) | map({source: .[0].source, execucoes: length, minimo: (map(.duration_seconds) | min), maximo: (map(.duration_seconds) | max), falhas: (map(select(.status == "failed")) | length)})' data/rodadas/fontes-nacionais.jsonl
```

A mediana sai da planilha (ou de `jq` com `sort`); o log tem um registro por tentativa, então uma cidade repetida conta duas vezes. Linhas com `shared_run: true` (CNES) repetem o tempo da execução da UF para cada cidade; a consulta as conta uma vez por execução.

### D. Periodicidade do RGF por cidade e ano

```sql
select
  portal_slug,
  ano,
  periodicidade,
  count(distinct periodo) as periodos,
  max(periodo) as ultimo_periodo,
  bool_or(anexo like '%02%') as tem_anexo_02
from raw_siconfi.siconfi_rgf
group by portal_slug, ano, periodicidade
order by portal_slug, ano, periodicidade;
```

Conferir no resultado o formato real da coluna `anexo` (o filtro `like '%02%'` assume que o código do anexo contém `02`).

### E. Contratos do TCE-RJ sem área, por cidade

Mesma regra de `fct_tcerj_licitacoes` (padrões do seed global; sem padrão = sem área).

```sql
with contratos as (
  select portal_slug, unidade_gestora
  from analytics.fct_tcerj_contratos
),
classificados as (
  select
    contrato.portal_slug,
    contrato.unidade_gestora,
    exists (
      select 1
      from analytics.seed_unidade_gestora_area as mapeamento
      where contrato.unidade_gestora like mapeamento.padrao_unidade_gestora
    ) as tem_area
  from contratos as contrato
)
select
  portal_slug,
  count(*) as contratos,
  count(*) filter (where tem_area) as com_area,
  count(*) filter (where not tem_area) as sem_area,
  round(100.0 * count(*) filter (where not tem_area) / nullif(count(*), 0), 1) as percentual_sem_area,
  round(100.0 * count(*) filter (where not tem_area) / nullif(count(*), 0), 1) > 30 as acima_do_corte
from classificados
group by portal_slug
order by percentual_sem_area desc nulls last;

-- Padrões frequentes de unidade gestora sem área, para avaliar um padrão genérico no seed global
select portal_slug, unidade_gestora, count(*) as contratos
from analytics.fct_tcerj_contratos as contrato
where not exists (
  select 1
  from analytics.seed_unidade_gestora_area as mapeamento
  where contrato.unidade_gestora like mapeamento.padrao_unidade_gestora
)
group by portal_slug, unidade_gestora
order by contratos desc
limit 50;
```

### F. Série de RCL por cidade e periodicidade, com os períodos marcados (dívida)

```sql
select
  portal_slug,
  periodicidade,
  ano,
  periodo,
  receita_corrente_liquida_ajustada,
  lag(receita_corrente_liquida_ajustada) over janela as rcl_periodo_anterior,
  lead(receita_corrente_liquida_ajustada) over janela as rcl_periodo_seguinte,
  motivo_dado_a_conferir,
  status_divida
from analytics.fct_divida_rgf_metricas
window janela as (partition by portal_slug, periodicidade order by ano, periodo)
order by portal_slug, periodicidade, ano, periodo;
```

### G. Mesma série no gasto com pessoal

```sql
select
  portal_slug,
  periodicidade,
  ano,
  periodo,
  receita_corrente_liquida_ajustada,
  lag(receita_corrente_liquida_ajustada) over janela as rcl_periodo_anterior,
  lead(receita_corrente_liquida_ajustada) over janela as rcl_periodo_seguinte,
  qualidade_dado
from analytics.fct_pessoal_rgf_metricas
window janela as (partition by portal_slug, periodicidade order by ano, periodo)
order by portal_slug, periodicidade, ano, periodo;
```

Só os marcados: acrescentar `where qualidade_dado = 'dado_a_conferir'` (em F, `where motivo_dado_a_conferir is not null`) numa subconsulta, para não perder os vizinhos de `lag` e `lead`.

### H. Suspeitos que a regra não marca (variação grande contra apenas um vizinho, ou série curta)

```sql
with serie as (
  select
    portal_slug,
    periodicidade,
    ano,
    periodo,
    receita_corrente_liquida_ajustada as rcl,
    lag(receita_corrente_liquida_ajustada) over janela as rcl_anterior,
    lead(receita_corrente_liquida_ajustada) over janela as rcl_seguinte,
    count(*) over (partition by portal_slug, periodicidade) as periodos_na_serie
  from analytics.fct_pessoal_rgf_metricas
  window janela as (partition by portal_slug, periodicidade order by ano, periodo)
)
select
  portal_slug,
  periodicidade,
  ano,
  periodo,
  rcl,
  rcl_anterior,
  rcl_seguinte,
  periodos_na_serie,
  round(100 * abs(rcl / nullif(rcl_anterior, 0) - 1), 1) as variacao_anterior_percentual,
  round(100 * abs(rcl / nullif(rcl_seguinte, 0) - 1), 1) as variacao_seguinte_percentual
from serie
where periodos_na_serie < 3
  or abs(rcl / nullif(rcl_anterior, 0) - 1) > 0.3
  or abs(rcl / nullif(rcl_seguinte, 0) - 1) > 0.3
order by portal_slug, periodicidade, ano, periodo;
```

O limiar `0.3` repete o valor do seed (`qualidade_dado.variacao_maxima_receita_vizinhos_percentual`) só para a leitura; o seed não é alterado.

### I. Carga órfã de `cod_ibge` (o mesmo que o teste dbt acusa)

```sql
with cargas as (
  select 'siconfi_msc_patrimonial' as tabela_raw, portal_slug, cod_ibge::text as cod_ibge, count(*) as total_linhas
  from raw_siconfi.siconfi_msc_patrimonial
  group by portal_slug, cod_ibge::text
  union all
  select 'siconfi_rgf', portal_slug, cod_ibge::text, count(*)
  from raw_siconfi.siconfi_rgf
  group by portal_slug, cod_ibge::text
)
select cargas.tabela_raw, cargas.portal_slug, cargas.cod_ibge, cargas.total_linhas
from cargas
left join analytics.seed_portais as portais
  on portais.portal_slug = cargas.portal_slug
  and portais.cod_ibge::text = cargas.cod_ibge
where portais.portal_slug is null;
```

### K. Divergência entre as duas vias do SIOPS em ano fechado

```sql
select
  portal_slug,
  ano,
  codigo_indicador,
  max(valor::numeric) filter (where via = 'tabnet') as tabnet,
  max(valor::numeric) filter (where via = 'consulta_ano') as consulta_ano,
  abs(max(valor::numeric) filter (where via = 'tabnet') - max(valor::numeric) filter (where via = 'consulta_ano')) as diferenca
from raw_siops.siops_indicadores
where codigo_indicador in ('2.1', '3.1', '3.2') and tipo_periodo = 'anual'
group by portal_slug, ano, codigo_indicador
having abs(coalesce(max(valor::numeric) filter (where via = 'tabnet'), 0) - coalesce(max(valor::numeric) filter (where via = 'consulta_ano'), 0)) > 0.01
order by portal_slug, ano, codigo_indicador;
```
