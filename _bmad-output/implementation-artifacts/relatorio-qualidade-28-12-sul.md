# Qualidade da onda sul

Gerado em 2026-11-30 a partir do banco local. Data de referência do prazo das fontes: 2026-11-30 (`periodo_no_prazo` é calculado quando o dbt constrói `fct_coletas_por_fonte`; reconstrua o mart no mesmo dia). Régua de publicação do portal, não certificação contábil: RGF e SIOPS presentes (série esperada para a periodicidade e período mais recente dentro do prazo) e nenhum período recente `dado_a_conferir` sem classificação. Só o ano recente (o último com RGF da cidade e os anteriores até o parâmetro `anos_recentes_que_bloqueiam`) bloqueia; período de ano anterior não bloqueia e fica oculto na tela com o motivo. `indeterminado` recente não passa; `erro_da_fonte` e `variacao_real` passam, então aprovar as classificações é decidir o que vai ao ar.

## Cidades

| cidade | RGF | SIOPS | SIOPE (desejável) | períodos a conferir | séries curtas | fontes ausentes | veredito |
|---|---|---|---|---|---|---|---|
| angra-dos-reis-rj | sim | sim | sim | 1 | 0 | - | publica |
| barra-do-pirai-rj | sim | sim | sim | 1 | 0 | - | publica |
| barra-mansa-rj | sim | sim | sim | 11 | 0 | - | publica |
| itatiaia-rj | sim | sim | sim | 0 | 0 | - | publica |
| paraty-rj | sim | sim | sim | 0 | 0 | - | publica |
| pinheiral-rj | sim | sim | sim | 0 | 0 | - | publica |
| pirai-rj | sim | sim | sim | 0 | 0 | - | publica |
| porto-real-rj | sim | sim | sim | 5 | 0 | - | publica |
| quatis-rj | sim | não | sim | 0 | 0 | - | carregada_nao_publicada |
| resende-rj | sim | sim | sim | 0 | 0 | - | publica |
| rio-claro-rj | sim | sim | sim | 5 | 0 | - | publica |
| rio-das-flores-rj | sim | sim | sim | 0 | 0 | - | publica |
| valenca-rj | sim | sim | sim | 4 | 0 | - | publica |

## Veredito e motivos

- **angra-dos-reis-rj**: publica
- **barra-do-pirai-rj**: publica
- **barra-mansa-rj**: publica
- **itatiaia-rj**: publica
- **paraty-rj**: publica
- **pinheiral-rj**: publica
- **pirai-rj**: publica
- **porto-real-rj**: publica
- **quatis-rj**: carregada_nao_publicada (SIOPS ausente, vazio ou fora do prazo)
- **resende-rj**: publica
- **rio-claro-rj**: publica
- **rio-das-flores-rj**: publica
- **valenca-rj**: publica

## Períodos marcados dado_a_conferir

| cidade | domínio | ano | período | classificação | motivo | nota da classificação |
|---|---|---|---|---|---|---|
| angra-dos-reis-rj | divida | 2021 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| barra-do-pirai-rj | divida | 2023 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| barra-mansa-rj | divida | 2021 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| barra-mansa-rj | divida | 2021 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| barra-mansa-rj | divida | 2022 | quadrimestral 2 | indeterminado | receita_destoa_dos_vizinhos | receita 383,1 mi vs mediana 682,0 mi da série não marcada (56%): a evidência não decide |
| barra-mansa-rj | divida | 2022 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| barra-mansa-rj | divida | 2023 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| barra-mansa-rj | divida | 2023 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| barra-mansa-rj | divida | 2024 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 133,6 mi vs mediana 864,2 mi da série não marcada (15%): receita lançada parcial; percentual distorcido pelo denominador |
| barra-mansa-rj | divida | 2024 | quadrimestral 2 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 409,5 mi vs mediana 882,5 mi da série não marcada (46%): receita lançada parcial; percentual distorcido pelo denominador |
| barra-mansa-rj | pessoal | 2022 | quadrimestral 2 | indeterminado | receita_destoa_dos_vizinhos | receita 383,1 mi vs mediana 715,4 mi da série não marcada (54%); gasto 304,8 mi (106% da mediana): a evidência não decide |
| barra-mansa-rj | pessoal | 2024 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 133,6 mi vs mediana 794,0 mi da série não marcada (17%); gasto 292,4 mi (81% da mediana): receita lançada parcial; gasto estável |
| barra-mansa-rj | pessoal | 2024 | quadrimestral 2 | indeterminado | receita_destoa_dos_vizinhos | receita 409,5 mi vs mediana 845,8 mi da série não marcada (48%); gasto 299,5 mi (73% da mediana): a evidência não decide |
| porto-real-rj | divida | 2021 | semestral 1 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| porto-real-rj | divida | 2021 | semestral 2 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| porto-real-rj | divida | 2022 | semestral 2 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| porto-real-rj | divida | 2023 | semestral 1 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| porto-real-rj | divida | 2023 | semestral 2 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| rio-claro-rj | divida | 2021 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| rio-claro-rj | divida | 2026 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 35,6 mi vs mediana 196,3 mi da série não marcada (18%): receita lançada parcial; percentual distorcido pelo denominador |
| rio-claro-rj | divida | 2026 | quadrimestral 2 | erro_da_fonte | receita_destoa_dos_vizinhos | RCL de 12 meses soma só 6 meses informados no RREO Anexo 03 (123,80 mi); média mensal 20,6 mi; previsão 2026 246,3 mi |
| rio-claro-rj | pessoal | 2026 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 35,3 mi vs mediana 195,7 mi da série não marcada (18%); gasto 101,9 mi (107% da mediana): receita lançada parcial; gasto estável |
| rio-claro-rj | pessoal | 2026 | quadrimestral 2 | erro_da_fonte | receita_destoa_dos_vizinhos | RCL de 12 meses soma só 6 meses informados no RREO Anexo 03 (123,80 mi); média mensal 20,6 mi; previsão 2026 246,3 mi |
| valenca-rj | divida | 2021 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| valenca-rj | divida | 2021 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| valenca-rj | divida | 2024 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 58,1 mi vs mediana 348,1 mi da série não marcada (17%): receita lançada parcial; percentual distorcido pelo denominador |
| valenca-rj | pessoal | 2024 | quadrimestral 1 | indeterminado | receita_destoa_dos_vizinhos | receita 57,0 mi vs mediana 344,3 mi da série não marcada (17%); gasto 114,0 mi (78% da mediana): a evidência não decide |

