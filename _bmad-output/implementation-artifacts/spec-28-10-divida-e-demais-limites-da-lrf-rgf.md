---
title: 'Dívida e demais limites da LRF no Siconfi (RGF)'
type: 'feature'
created: '2026-11-22'
status: 'planning'
route: 'dispatch'
context:
  - '{project-root}/_bmad-output/planning-artifacts/epics.md'
  - '{project-root}/_bmad-output/implementation-artifacts/epic-28-context.md'
  - '{project-root}/_bmad-output/implementation-artifacts/spec-28-9-paginas-das-cidades-sem-provedor-municipal.md'
  - '{project-root}/DESIGN.md'
  - '{project-root}/EXPERIENCE.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** o RGF carregado traz só o Anexo 01 (`DespesaComPessoalTotal` e `ReceitaCorrenteLiquidaAjustada`). O cidadão não consegue saber se a Prefeitura deve mais do que a lei permite. A 28.9 mostra só o gasto com pessoal e a descrição da fonte `siconfi_rgf` diz "gasto com pessoal".

**Approach:** ampliar extrator e staging do RGF para os anexos de dívida, criar um mart de dívida por período, buscar os limites no seed de constantes fiscais (ou na própria resposta do Siconfi, ver OQ 3), e exibir na página de pessoal/LRF e no card da LRF da home com a régua do limite. Todo cálculo em `@transparencia/db`/dbt; a UI só renderiza.

## Boundaries & Constraints

**Always:** Regras 9, 10, 12, 19, 23 (sem literal de município, UF ou ano), 25, 27. Texto de tela passa por editor-cidadao; limite e vigência passam por jurista-fiscal; cálculo e leitura de contas passam por contador-publico. Todo `join` e `group by` com `portal_slug`. Dado derivado diz que é derivado.

**Never:** rodar extração, carga ou dbt fora do banco local (Regra 15; a rodada é do Julio); push; mostrar "dentro do limite" quando não há dado; mostrar dívida líquida negativa como se fosse "dívida pequena" sem explicar (OQ 5); hard-code de limite em TypeScript.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Cidade com RGF completo | Anexo 02 do período | dívida consolidada líquida, % da RCL ajustada e régua do limite | N/A |
| Dívida líquida negativa | `DividaConsolidadaLiquida` < 0 | "a Prefeitura tem mais dinheiro disponível do que dívidas" (ver OQ 5) | N/A |
| Cidade sem Anexo 02 no período | API devolve vazio | bloco de dívida some ou mostra "ainda não publicado"; nunca "dentro do limite" | pessoal continua aparecendo |
| Cidade no RGF Simplificado | só Anexo 06 | ver OQ 2 | N/A |
| Período anterior ao último | RGF de períodos antigos | acompanha o seletor de ano existente | N/A |

</frozen-after-approval>

## O que a fonte diz (conferido na API, 2026-11-22)

Consulta feita na API pública `.../siconfi/tt/rgf` (Executivo municipal, 3º quadrimestre de 2024, um município do RJ usado só como amostra; nada gravado). Resultado:

| `no_anexo` | Conteúdo observado |
|---|---|
| `RGF-Anexo 01` | Despesa com pessoal (já carregado). |
| `RGF-Anexo 02` | Dívida consolidada e dívida consolidada líquida. Contas: `DividaConsolidada`, `DividaContratual`, `DeducoesDaDividaConsolidada`, `DividaConsolidadaLiquida`, `RGF2ReceitaCorrenteLiquida`, `ReceitaCorrenteLiquidaAjustadaParaCalculoDosLimitesDeEndividamento`, `LimiteDefinidoPorResolucaoDoSenadoFederal`, `LimiteDeAlerta`, mais detalhes (parcelamentos, precatórios, passivo atuarial, disponibilidade de caixa bruta). Colunas: `SALDO DO EXERCÍCIO ANTERIOR`, `Até o 1º/2º/3º Quadrimestre`. |
| `RGF-Anexo 03` | Garantias e contragarantias. Naquela amostra só trouxe as linhas de RCL (sem garantias concedidas). Estrutura de contas com garantia **não observada**; precisa de ente que tenha garantia (OQ 4). |
| `RGF-Anexo 04` | Operações de crédito. Contas: `LimiteGeralDefinidoPorResolucaoDoSenadoFederalParaAsOperacoesDeCreditoInternasEExternas` (16% da RCL), `LimiteDeAlertaOperacoesCredito` (14,4%), limite de ARO (7%). Colunas diferentes do Anexo 01/02: `VALOR` e `% SOBRE A RCL AJUSTADA` (caixa alta). Faltou observar a conta do valor realizado (OQ 4). |
| `RGF-Anexo 05` | Disponibilidade de caixa e restos a pagar (não é limite; fora do escopo salvo decisão). |
| `RGF-Anexo 06` | Demonstrativo simplificado (inclui `DividaConsolidadaLiquidaDemonstrativoSimplificado` e os limites). Anexos 02 e 04 voltam vazios no tipo "RGF Simplificado". |

