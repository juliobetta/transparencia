# Qualidade da onda norte

Gerado em 2026-11-30 a partir do banco local. Data de referência do prazo das fontes: 2026-11-30 (`periodo_no_prazo` é calculado quando o dbt constrói `fct_coletas_por_fonte`; reconstrua o mart no mesmo dia). Régua de publicação do portal, não certificação contábil: RGF e SIOPS presentes (série esperada para a periodicidade e período mais recente dentro do prazo) e nenhum período recente `dado_a_conferir` sem classificação. Só o ano recente (o último com RGF da cidade e os anteriores até o parâmetro `anos_recentes_que_bloqueiam`) bloqueia; período de ano anterior não bloqueia e fica oculto na tela com o motivo. `indeterminado` recente não passa; `erro_da_fonte` e `variacao_real` passam, então aprovar as classificações é decidir o que vai ao ar.

## Cidades

| cidade | RGF | SIOPS | SIOPE (desejável) | períodos a conferir | séries curtas | fontes ausentes | veredito |
|---|---|---|---|---|---|---|---|
| carapebus-rj | não | não | sim | 1 | 0 | saude_producao, saude_rede | carregada_nao_publicada |
| cardoso-moreira-rj | sim | sim | sim | 0 | 0 | saude_producao, saude_rede | publica |
| conceicao-de-macabu-rj | sim | sim | sim | 5 | 0 | saude_producao, saude_rede | publica |
| quissama-rj | sim | sim | sim | 2 | 0 | saude_producao, saude_rede | publica_por_excecao |
| sao-fidelis-rj | sim | sim | sim | 10 | 0 | saude_producao, saude_rede | publica |
| sao-francisco-de-itabapoana-rj | sim | sim | sim | 2 | 0 | saude_producao, saude_rede | publica_por_excecao |
| sao-joao-da-barra-rj | sim | sim | sim | 2 | 0 | saude_producao, saude_rede | publica_por_excecao |

## Veredito e motivos

- **carapebus-rj**: carregada_nao_publicada (RGF ausente, incompleto ou fora do prazo; SIOPS ausente, vazio ou fora do prazo)
- **cardoso-moreira-rj**: publica
- **conceicao-de-macabu-rj**: publica
- **quissama-rj**: publica_por_excecao (vias do SIOPS divergem em 1 ano(s) recente(s): só passa com a nota de divergência exibida (exceção registrada)). Exceção registrada: SIOPS 3.1 de 2025 diverge entre as vias (consulta por ano 32,49% e TABNET 44,82%, 12,33 pp, limiar de 10 pp); mínimo de 15% em saúde cumprido (19,61% em 2025) e nota de divergência exibida na tela; o TABNET de 2024 (165,39% contra 33,95% da consulta) é atípico e sem apoio na série (as duas vias davam 13,77% em 2023), embora o 3.1 possa passar de 100%; 2024 fica oculto pela régua por ano recente. Aprovada pelo Julio
- **sao-fidelis-rj**: publica
- **sao-francisco-de-itabapoana-rj**: publica_por_excecao (vias do SIOPS divergem em 1 ano(s) recente(s): só passa com a nota de divergência exibida (exceção registrada)). Exceção registrada: SIOPS 3.1 de 2025 diverge entre as vias (consulta por ano 64,08% e TABNET 77,91%, 13,83 pp, limiar de 10 pp); evidência mais fraca que nos demais casos: o TABNET de 77,9% é plausível, mas a consulta é coerente com a série (48,94% em 2023, 60,10% em 2024) e com o bimestral de 2026 (65,24%); mínimo de 15% em saúde cumprido (20,92% em 2025) e nota de divergência exibida na tela. Aprovada pelo Julio
- **sao-joao-da-barra-rj**: publica_por_excecao (vias do SIOPS divergem em 1 ano(s) recente(s): só passa com a nota de divergência exibida (exceção registrada)). Exceção registrada: SIOPS 3.1 de 2025 diverge entre as vias (consulta por ano 17,69% e TABNET 30,49%, 12,80 pp, limiar de 10 pp); a consulta é coerente com a série (11,68% em 2023, 9,61% em 2024) e com o bimestral de 2026 (10,03%), enquanto o TABNET sobe sem apoio; mínimo de 15% em saúde cumprido (21,91% em 2025) e nota de divergência exibida na tela. Aprovada pelo Julio