## Períodos ocultos por ano anterior

Não bloqueiam a cidade. A tela não mostra o número destes períodos, qualquer que seja a classificação, e explica o motivo. Ordem: sem classificação ou `indeterminado`, `erro_da_fonte`, `variacao_real`.

| cidade | fonte | ano | período | classificação | motivo |
|---|---|---|---|---|---|
| barra-mansa-rj | RGF divida | 2022 | quadrimestral 2 | indeterminado | receita_destoa_dos_vizinhos |
| barra-mansa-rj | RGF pessoal | 2022 | quadrimestral 2 | indeterminado | receita_destoa_dos_vizinhos |
| barra-mansa-rj | RGF pessoal | 2024 | quadrimestral 2 | indeterminado | receita_destoa_dos_vizinhos |
| valenca-rj | RGF pessoal | 2024 | quadrimestral 1 | indeterminado | receita_destoa_dos_vizinhos |
| angra-dos-reis-rj | RGF divida | 2021 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa |
| barra-do-pirai-rj | RGF divida | 2023 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa |
| barra-mansa-rj | RGF divida | 2021 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa |
| barra-mansa-rj | RGF divida | 2021 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa |
| barra-mansa-rj | RGF divida | 2022 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa |
| barra-mansa-rj | RGF divida | 2023 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa |
| barra-mansa-rj | RGF divida | 2023 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa |
| barra-mansa-rj | RGF divida | 2024 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos |
| barra-mansa-rj | RGF divida | 2024 | quadrimestral 2 | erro_da_fonte | receita_destoa_dos_vizinhos |
| barra-mansa-rj | RGF pessoal | 2024 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos |
| porto-real-rj | RGF divida | 2021 | semestral 1 | erro_da_fonte | limite_siconfi_destoa |
| porto-real-rj | RGF divida | 2021 | semestral 2 | erro_da_fonte | limite_siconfi_destoa |
| porto-real-rj | RGF divida | 2022 | semestral 2 | erro_da_fonte | limite_siconfi_destoa |
| porto-real-rj | RGF divida | 2023 | semestral 1 | erro_da_fonte | limite_siconfi_destoa |
| porto-real-rj | RGF divida | 2023 | semestral 2 | erro_da_fonte | limite_siconfi_destoa |
| rio-claro-rj | RGF divida | 2021 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa |
| valenca-rj | RGF divida | 2021 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa |
| valenca-rj | RGF divida | 2021 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa |
| valenca-rj | RGF divida | 2024 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos |

## Rodada por cidade e fonte