Observações que mudam o desenho:
- **O Siconfi entrega o limite junto com o valor** (`LimiteDefinidoPorResolucaoDoSenadoFederal`, `LimiteDeAlerta`): 392,5 mi / 327,1 mi de RCL no saldo anterior = 120%; 353,2 / 327,1 = 108%. O limite vigente do ente pode então vir da própria fonte, não só do seed (OQ 3).
- **Não há coluna de percentual no Anexo 02** (diferente do Anexo 01). O percentual da dívida sobre a RCL é calculado por nós (derivado, Regra 27).
- **Valores de RCL do Anexo 02 oscilam entre colunas** (1º quad. 505,7 mi; 2º 568,9 mi; 3º 192,8 mi na amostra). Não presumir que a coluna "Até o Nº Quadrimestre" é o saldo do período consultado; contador-publico confirma qual coluna vale (OQ 6).
- `DividaConsolidadaLiquida` veio **negativa** na amostra (caixa maior que a dívida).
- Nomes de coluna variam entre anexos e caixa (`Valor`, `VALOR`, `% sobre a RCL Ajustada`, `% SOBRE A RCL AJUSTADA`): o staging deve normalizar, não filtrar por literal exato.

## Code Map

- `elt/extract/siconfi_rgf.py`: `ANEXO_DESPESA_PESSOAL` fixo, chave `KEY_COLS` com `anexo`; `fetch_page` manda `no_anexo`. Precisa iterar sobre anexos.
- `elt/transform/models/staging/siconfi/stg_siconfi__rgf.sql`: filtra `RGF-Anexo 01` e duas contas. Novo staging ou ampliação (OQ 7).
- `elt/transform/models/marts/metrics/fct_pessoal_rgf_metricas.sql`: modelo de referência (join por `portal_slug` + `cod_ibge` com `dim_portais`).
- `elt/transform/seeds/seed_constantes_fiscais.csv`: já tem `lrf_limite_*_executivo` (54/51,3/48,6, LC 101 art. 20 III b, art. 22, art. 59 §1º II) e colunas `base_legal` e `url_base_legal`. Sem limite de dívida hoje.
- `elt/transform/seeds/seed_fontes_coleta.csv`: `siconfi_rgf` descrito como "o limite de gasto com pessoal da Lei de Responsabilidade Fiscal" (volta a citar a dívida).
- `packages/db/src/queries/pessoal-metrics.ts`: `getRgfPessoalPorAno` e `getLimitesLrfPessoalPorAno` (modelo para a query de dívida).
- Fixtures de teste do banco (`schema.sql.gz`, Regra 21) e `elt/tests/` precisam acompanhar o mart novo.

## Decisões do Julio (2026-11-22; Open Questions fechadas)

