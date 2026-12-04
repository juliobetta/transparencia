# Qualidade da onda baixadas

Gerado em 2026-11-30 a partir do banco local. Data de referência do prazo das fontes: 2026-11-30 (`periodo_no_prazo` é calculado quando o dbt constrói `fct_coletas_por_fonte`; reconstrua o mart no mesmo dia). Régua de publicação do portal, não certificação contábil: RGF e SIOPS presentes (série esperada para a periodicidade e período mais recente dentro do prazo) e nenhum período recente `dado_a_conferir` sem classificação. Só o ano recente (o último com RGF da cidade e os anteriores até o parâmetro `anos_recentes_que_bloqueiam`) bloqueia; período de ano anterior não bloqueia e fica oculto na tela com o motivo. `indeterminado` recente não passa; `erro_da_fonte` e `variacao_real` passam, então aprovar as classificações é decidir o que vai ao ar.

## Cidades

| cidade | RGF | SIOPS | SIOPE (desejável) | períodos a conferir | séries curtas | fontes ausentes | veredito |
|---|---|---|---|---|---|---|---|
| araruama-rj | sim | sim | sim | 0 | 0 | - | publica_por_excecao |
| armacao-dos-buzios-rj | não | sim | sim | 0 | 0 | - | publica_por_lacuna_de_fonte |
| arraial-do-cabo-rj | sim | sim | sim | 1 | 0 | - | publica |
| casimiro-de-abreu-rj | sim | sim | sim | 0 | 0 | - | publica |
| iguaba-grande-rj | sim | sim | sim | 1 | 0 | - | publica |
| rio-das-ostras-rj | sim | sim | sim | 0 | 0 | - | publica |
| sao-pedro-da-aldeia-rj | sim | sim | sim | 1 | 0 | - | publica |
| saquarema-rj | sim | sim | sim | 0 | 0 | - | publica |
| silva-jardim-rj | sim | sim | sim | 4 | 0 | - | publica_por_excecao |

## Veredito e motivos

- **araruama-rj**: publica_por_excecao (vias do SIOPS divergem em 1 ano(s) recente(s): só passa com a nota de divergência exibida (exceção registrada)). Exceção registrada: SIOPS 3.1 de 2025 diverge entre as vias (consulta por ano 21,14% e TABNET 72,16%, 51,02 pp, limiar de 10 pp); mínimo de 15% em saúde cumprido (23,67% em 2025) e nota de divergência exibida na tela; 2024 fica oculto pela régua por ano recente; o TABNET de 2024 (211,27%) é implausível e sugere erro da fonte. Aprovada pelo Julio
- **armacao-dos-buzios-rj**: publica_por_lacuna_de_fonte (RGF fora do prazo na fonte: a tela explica o motivo e a cidade segue com as outras fontes fiscais no prazo)
- **arraial-do-cabo-rj**: publica
- **casimiro-de-abreu-rj**: publica
- **iguaba-grande-rj**: publica
- **rio-das-ostras-rj**: publica
- **sao-pedro-da-aldeia-rj**: publica
- **saquarema-rj**: publica
- **silva-jardim-rj**: publica_por_excecao (vias do SIOPS divergem em 1 ano(s) recente(s): só passa com a nota de divergência exibida (exceção registrada)). Exceção registrada: SIOPS 3.1 de 2025 diverge entre as vias (consulta por ano 34,99% e TABNET 52,62%, 17,63 pp, limiar de 10 pp); evidência fraca: a mesma diferença de 17,63 pp aparece em 2024, as duas vias sobem exatamente 2,00 pp e o percentual aplicado se repete (30,16%), indício de lançamento repetido; o bimestral de 2026 traz 7.673,15% de transferências (valor atípico, a conferir); mínimo de 15% em saúde cumprido (30,16% em 2025) e nota de divergência exibida na tela. Aprovada pelo Julio

## Períodos marcados dado_a_conferir

| cidade | domínio | ano | período | classificação | motivo | nota da classificação |
|---|---|---|---|---|---|---|
| arraial-do-cabo-rj | divida | 2023 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| iguaba-grande-rj | divida | 2023 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| sao-pedro-da-aldeia-rj | divida | 2021 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| silva-jardim-rj | divida | 2023 | quadrimestral 1 | indeterminado | receita_destoa_dos_vizinhos | série de referência insuficiente ou instável (8 períodos não marcados na janela) |
| silva-jardim-rj | divida | 2025 | quadrimestral 2 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 12 meses a 68% da mediana (225,1 mi contra 333,5 mi), recuperada no período seguinte (342,0 mi), com gasto estável; receita lançada parcial |
| silva-jardim-rj | pessoal | 2023 | quadrimestral 1 | indeterminado | receita_destoa_dos_vizinhos | série de referência insuficiente ou instável (8 períodos não marcados na janela) |
| silva-jardim-rj | pessoal | 2025 | quadrimestral 2 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 12 meses a 68% da mediana (225,1 mi contra 333,5 mi), recuperada no período seguinte (342,0 mi), com gasto estável; receita lançada parcial |

## Períodos ocultos por ano anterior

