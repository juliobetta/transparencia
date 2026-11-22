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
**Vigência do seed:** `ano_inicio` = 2002 só depois de confirmar a data de produção de efeitos da Res. 40 (publicada 21/12/2001 e alterada depois, inclusive em 2002 e 2003 segundo o cadastro do Senado): NÃO VERIFICADO. Não usar 2000 (LRF) como início do limite de dívida.
**Pendências NÃO VERIFICADAS:** (1) art. 3º II da Res. 40 e redação vigente; (2) definição de dívida consolidada líquida (LRF art. 29 V e Res. 40 art. 2º, não lidos); (3) manual da STN para RGF Simplificado/Anexo 06; (4) se o município do tenant semestral (Natividade) está abaixo de 50 mil habitantes (dado do IBGE, não consultado); (5) lei local com limite inferior (art. 60).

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