1. **Escopo:** só dívida consolidada líquida. Operações de crédito e garantias adiadas (risco aceito).
2. **RGF completo e Simplificado:** no simplificado, só a linha da dívida líquida e do limite (Anexo 06).
3. **Limite vem do seed** (`base_legal` e URL oficial), conferido contra o valor do Siconfi em teste dbt; divergência vira alerta de dados, não troca silenciosa.
4. **Anexos 03 e 04 adiados** (sem amostra completa).
5. **Dívida líquida negativa:** sem "x% do limite". Texto proposto: "A Prefeitura tinha mais dinheiro e valores a receber do que dívidas." (editor-cidadao ajusta; ver Pareceres).
6. **Percentual = dívida líquida ÷ limite em reais devolvido pelo Siconfi na mesma coluna do período**, não sobre a RCL (que oscila: na amostra o limite de 392,5 mi a 120% implica RCL de 327,1 mi, que não bate com nenhuma das três colunas). Percentual sobre a RCL só em "Ver detalhes" e só depois que o contador-publico confirmar.
7. **Mart separado `fct_divida_rgf_metricas`**, com periodicidade Q e S. Status em lowercase snake_case (Regra 10).
8. **Rodada para todos os tenants de `dim_portais`**, `dbt --select`, banco local, feita pelo Julio (Regra 15).
9. **Mesmo card da home, dois indicadores, sem veredito único.** Sally decide o layout (diretriz virá do orquestrador).
10. **"Como atualizamos"** só cita a dívida se o mart tiver linhas.

**Passo 0 da implementação:** estender o extrator ao Anexo 02 (e 06); rodada local nos 3 tenants (itaperuna-rj Q, porciuncula Q, natividade S) pelo Julio; só então o contador-publico confere a coluna e o mart.

## Decisões após a rodada local e a conferência do contador-publico (2026-11-22)

A rodada local (3 tenants, 2021-2026, anexos 02 e 06 em `raw_siconfi.siconfi_rgf`) foi conferida pelo contador-publico. Estas decisões **substituem a decisão 6** e corrigem a nota da fonte.

1. **Coluna por período:** vale a coluna do próprio período ("Até o Nº Quadrimestre" ou "Até o Nº Semestre", N = `periodo`). "SALDO DO EXERCÍCIO ANTERIOR" é o fechamento do exercício anterior e não entra no mart. Dívida consolidada líquida = `DividaConsolidada` − `DeducoesDaDividaConsolidada` confere em 45 de 45 períodos.
2. **O Anexo 02 traz o percentual oficial** (`PercentualDaDCLSobreARCL` = dívida líquida ÷ `ReceitaCorrenteLiquidaAjustadaParaCalculoDosLimitesDeEndividamento`). A nota "não há coluna de percentual no Anexo 02" da seção "O que a fonte diz" está errada.
3. **Muda a decisão 6:** o limite em reais do Siconfi é pouco confiável (2,4 vezes a RCL em um tenant em 2021; zero em outro em 2022; 1,196 e 1,211 vezes em outros). O "x% do limite" passa a ser calculado com o **limite do seed** (120% da RCL ajustada para endividamento): `limite em reais = RCL × 120%`, `percentual do limite = dívida líquida ÷ limite em reais`. Alerta: acima de 90% do limite (LRF art. 59 §1º III, comparador `>`). Estouro: dívida líquida estritamente maior que o limite (LRF art. 31, "ultrapassar"). O percentual oficial e o limite em reais do Siconfi **só conferem**; divergência vira `dado_a_conferir`, nunca troca silenciosa.
4. **Regra de sanidade (mart e query, parâmetros no seed `qualidade_dado`):** o período vira `dado_a_conferir` quando a RCL ajustada foge, além da variação máxima, dos **dois** períodos vizinhos da mesma série (por tenant e periodicidade; nas pontas vale o único vizinho), ou quando o limite do Siconfi destoa do limite legal sobre a mesma RCL (zero ou fora da tolerância). Nesse caso a tela mostra os valores oficiais, **sem barra e sem "acima do limite"**, com a nota de que o valor informado parece inconsistente. A variação máxima ficou em **30%**, não 40%: com 40% o período que fecha em 327,1 mi (entre 149,2 e 505,7 mi) não seria marcado e continuaria exibindo 70,18% de gasto com pessoal. Os 30% marcam exatamente os três períodos citados e nenhum outro nos 3 tenants (conferido na série real).
5. **Mesma regra no gasto com pessoal** (mart `fct_pessoal_rgf_metricas`, coluna `qualidade_dado`): o erro de RCL está na fonte do Anexo 01 também. O percentual segue oficial, mas sem veredito nem barra.
6. **Anexo 06 (simplificado):** `DividaConsolidadaLiquidaDemonstrativoSimplificado`, `LimiteDefinidoPorResolucaoDoSenadoFederalDividaConsolidadaDemonstrativoSimplificado` e `ReceitaCorrenteLiquidaAjustadaParaCalculoDosLimitesDeEndividamentoDemonstrativoSimplificado`, com colunas "Valor", "VALOR ATÉ O QUADRIMESTRE/SEMESTRE DE REFERÊNCIA" e "Valor Até o Quadrimestre/Semestre" normalizadas no staging. Os 3 tenants têm Anexo 02 e Anexo 06 em todos os períodos; o Anexo 02 vence e o 06 só preenche conta que faltar. Só dívida líquida e limite, sem composição.
7. **Texto da dívida líquida negativa:** vale a versão do editor-cidadao (parecer "a"), que corrige a frase proposta na decisão 5 (ver Pareceres).