Não bloqueiam a cidade. A tela não mostra o número destes períodos, qualquer que seja a classificação, e explica o motivo. Ordem: sem classificação ou `indeterminado`, `erro_da_fonte`, `variacao_real`.

| cidade | fonte | ano | período | classificação | motivo |
|---|---|---|---|---|---|
| silva-jardim-rj | RGF divida | 2023 | quadrimestral 1 | indeterminado | receita_destoa_dos_vizinhos |
| silva-jardim-rj | RGF pessoal | 2023 | quadrimestral 1 | indeterminado | receita_destoa_dos_vizinhos |
| arraial-do-cabo-rj | RGF divida | 2023 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa |
| iguaba-grande-rj | RGF divida | 2023 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa |
| sao-pedro-da-aldeia-rj | RGF divida | 2021 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa |
| araruama-rj | SIOPS 3.1 | 2024 | anual | - | vias divergem em 192.83 pontos percentuais |
| silva-jardim-rj | SIOPS 3.1 | 2024 | anual | - | vias divergem em 17.63 pontos percentuais |

## Rodada por cidade e fonte

| cidade | emendas_federais | farmacia_sus | obrasgov | pncp | saude_datasus | siconfi_msc | siconfi_rgf | siope | siops | tce_estadual |
|---|---|---|---|---|---|---|---|---|---|---|
| araruama-rj | ok (125 linhas, 3 s) | no_data (0 linhas, 14 s) | ok (218 linhas, 40 s) | ok (130 linhas, 61 s) | ok (- linhas, 1151 s) | ok (41030 linhas, 115 s) | ok (4149 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 92 s) | ok (5280 linhas, 8 s) |
| armacao-dos-buzios-rj | ok (124 linhas, 3 s) | ok (235 linhas, 5 s) | ok (93 linhas, 97 s) | ok (120 linhas, 60 s) | ok (- linhas, 1151 s) | ok (7551 linhas, 86 s) | ok (3712 linhas, 23 s) | ok (36 linhas, 6 s) | ok (48 linhas, 92 s) | ok (4130 linhas, 8 s) |
| arraial-do-cabo-rj | ok (29 linhas, 3 s) | no_data (0 linhas, 12 s) | ok (37 linhas, 25 s) | ok (326 linhas, 94 s) | ok (- linhas, 1151 s) | ok (191875 linhas, 201 s) | ok (4236 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 92 s) | ok (4825 linhas, 8 s) |
| casimiro-de-abreu-rj | ok (127 linhas, 3 s) | no_data (0 linhas, 36 s) | ok (214 linhas, 79 s) | ok (183 linhas, 77 s) | ok (- linhas, 1151 s) | ok (17887 linhas, 107 s) | ok (4367 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 92 s) | ok (3682 linhas, 8 s) |
| iguaba-grande-rj | ok (106 linhas, 3 s) | ok (2125 linhas, 7 s) | ok (166 linhas, 52 s) | ok (96 linhas, 39 s) | ok (- linhas, 1151 s) | ok (171634 linhas, 153 s) | ok (4529 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 92 s) | ok (683 linhas, 7 s) |
| rio-das-ostras-rj | ok (256 linhas, 3 s) | no_data (0 linhas, 15 s) | ok (226 linhas, 65 s) | ok (146 linhas, 47 s) | ok (- linhas, 1151 s) | ok (19033 linhas, 108 s) | ok (4179 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 92 s) | ok (5868 linhas, 9 s) |
| sao-pedro-da-aldeia-rj | ok (168 linhas, 3 s) | ok (675 linhas, 16 s) | ok (308 linhas, 1516 s) | ok (152 linhas, 134 s) | ok (- linhas, 1151 s) | ok (15927 linhas, 104 s) | ok (4359 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 92 s) | ok (6990 linhas, 103 s) |
| saquarema-rj | ok (68 linhas, 3 s) | no_data (0 linhas, 15 s) | ok (219 linhas, 28 s) | ok (220 linhas, 75 s) | ok (- linhas, 1151 s) | ok (21671 linhas, 109 s) | ok (3904 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 92 s) | ok (7999 linhas, 10 s) |
| silva-jardim-rj | ok (67 linhas, 3 s) | ok (8 linhas, 6 s) | ok (288 linhas, 81 s) | ok (139 linhas, 88 s) | ok (- linhas, 1151 s) | ok (12928 linhas, 95 s) | ok (3974 linhas, 25 s) | ok (36 linhas, 6 s) | ok (48 linhas, 92 s) | ok (3239 linhas, 9 s) |

## Reconferência da RCL

A preencher com o contador-publico: falso positivo da regra de sanidade vira achado; o corte de 30% só reabre pela regra definida na rodada anterior.

## Limitações aceitas

- A régua pode ter falso negativo (ex.: pessoal a 88,5% em um período que a regra de vizinhos não marca).
- Quando as duas vias do SIOPS divergem acima do limiar em ano recente, a cidade só passa com a nota de divergência já exibida na tela; em ano anterior, a tela oculta o indicador do ano e a cidade não é bloqueada.
- O SIOPE entra como indicador desejável, não como piso.
- O corte de população é parâmetro de volume do portal, sem base legal; a população do Censo não é a do art. 63 da LRF.