## Períodos marcados dado_a_conferir

| cidade | domínio | ano | período | classificação | motivo | nota da classificação |
|---|---|---|---|---|---|---|
| carapebus-rj | divida | 2024 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| conceicao-de-macabu-rj | divida | 2022 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 64.1% do limite legal sobre a mesma receita |
| conceicao-de-macabu-rj | divida | 2022 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 60.1% do limite legal sobre a mesma receita |
| conceicao-de-macabu-rj | divida | 2023 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 63.9% do limite legal sobre a mesma receita |
| conceicao-de-macabu-rj | divida | 2023 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 54.8% do limite legal sobre a mesma receita |
| conceicao-de-macabu-rj | divida | 2023 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 59.0% do limite legal sobre a mesma receita |
| quissama-rj | divida | 2023 | semestral 1 | indeterminado | receita_destoa_dos_vizinhos | receita 301,4 mi vs mediana 462,9 mi da série não marcada (65%): a evidência não decide |
| quissama-rj | pessoal | 2023 | semestral 1 | indeterminado | receita_destoa_dos_vizinhos | receita 301,4 mi vs mediana 462,9 mi da série não marcada (65%); gasto 110,8 mi (67% da mediana): a evidência não decide |
| sao-fidelis-rj | divida | 2021 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| sao-fidelis-rj | divida | 2021 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| sao-fidelis-rj | divida | 2022 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| sao-fidelis-rj | divida | 2023 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| sao-fidelis-rj | divida | 2023 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| sao-fidelis-rj | divida | 2023 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| sao-fidelis-rj | divida | 2024 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| sao-fidelis-rj | divida | 2024 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| sao-fidelis-rj | divida | 2024 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| sao-fidelis-rj | divida | 2025 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| sao-francisco-de-itabapoana-rj | divida | 2025 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 49,6 mi vs mediana 302,3 mi da série não marcada (16%): receita lançada parcial; percentual distorcido pelo denominador |
| sao-francisco-de-itabapoana-rj | pessoal | 2025 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 45,3 mi vs mediana 302,3 mi da série não marcada (15%); gasto 170,6 mi (104% da mediana): receita lançada parcial; gasto estável |
| sao-joao-da-barra-rj | divida | 2024 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 140,3 mi vs mediana 845,3 mi da série não marcada (17%): receita lançada parcial; percentual distorcido pelo denominador |
| sao-joao-da-barra-rj | pessoal | 2024 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 138,4 mi vs mediana 839,4 mi da série não marcada (16%); gasto 359,1 mi (102% da mediana): receita lançada parcial; gasto estável |

## Períodos ocultos por ano anterior

Não bloqueiam a cidade. A tela não mostra o número destes períodos, qualquer que seja a classificação, e explica o motivo. Ordem: sem classificação ou `indeterminado`, `erro_da_fonte`, `variacao_real`.

| cidade | fonte | ano | período | classificação | motivo |
|---|---|---|---|---|---|
| quissama-rj | RGF divida | 2023 | semestral 1 | indeterminado | receita_destoa_dos_vizinhos |
| quissama-rj | RGF pessoal | 2023 | semestral 1 | indeterminado | receita_destoa_dos_vizinhos |
| carapebus-rj | RGF divida | 2024 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa |
| conceicao-de-macabu-rj | RGF divida | 2022 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa |
| conceicao-de-macabu-rj | RGF divida | 2022 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa |
| conceicao-de-macabu-rj | RGF divida | 2023 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa |
| conceicao-de-macabu-rj | RGF divida | 2023 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa |
| conceicao-de-macabu-rj | RGF divida | 2023 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa |
| sao-fidelis-rj | RGF divida | 2021 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa |
| sao-fidelis-rj | RGF divida | 2021 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa |
| sao-fidelis-rj | RGF divida | 2022 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa |
| sao-fidelis-rj | RGF divida | 2023 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa |
| sao-fidelis-rj | RGF divida | 2023 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa |
| sao-fidelis-rj | RGF divida | 2023 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa |
| sao-fidelis-rj | RGF divida | 2024 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa |
| sao-fidelis-rj | RGF divida | 2024 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa |
| sao-fidelis-rj | RGF divida | 2024 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa |
| sao-joao-da-barra-rj | RGF divida | 2024 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos |
| sao-joao-da-barra-rj | RGF pessoal | 2024 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos |
| quissama-rj | SIOPS 3.1 | 2024 | anual | - | vias divergem em 131.44 pontos percentuais |