## Pareceres atualizados (2026-11-22, depois da leitura da Res. SF 40/2001; apoio, não substitui advogado)

Fontes lidas: Res. SF 40/2001 (texto atualizado da Câmara, `https://www2.camara.leg.br/legin/fed/ressen/2001/resolucao-40-20-dezembro-2001-429320-normaatualizada-pl.html`) e LRF (`https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp101.htm`).

- **Limite:** 120% da RCL para dívida consolidada líquida de município, Res. SF 40/2001 art. 3º II. Vigência do seed: `ano_inicio` = **2016** (o limite de 120% vale ao final do 15º exercício contado de 2001; o estudo TD-34 do Senado diz "de 2016 em diante"). "15º exercício" é leitura do texto, apoiada no TD-34. Não usar 2000.
- **Definição de dívida consolidada líquida:** Res. SF 40/2001 art. 1º §1º V (dívida consolidada menos disponibilidades de caixa, aplicações financeiras e demais haveres financeiros). **Corrige o parecer anterior: o art. 29 V da LRF trata de refinanciamento da dívida mobiliária e não define a dívida líquida.** Não citar o art. 29 V como definição em spec, seed ou tela.
- **Restos a pagar processados:** o texto lido não os trata como dedução legal. A tela não afirma isso.
- **Alerta e estouro confirmados:** alerta acima de 90% (LRF art. 59 §1º III); estouro é "ultrapassar" ao final de cada quadrimestre (art. 31), logo `>`.
- **Link oficial da Res. 40** passa a poder aparecer na tela (regra web §20), junto do link da LRF.

## Plano de implementação (para depois das decisões)

1. Extrator: lista de anexos por demonstrativo, normalização de coluna, testes com respostas gravadas.
2. Staging e mart de dívida (join por `portal_slug` e `cod_ibge`), contratos `_*.yml` com testes de unicidade e not-null.
3. Seed de constantes: chaves de limite de dívida (e crédito/garantia, se a OQ 1 aprovar), `base_legal` e URL oficial, vigência.
4. `packages/db`: query tipada (`getRgfDividaPorAno`), valor derivado e status calculados na camada de dados.
5. UI: componentes existentes (barra do limite da 28.9, `CollapsibleSection`), textos pelo editor-cidadao, layout pela Sally.
6. Seed de fontes e CHANGELOG; `make test`, `make check`, `make test/ts`, `pnpm typecheck`.

## Checklist multi-tenant (Regra 23)

Se o portal for de outro estado e a série começar em 2017 ou terminar em 2027, o limite sai do seed por vigência (`ano_inicio`/`ano_fim`), a lista de períodos vem do mart e nenhum rótulo cita UF ou ano fixo. A amostra usada acima é um município do RJ só como verificação da fonte; nada dela entra no código.

## Pareceres

### jurista-fiscal (2026-11-22, apoio; não substitui advogado)