| cidade | emendas_federais | farmacia_sus | obrasgov | pncp | saude_datasus | siconfi_msc | siconfi_rgf | siope | siops | tce_estadual |
|---|---|---|---|---|---|---|---|---|---|---|
| angra-dos-reis-rj | ok (152 linhas, 4 s) | ok (80 linhas, 22 s) | ok (408 linhas, 161 s) | ok (858 linhas, 182 s) | ok (- linhas, 2203 s) | ok (13715 linhas, 102 s) | ok (4380 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 947 s) | ok (6770 linhas, 9 s) |
| barra-do-pirai-rj | ok (143 linhas, 3 s) | ok (37 linhas, 9 s) | ok (340 linhas, 113 s) | ok (241 linhas, 86 s) | ok (- linhas, 2203 s) | ok (14127 linhas, 103 s) | ok (4184 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 947 s) | ok (1012 linhas, 7 s) |
| barra-mansa-rj | ok (353 linhas, 3 s) | ok (6627 linhas, 21 s) | ok (332 linhas, 123 s) | ok (176 linhas, 103 s) | ok (- linhas, 2203 s) | ok (19092 linhas, 120 s) | ok (4459 linhas, 25 s) | ok (36 linhas, 6 s) | ok (48 linhas, 947 s) | ok (9247 linhas, 10 s) |
| itatiaia-rj | ok (51 linhas, 3 s) | ok (3256 linhas, 6 s) | ok (196 linhas, 69 s) | ok (109 linhas, 86 s) | ok (- linhas, 2203 s) | ok (22078 linhas, 104 s) | ok (4171 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 947 s) | ok (3828 linhas, 9 s) |
| paraty-rj | ok (98 linhas, 3 s) | no_data (0 linhas, 4 s) | ok (317 linhas, 120 s) | ok (373 linhas, 85 s) | ok (- linhas, 2203 s) | ok (12441 linhas, 104 s) | ok (2906 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 947 s) | ok (4304 linhas, 8 s) |
| pinheiral-rj | ok (126 linhas, 3 s) | ok (85 linhas, 8 s) | ok (215 linhas, 69 s) | ok (131 linhas, 126 s) | ok (- linhas, 2203 s) | ok (25289 linhas, 115 s) | ok (2602 linhas, 22 s) | ok (36 linhas, 6 s) | ok (48 linhas, 947 s) | ok (5630 linhas, 9 s) |
| pirai-rj | ok (146 linhas, 3 s) | ok (1199 linhas, 5 s) | ok (308 linhas, 125 s) | ok (312 linhas, 123 s) | ok (- linhas, 2203 s) | ok (54033 linhas, 146 s) | ok (2594 linhas, 18 s) | ok (36 linhas, 6 s) | ok (48 linhas, 947 s) | ok (2449 linhas, 8 s) |
| porto-real-rj | ok (107 linhas, 3 s) | ok (1111 linhas, 5 s) | ok (177 linhas, 49 s) | ok (72 linhas, 109 s) | ok (- linhas, 2203 s) | ok (13929 linhas, 123 s) | ok (1970 linhas, 21 s) | ok (36 linhas, 6 s) | ok (48 linhas, 947 s) | ok (1849 linhas, 8 s) |
| quatis-rj | ok (79 linhas, 3 s) | ok (217 linhas, 3 s) | ok (211 linhas, 59 s) | no_data (0 linhas, 56 s) | ok (- linhas, 2203 s) | ok (5522 linhas, 92 s) | ok (2489 linhas, 18 s) | ok (36 linhas, 6 s) | ok (48 linhas, 947 s) | ok (2324 linhas, 7 s) |
| resende-rj | ok (352 linhas, 3 s) | ok (4642 linhas, 23 s) | ok (659 linhas, 246 s) | ok (266 linhas, 181 s) | ok (- linhas, 2203 s) | ok (43848 linhas, 126 s) | ok (4557 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 947 s) | ok (5764 linhas, 9 s) |
| rio-claro-rj | ok (68 linhas, 3 s) | ok (1965 linhas, 4 s) | ok (183 linhas, 32 s) | ok (1 linhas, 41 s) | ok (- linhas, 2203 s) | ok (12643 linhas, 124 s) | ok (4117 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 947 s) | ok (1818 linhas, 9 s) |
| rio-das-flores-rj | ok (107 linhas, 3 s) | ok (1197 linhas, 3 s) | ok (176 linhas, 46 s) | ok (32 linhas, 61 s) | ok (- linhas, 2203 s) | ok (31970 linhas, 133 s) | ok (2271 linhas, 18 s) | ok (30 linhas, 6 s) | ok (48 linhas, 947 s) | ok (1701 linhas, 8 s) |
| valenca-rj | ok (195 linhas, 3 s) | ok (2465 linhas, 12 s) | ok (296 linhas, 93 s) | ok (406 linhas, 147 s) | ok (- linhas, 2203 s) | ok (11862 linhas, 99 s) | ok (3952 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 947 s) | ok (6195 linhas, 9 s) |

## Reconferência da RCL

A preencher com o contador-publico: falso positivo da regra de sanidade vira achado; o corte de 30% só reabre pela regra definida na rodada anterior.

## Limitações aceitas

- A régua pode ter falso negativo (ex.: pessoal a 88,5% em um período que a regra de vizinhos não marca).
- Quando as duas vias do SIOPS divergem acima do limiar em ano recente, a cidade só passa com a nota de divergência já exibida na tela; em ano anterior, a tela oculta o indicador do ano e a cidade não é bloqueada.
- O SIOPE entra como indicador desejável, não como piso.
- O corte de população é parâmetro de volume do portal, sem base legal; a população do Censo não é a do art. 63 da LRF.