## Rodada por cidade e fonte

| cidade | emendas_federais | farmacia_sus | obrasgov | pncp | saude_datasus | siconfi_msc | siconfi_rgf | siope | siops | tce_estadual |
|---|---|---|---|---|---|---|---|---|---|---|
| carapebus-rj | ok (42 linhas, 3 s) | no_data (0 linhas, 3 s) | ok (229 linhas, 38 s) | ok (25 linhas, 57 s) | failed (- linhas, 1490 s) | ok (9769 linhas, 101 s) | ok (3201 linhas, 23 s) | ok (36 linhas, 6 s) | ok (48 linhas, 669 s) | ok (718 linhas, 7 s) |
| cardoso-moreira-rj | ok (117 linhas, 3 s) | ok (310 linhas, 3 s) | ok (273 linhas, 54 s) | ok (2 linhas, 46 s) | failed (- linhas, 1490 s) | ok (11455 linhas, 92 s) | ok (3676 linhas, 25 s) | ok (36 linhas, 6 s) | ok (48 linhas, 492 s) | ok (2370 linhas, 8 s) |
| conceicao-de-macabu-rj | ok (69 linhas, 3 s) | ok (372 linhas, 4 s) | ok (274 linhas, 44 s) | ok (164 linhas, 26 s) | failed (- linhas, 1490 s) | ok (10537 linhas, 90 s) | ok (4046 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 492 s) | ok (2190 linhas, 10 s) |
| quissama-rj | ok (106 linhas, 3 s) | ok (405 linhas, 3 s) | ok (245 linhas, 50 s) | ok (154 linhas, 40 s) | failed (- linhas, 1490 s) | ok (118413 linhas, 159 s) | ok (2437 linhas, 18 s) | ok (36 linhas, 6 s) | ok (48 linhas, 492 s) | ok (3146 linhas, 9 s) |
| sao-fidelis-rj | ok (137 linhas, 3 s) | ok (752 linhas, 5 s) | ok (308 linhas, 46 s) | ok (33 linhas, 47 s) | failed (- linhas, 1490 s) | ok (12587 linhas, 94 s) | ok (4247 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 492 s) | ok (2091 linhas, 8 s) |
| sao-francisco-de-itabapoana-rj | ok (114 linhas, 3 s) | ok (46 linhas, 4 s) | ok (282 linhas, 93 s) | ok (102 linhas, 56 s) | failed (- linhas, 1490 s) | ok (12684 linhas, 93 s) | ok (3029 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 492 s) | ok (1522 linhas, 8 s) |
| sao-joao-da-barra-rj | ok (59 linhas, 3 s) | no_data (0 linhas, 4 s) | ok (281 linhas, 65 s) | ok (157 linhas, 85 s) | failed (- linhas, 1490 s) | ok (11418 linhas, 92 s) | ok (3821 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 492 s) | ok (2687 linhas, 8 s) |

## Reconferência da RCL

A preencher com o contador-publico: falso positivo da regra de sanidade vira achado; o corte de 30% só reabre pela regra definida na rodada anterior.

## Limitações aceitas

- A régua pode ter falso negativo (ex.: pessoal a 88,5% em um período que a regra de vizinhos não marca).
- Quando as duas vias do SIOPS divergem acima do limiar em ano recente, a cidade só passa com a nota de divergência já exibida na tela; em ano anterior, a tela oculta o indicador do ano e a cidade não é bloqueada.
- O SIOPE entra como indicador desejável, não como piso.
- O corte de população é parâmetro de volume do portal, sem base legal; a população do Censo não é a do art. 63 da LRF.