Fonte consultada ao vivo: texto da LC 101/2000 em `https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp101.htm` (com redação da LC 178/2021). Resolução do Senado 40/2001 localizada no Senado (`https://normas.leg.br/?urn=urn:lex:br:senado.federal:resolucao:2001-12-20;40`, código 562458, ementa: limites globais da dívida consolidada e mobiliária de Estados, DF e Municípios), mas **o texto dos artigos não pôde ser lido** (página renderizada por script; API de dados abertos devolve só metadados).

| Ponto | Resultado | Base legal e URL | Tipo |
|---|---|---|---|
| Limite de 120% da RCL para dívida consolidada líquida de município | **NÃO VERIFICADO no texto da norma** (art. 3º II da Res. 40 não lido). Corroboração indireta, não jurídica: o Siconfi devolve o limite em reais e ele equivale a 120% da RCL na amostra. | Res. SF 40/2001 (URL acima) | limite legal direto (a confirmar) |
| Limite de alerta | O alerta do Tribunal de Contas é **acima de 90% do limite** (art. 59 §1º III, "dívidas consolidada e mobiliária, operações de crédito e garantia"), ou seja, 108% da RCL se o limite for 120%, o que bate com o `LimiteDeAlerta` do Siconfi. O seed de pessoal cita o inciso II (pessoal); a dívida usa o **inciso III**. | LC 101/2000 art. 59 §1º III (Planalto) | alerta de fiscalização do Tribunal de Contas, não infração |
| Comparador | LRF art. 31: "se a dívida consolidada ultrapassar o respectivo limite ao final de um quadrimestre" → acima do limite = estritamente maior (`>`). Art. 59 §1º III: "acima de 90%" → `>` para o alerta. | art. 31 caput; art. 59 §1º III | direto |
| Recondução e efeitos de passar do limite | Reconduzir em três quadrimestres (25% no primeiro); enquanto durar, vedada operação de crédito (art. 31 §1º). Texto cidadão pode citar, sem acusar. | art. 31 e §1º | direto |
| Limite menor por lei local | Estado ou município pode fixar limite inferior (art. 60). Por isso o seed é só o piso nacional e a conferência com o valor do Siconfi (decisão 3) é pertinente: divergência pode ser lei local, não erro. | art. 60 | direto |
| RGF Simplificado e semestre | Município com **menos de 50 mil habitantes** pode optar por divulgar o RGF **semestralmente** e aplicar o art. 22 ao final do semestre (art. 63 I e II b). A divulgação sai até 30 dias após o semestre (art. 63 §1º). Passando o limite de pessoal ou de dívida, volta aos prazos dos demais (art. 63 §2º). O **modelo "Simplificado" (Anexo 06) em si** não consta do texto lido: vem do manual da STN. | art. 63 (Planalto); manual do RGF: NÃO VERIFICADO | direto (semestre); metodológico (modelo) |
| Prazo do relatório | até 30 dias após o período (art. 55 §2º); o art. 55 §1º I b exige comparar dívida consolidada com o limite. | art. 55 | direto |
| Percentual como "dívida líquida ÷ limite em reais" | Não é a regra da norma: a LRF e a Resolução medem a dívida sobre a **RCL** (limite = % da RCL). Dividir pelo limite em reais é **parâmetro metodológico do portal** e dá o mesmo resultado se o limite for exatamente 120% da mesma RCL; o texto deve dizer "do limite" e não "da RCL". Percentual sobre a RCL, que é o da lei, fica em "Ver detalhes" após o contador-publico. | LC 101/2000 art. 2º IV (RCL); Res. 40: NÃO VERIFICADO | metodológico |

**Risco:** baixo se o texto disser "limite fixado pelo Senado para municípios" sem artigo até a Res. 40 ser lida; médio se publicar "120%" fixo no seed sem URL do texto da resolução.
**Vigência do seed (SUPERADO pelos Pareceres atualizados: `ano_inicio` = 2016):** `ano_inicio` = 2002 só depois de confirmar a data de produção de efeitos da Res. 40 (publicada 21/12/2001 e alterada depois, inclusive em 2002 e 2003 segundo o cadastro do Senado): NÃO VERIFICADO. Não usar 2000 (LRF) como início do limite de dívida.
**Pendências NÃO VERIFICADAS:** (1) art. 3º II da Res. 40 e redação vigente; (2) definição de dívida consolidada líquida (a Res. 40 não tinha sido lida; ver Pareceres atualizados abaixo, que corrigem a citação do art. 29 V da LRF); (3) manual da STN para RGF Simplificado/Anexo 06; (4) se o município do tenant semestral (Natividade) está abaixo de 50 mil habitantes (dado do IBGE, não consultado); (5) lei local com limite inferior (art. 60).

### editor-cidadao (2026-11-22)

Termos novos para o glossário (`docs/glossario-cidadao.md`): **Dívida consolidada líquida** ("o que a Prefeitura deve a prazo longo, já descontado o dinheiro em caixa e o que tem a receber") e **Limite de endividamento** ("teto fixado pelo Senado para a dívida dos municípios"). Não confundir com **Dívida ativa** (o que os outros devem ao município) nem com **Restos a pagar**: o texto da tela precisa dizer "a Prefeitura deve", nunca só "dívida".

| # | Original | Problema | Versão final |
|---|---|---|---|
| a | "A Prefeitura tinha mais dinheiro e valores a receber do que dívidas." | "Valores a receber" é vago e pode ser lido como dívida ativa; faltam o período e a leitura da régua. | "No fim do período, a Prefeitura tinha em caixa e a receber mais do que devia. Por isso a dívida líquida ficou abaixo de zero e não há percentual do limite." (sem "x% do limite"; nunca "Prefeitura sem dívidas", pois a dívida bruta continua existindo) |
| b | "A Prefeitura deve mais do que a lei permite?" | Boa pergunta; "lei permite" é ambíguo se o limite for do Senado. | "A dívida da Prefeitura passou do limite?" como título; subtítulo: "O Senado fixa um teto para o que os municípios podem dever a prazo longo." (link oficial para a Resolução, só depois de lida; ver jurista-fiscal) |
| c | Alerta (>90% do limite) e acima do limite | Risco de tom acusatório; "alerta" é do Tribunal de Contas, não do portal. | Ao passar de 90%: "A dívida está perto do limite (mais de 90%). Nesse nível o Tribunal de Contas costuma avisar a Prefeitura." Acima do limite: "A dívida passou do limite no fim deste período. A lei dá três quadrimestres para voltar ao limite." (ambos com link para a LRF art. 59 §1º III e art. 31; sem "irregular" ou "descumpriu") |
| d | Percentual = dívida líquida ÷ limite em reais do Siconfi | Dado derivado precisa dizer que é derivado (Regra 27) e a lei mede sobre a receita, não sobre o limite. | Nota: "Cálculo do portal: dívida líquida dividida pelo limite em reais que a própria Prefeitura informou ao Tesouro. Não é o percentual da receita que aparece no relatório." Evitar "pontos percentuais". |
| e | "Como atualizamos": gasto com pessoal e dívida | Só vale se o mart tiver linhas (decisão 10). | "Limites da Lei de Responsabilidade Fiscal: gasto com pessoal e dívida, a partir dos relatórios que a Prefeitura envia ao Tesouro." Sem dívida carregada: manter só "gasto com pessoal". |
| f | Ausência de dado; RGF semestral/simplificado | "Ainda não publicado" pode soar a omissão da Prefeitura; semestral confunde com atraso. | Sem dado: "Ainda não temos a dívida deste período no Tesouro. Isso não quer dizer que esteja dentro do limite." Semestral: "Esta Prefeitura publica o relatório a cada seis meses." Simplificado: "Relatório simplificado: só mostra a dívida líquida e o limite, sem o detalhe." (sem citar "Anexo 06" nem "RGF" na tela principal; sigla só em "Ver detalhes", explicada) |

Observações: todo artigo citado na tela precisa de link oficial (`web.md` §20); sem município, UF ou ano fixos nos textos (ano e período vêm do dado). A Sally decide o layout; estes são só os textos.

## Limitações aceitas da regra de sanidade da receita (revisão da 28.10, 2026-11-22)

A macro `receita_destoa_dos_vizinhos` compara a receita corrente líquida de cada período com a dos vizinhos da mesma série (por `portal_slug` e periodicidade) e marca `dado_a_conferir` só quando ela foge além do limite do seed (`qualidade_dado.variacao_maxima_receita_vizinhos_percentual`, hoje 30%) **dos dois** vizinhos. Limitações conhecidas e aceitas:
- Dois períodos consecutivos com o mesmo erro de lançamento não são marcados (cada um tem um vizinho igualmente errado).
- Série de um único período nunca é marcada (não há vizinho para comparar).
- Na ponta da série vale só um vizinho, então um período bom ao lado de um erro pode ser marcado.
- O 30% foi calibrado na série real dos três tenants atuais (marca os três períodos errados de itaperuna-rj e nenhum outro); outro valor é uma linha do seed.
Os parâmetros do seed (limite, alerta, variação máxima e tolerância) têm teste dbt (`assert_parametros_da_divida_e_qualidade_do_dado_no_seed`): sem eles a dívida ficaria sem limite ou toda receita viraria dado a conferir. Sem o alerta cadastrado, o status é `sem_limite_cadastrado`, nunca `abaixo_do_alerta`.

## Revisão de textos (editor-cidadao + jurista-fiscal, 2026-11-22)

Os textos finais da dívida vivem em `apps/web/lib/divida-lrf.ts` (`TEXTOS_DIVIDA`). Decisões: sem seção "ausente" (sem RGF no ano a seção não existe); dado a conferir nunca mostra sinal de menos (valor negativo usa a frase do credor); a régua diz "Limite: dívida de até X% da receita" com X vindo do seed; os links da lei levam o prefixo "O que a lei diz:"; sem nota sobre recursos vinculados.

## Dívida líquida negativa e vetos do status (parecer do contador-publico no banco local, 2026-11-22)

Cálculos conferidos nos dados reais: dívida líquida = dívida − deduções; limite = receita × 120%; percentual = dívida líquida ÷ limite; sem chaves repetidas; o gasto com pessoal marca exatamente os 3 períodos de Itaperuna.

**Ajuste (decisão do Julio):** em `fct_divida_rgf_metricas`, com dívida líquida negativa a tela não mostra percentual nem barra, então receita ausente e limite do Siconfi fora da tolerância não entram no que aparece e **não** vetam mais: o status é `divida_liquida_negativa` e `motivo_dado_a_conferir` fica nulo. Dívida positiva com limite do Siconfi zero segue `dado_a_conferir`. **`receita_destoa_dos_vizinhos` continua vetando mesmo com dívida negativa**: a receita errada mina o dado inteiro e a afirmação de "credor líquido" não deve ficar em cima dela. Código mais simples escolhido: o `case` do motivo avalia primeiro `receita_destoa_dos_vizinhos`, depois zera o motivo quando a dívida é negativa, e só então olha receita ausente e limite do Siconfi; o `case` do status segue a ordem de sempre (sem limite cadastrado, motivo, dívida negativa, comparadores). Efeito esperado nos dados locais: deixam de ficar a conferir itaperuna-rj 2021 p1/p2, porciuncula_prefeitura 2022 p2/p3 e 2021 p1/p2 (todos com dívida negativa); itaperuna 2023 p2/p3 e 2024 p3 continuam a conferir.

**Riscos aceitos (NÃO VERIFICÁVEL):**
- Salto da dívida consolidada de Itaperuna em 2026 p2 (24,5 mi para 128,7 mi): a regra de sanidade só olha a receita, então um salto de dívida não é sinalizado; sem fonte para dizer se é real.
- Deduções negativas em Natividade 2025 p1/p2 e Porciúncula 2025 p1-p3 (dívida líquida maior que a bruta): a conta confere com o relatório oficial, mas o significado contábil não foi verificado.
