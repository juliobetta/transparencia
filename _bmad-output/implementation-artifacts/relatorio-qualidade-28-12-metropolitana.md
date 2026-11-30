# Qualidade da onda metropolitana

Gerado em 2026-11-30 a partir do banco local. Data de referência do prazo das fontes: 2026-11-30 (`periodo_no_prazo` é calculado quando o dbt constrói `fct_coletas_por_fonte`; reconstrua o mart no mesmo dia). Régua de publicação do portal, não certificação contábil: RGF e SIOPS presentes (série esperada para a periodicidade e período mais recente dentro do prazo) e nenhum período recente `dado_a_conferir` sem classificação. Só o ano recente (o último com RGF da cidade e os anteriores até o parâmetro `anos_recentes_que_bloqueiam`) bloqueia; período de ano anterior não bloqueia e fica oculto na tela com o motivo. `indeterminado` recente não passa; `erro_da_fonte` e `variacao_real` passam, então aprovar as classificações é decidir o que vai ao ar.

## Cidades

| cidade | RGF | SIOPS | SIOPE (desejável) | períodos a conferir | séries curtas | fontes ausentes | veredito |
|---|---|---|---|---|---|---|---|
| cachoeiras-de-macacu-rj | sim | sim | sim | 1 | 0 | saude_producao, saude_rede | publica_por_excecao |
| engenheiro-paulo-de-frontin-rj | sim | sim | sim | 6 | 0 | saude_producao, saude_rede | publica |
| guapimirim-rj | sim | sim | sim | 0 | 0 | saude_producao, saude_rede | publica_por_excecao |
| itaguai-rj | sim | sim | sim | 6 | 0 | saude_producao, saude_rede | publica |
| japeri-rj | não | sim | sim | 0 | 0 | saude_producao, saude_rede | publica_por_lacuna_de_fonte |
| mangaratiba-rj | sim | sim | sim | 2 | 0 | saude_producao, saude_rede | publica_por_excecao |
| marica-rj | sim | sim | sim | 0 | 0 | saude_producao, saude_rede | publica_por_excecao |
| mendes-rj | não | não | sim | 5 | 0 | saude_producao, saude_rede | carregada_nao_publicada |
| mesquita-rj | sim | sim | sim | 0 | 0 | saude_producao, saude_rede | publica |
| miguel-pereira-rj | sim | sim | sim | 0 | 0 | saude_producao, saude_rede | publica |
| nilopolis-rj | sim | sim | sim | 2 | 0 | saude_producao, saude_rede | publica |
| paracambi-rj | sim | sim | sim | 0 | 0 | saude_producao, saude_rede | publica |
| paty-do-alferes-rj | sim | sim | sim | 0 | 0 | saude_producao, saude_rede | publica |
| queimados-rj | sim | sim | sim | 0 | 0 | saude_producao, saude_rede | publica |
| rio-bonito-rj | sim | sim | sim | 2 | 0 | saude_producao, saude_rede | publica |
| sao-jose-do-vale-do-rio-preto-rj | sim | sim | sim | 0 | 0 | saude_producao, saude_rede | publica |
| seropedica-rj | sim | sim | sim | 8 | 0 | saude_producao, saude_rede | publica |
| tangua-rj | sim | sim | sim | 0 | 0 | saude_producao, saude_rede | publica |
| teresopolis-rj | sim | sim | sim | 0 | 0 | saude_producao, saude_rede | publica |
| vassouras-rj | sim | sim | sim | 0 | 0 | saude_producao, saude_rede | publica |

## Veredito e motivos

- **cachoeiras-de-macacu-rj**: publica_por_excecao (vias do SIOPS divergem em 1 ano(s) recente(s): só passa com a nota de divergência exibida (exceção registrada)). Exceção registrada: SIOPS 3.1 de 2025 diverge entre as vias (consulta por ano 22,88% e TABNET 34,05%, 11,17 pp, limiar de 10 pp: passa só 1,17 pp, caso de borda); a consulta acompanha a série (20,06% em 2023, 21,28% em 2024); mínimo de 15% em saúde cumprido (16,62% em 2025, próximo do mínimo) e nota de divergência exibida na tela. Aprovada pelo Julio
- **engenheiro-paulo-de-frontin-rj**: publica
- **guapimirim-rj**: publica_por_excecao (vias do SIOPS divergem em 1 ano(s) recente(s): só passa com a nota de divergência exibida (exceção registrada)). Exceção registrada: SIOPS 3.1 de 2025 diverge entre as vias (consulta por ano 28,56% e TABNET 41,30%, 12,74 pp, limiar de 10 pp); evidência fraca: a série é volátil (23,37% em 2023, 45,18% em 2024) e os dois valores são plausíveis; mínimo de 15% em saúde cumprido (31,62% em 2025) e nota de divergência exibida na tela. Aprovada pelo Julio
- **itaguai-rj**: publica
- **japeri-rj**: publica_por_lacuna_de_fonte (RGF fora do prazo na fonte: a tela explica o motivo e a cidade segue com as outras fontes fiscais no prazo)
- **mangaratiba-rj**: publica_por_excecao (vias do SIOPS divergem em 1 ano(s) recente(s): só passa com a nota de divergência exibida (exceção registrada)). Exceção registrada: SIOPS 3.1 de 2025 diverge entre as vias (consulta por ano 27,98% e TABNET 55,41%, 27,43 pp, limiar de 10 pp); evidência mista: o TABNET é estável (54,88% em 2024) e a consulta caiu pela metade, e o bimestral de 2026 (85,50%) é parcial e não decide; mínimo de 15% em saúde cumprido (22,45% em 2025) e nota de divergência exibida na tela. Aprovada pelo Julio
- **marica-rj**: publica_por_excecao (vias do SIOPS divergem em 1 ano(s) recente(s): só passa com a nota de divergência exibida (exceção registrada)). Exceção registrada: SIOPS 3.1 de 2025 diverge entre as vias (consulta por ano 10,26% e TABNET 39,95%, 29,69 pp, limiar de 10 pp); a consulta é coerente com a série (6,61% em 2023, 7,26% em 2024) e com o bimestral de 2026 (8,57%), enquanto o TABNET destoa; mínimo de 15% em saúde cumprido (30,99% em 2025) e nota de divergência exibida na tela; 2024 (9,08 pp) abaixo do limiar. Aprovada pelo Julio
- **mendes-rj**: carregada_nao_publicada (RGF ausente, incompleto ou fora do prazo; SIOPS ausente, vazio ou fora do prazo)
- **mesquita-rj**: publica
- **miguel-pereira-rj**: publica
- **nilopolis-rj**: publica
- **paracambi-rj**: publica
- **paty-do-alferes-rj**: publica
- **queimados-rj**: publica
- **rio-bonito-rj**: publica
- **sao-jose-do-vale-do-rio-preto-rj**: publica
- **seropedica-rj**: publica
- **tangua-rj**: publica
- **teresopolis-rj**: publica
- **vassouras-rj**: publica

## Períodos marcados dado_a_conferir

| cidade | domínio | ano | período | classificação | motivo | nota da classificação |
|---|---|---|---|---|---|---|
| cachoeiras-de-macacu-rj | divida | 2021 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| engenheiro-paulo-de-frontin-rj | divida | 2022 | quadrimestral 3 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 33,7 mi vs mediana 100,1 mi da série não marcada (34%): receita lançada parcial; percentual distorcido pelo denominador |
| engenheiro-paulo-de-frontin-rj | divida | 2026 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 68,3 mi vs mediana 112,5 mi da série não marcada (61%) com o gasto estável e a receita recuperada no q2 (117,9 mi): receita lançada parcial; aprovada pelo Julio |
| engenheiro-paulo-de-frontin-rj | divida | 2026 | quadrimestral 2 | variacao_real | receita_destoa_dos_vizinhos | receita 117,9 mi vs mediana 115,0 mi da série não marcada (103%): falso positivo da marca dos vizinhos, valor coerente com a série própria |
| engenheiro-paulo-de-frontin-rj | pessoal | 2022 | quadrimestral 3 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 33,7 mi vs mediana 100,1 mi da série não marcada (34%); gasto 56,6 mi (100% da mediana): receita lançada parcial; gasto estável |
| engenheiro-paulo-de-frontin-rj | pessoal | 2026 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 68,3 mi vs mediana 112,5 mi da série não marcada (61%); gasto 69,2 mi (104% da mediana) e receita recuperada no q2 (117,9 mi): receita lançada parcial, o percentual de 101,19% é distorcido pelo denominador; aprovada pelo Julio |
| engenheiro-paulo-de-frontin-rj | pessoal | 2026 | quadrimestral 2 | variacao_real | receita_destoa_dos_vizinhos | receita 117,9 mi vs mediana 115,0 mi da série não marcada (103%); gasto 73,1 mi (108% da mediana): falso positivo da marca dos vizinhos, valor coerente com a série própria |
| itaguai-rj | divida | 2021 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| itaguai-rj | divida | 2023 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 317,8 mi vs mediana 923,9 mi da série não marcada (34%): receita lançada parcial; percentual distorcido pelo denominador |
| itaguai-rj | divida | 2023 | quadrimestral 2 | indeterminado | receita_destoa_dos_vizinhos | receita 581,1 mi vs mediana 940,0 mi da série não marcada (62%): a evidência não decide |
| itaguai-rj | divida | 2023 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| itaguai-rj | pessoal | 2023 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 316,6 mi vs mediana 916,6 mi da série não marcada (35%); gasto 499,8 mi (105% da mediana): receita lançada parcial; gasto estável |
| itaguai-rj | pessoal | 2023 | quadrimestral 2 | indeterminado | receita_destoa_dos_vizinhos | receita 578,7 mi vs mediana 922,6 mi da série não marcada (63%); gasto 550,4 mi (99% da mediana): a evidência não decide |
| mangaratiba-rj | divida | 2025 | quadrimestral 2 | erro_da_fonte | receita_ausente | receita ausente no demonstrativo de dívida; a RCL do mesmo período no RGF de pessoal (537,9 mi) dá cerca de 29,5%, coerente com a série; aprovada pelo Julio |
| mangaratiba-rj | divida | 2025 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| mendes-rj | divida | 2021 | quadrimestral 2 | indeterminado | receita_destoa_dos_vizinhos | receita 96,3 mi vs mediana 132,8 mi da série não marcada (73%): a evidência não decide |
| mendes-rj | divida | 2021 | quadrimestral 3 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 24,1 mi vs mediana 126,9 mi da série não marcada (19%): receita lançada parcial; percentual distorcido pelo denominador |
| mendes-rj | pessoal | 2021 | quadrimestral 1 | indeterminado | receita_destoa_dos_vizinhos | série de referência insuficiente ou instável (2 períodos não marcados na janela) |
| mendes-rj | pessoal | 2021 | quadrimestral 2 | indeterminado | receita_destoa_dos_vizinhos | receita 96,3 mi vs mediana 132,8 mi da série não marcada (73%); gasto 45,8 mi (80% da mediana): a evidência não decide |
| mendes-rj | pessoal | 2021 | quadrimestral 3 | indeterminado | receita_destoa_dos_vizinhos | receita 24,1 mi vs mediana 126,9 mi da série não marcada (19%); gasto 46,4 mi (78% da mediana): a evidência não decide |
| nilopolis-rj | pessoal | 2026 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 0,3 mi vs mediana 531,9 mi da série não marcada (0%); gasto 184,9 mi (99% da mediana): receita lançada parcial; gasto estável |
| nilopolis-rj | pessoal | 2026 | quadrimestral 2 | variacao_real | receita_destoa_dos_vizinhos | receita 634,1 mi vs mediana 555,4 mi da série não marcada (114%); gasto 188,1 mi (100% da mediana): falso positivo da marca dos vizinhos, valor coerente com a série própria |
| rio-bonito-rj | divida | 2022 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| rio-bonito-rj | divida | 2023 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| seropedica-rj | divida | 2023 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 1,8 mi vs mediana 412,0 mi da série não marcada (0%): receita lançada parcial; percentual distorcido pelo denominador |
| seropedica-rj | divida | 2023 | quadrimestral 2 | variacao_real | receita_destoa_dos_vizinhos | receita 369,1 mi vs mediana 422,8 mi da série não marcada (87%): falso positivo da marca dos vizinhos, valor coerente com a série própria |
| seropedica-rj | divida | 2023 | quadrimestral 3 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 24,3 mi vs mediana 441,2 mi da série não marcada (6%): receita lançada parcial; percentual distorcido pelo denominador |
| seropedica-rj | divida | 2025 | quadrimestral 2 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 141,9 mi vs mediana 454,6 mi da série não marcada (31%): receita lançada parcial; percentual distorcido pelo denominador |
| seropedica-rj | pessoal | 2023 | quadrimestral 1 | indeterminado | receita_destoa_dos_vizinhos | receita 1,8 mi vs mediana 412,0 mi da série não marcada (0%); gasto 320,4 mi (125% da mediana): a evidência não decide |
| seropedica-rj | pessoal | 2023 | quadrimestral 2 | variacao_real | receita_destoa_dos_vizinhos | receita 369,1 mi vs mediana 422,8 mi da série não marcada (87%); gasto 329,7 mi (126% da mediana): falso positivo da marca dos vizinhos, valor coerente com a série própria |
| seropedica-rj | pessoal | 2023 | quadrimestral 3 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 24,3 mi vs mediana 441,2 mi da série não marcada (6%); gasto 257,9 mi (95% da mediana): receita lançada parcial; gasto estável |
| seropedica-rj | pessoal | 2025 | quadrimestral 2 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 141,9 mi vs mediana 454,6 mi da série não marcada (31%); gasto 276,6 mi (95% da mediana): receita lançada parcial; gasto estável |

## Períodos ocultos por ano anterior

Não bloqueiam a cidade. A tela não mostra o número destes períodos, qualquer que seja a classificação, e explica o motivo. Ordem: sem classificação ou `indeterminado`, `erro_da_fonte`, `variacao_real`.

| cidade | fonte | ano | período | classificação | motivo |
|---|---|---|---|---|---|
| itaguai-rj | RGF divida | 2023 | quadrimestral 2 | indeterminado | receita_destoa_dos_vizinhos |
| itaguai-rj | RGF pessoal | 2023 | quadrimestral 2 | indeterminado | receita_destoa_dos_vizinhos |
| mendes-rj | RGF divida | 2021 | quadrimestral 2 | indeterminado | receita_destoa_dos_vizinhos |
| mendes-rj | RGF pessoal | 2021 | quadrimestral 1 | indeterminado | receita_destoa_dos_vizinhos |
| mendes-rj | RGF pessoal | 2021 | quadrimestral 2 | indeterminado | receita_destoa_dos_vizinhos |
| mendes-rj | RGF pessoal | 2021 | quadrimestral 3 | indeterminado | receita_destoa_dos_vizinhos |
| seropedica-rj | RGF pessoal | 2023 | quadrimestral 1 | indeterminado | receita_destoa_dos_vizinhos |
| cachoeiras-de-macacu-rj | RGF divida | 2021 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa |
| engenheiro-paulo-de-frontin-rj | RGF divida | 2022 | quadrimestral 3 | erro_da_fonte | receita_destoa_dos_vizinhos |
| engenheiro-paulo-de-frontin-rj | RGF pessoal | 2022 | quadrimestral 3 | erro_da_fonte | receita_destoa_dos_vizinhos |
| itaguai-rj | RGF divida | 2021 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa |
| itaguai-rj | RGF divida | 2023 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos |
| itaguai-rj | RGF divida | 2023 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa |
| itaguai-rj | RGF pessoal | 2023 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos |
| mendes-rj | RGF divida | 2021 | quadrimestral 3 | erro_da_fonte | receita_destoa_dos_vizinhos |
| rio-bonito-rj | RGF divida | 2022 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa |
| rio-bonito-rj | RGF divida | 2023 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa |
| seropedica-rj | RGF divida | 2023 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos |
| seropedica-rj | RGF divida | 2023 | quadrimestral 3 | erro_da_fonte | receita_destoa_dos_vizinhos |
| seropedica-rj | RGF pessoal | 2023 | quadrimestral 3 | erro_da_fonte | receita_destoa_dos_vizinhos |
| seropedica-rj | RGF divida | 2023 | quadrimestral 2 | variacao_real | receita_destoa_dos_vizinhos |
| seropedica-rj | RGF pessoal | 2023 | quadrimestral 2 | variacao_real | receita_destoa_dos_vizinhos |

## Rodada por cidade e fonte

| cidade | emendas_federais | farmacia_sus | obrasgov | pncp | siconfi_msc | siconfi_rgf | siope | siops | tce_estadual |
|---|---|---|---|---|---|---|---|---|---|
| cachoeiras-de-macacu-rj | ok (141 linhas, 3 s) | ok (10 linhas, 6 s) | ok (225 linhas, 52 s) | ok (27 linhas, 48 s) | ok (39451 linhas, 118 s) | ok (4463 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 938 s) | ok (2661 linhas, 9 s) |
| engenheiro-paulo-de-frontin-rj | ok (70 linhas, 3 s) | ok (432 linhas, 3 s) | ok (224 linhas, 62 s) | ok (15 linhas, 43 s) | ok (48954 linhas, 116 s) | ok (3391 linhas, 23 s) | ok (36 linhas, 6 s) | ok (48 linhas, 938 s) | ok (269 linhas, 11 s) |
| guapimirim-rj | ok (144 linhas, 3 s) | no_data (0 linhas, 4 s) | ok (203 linhas, 46 s) | ok (106 linhas, 44 s) | ok (41600 linhas, 113 s) | ok (3558 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 938 s) | ok (3206 linhas, 9 s) |
| itaguai-rj | ok (184 linhas, 3 s) | ok (4590 linhas, 12 s) | ok (223 linhas, 50 s) | ok (247 linhas, 83 s) | ok (18118 linhas, 100 s) | ok (4521 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 705 s) | ok (9146 linhas, 10 s) |
| japeri-rj | ok (165 linhas, 3 s) | ok (609 linhas, 4 s) | ok (228 linhas, 82 s) | ok (71 linhas, 49 s) | ok (10117 linhas, 91 s) | ok (3932 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 705 s) | ok (721 linhas, 7 s) |
| mangaratiba-rj | ok (130 linhas, 3 s) | no_data (0 linhas, 5 s) | ok (235 linhas, 72 s) | ok (299 linhas, 79 s) | ok (7780 linhas, 90 s) | ok (4048 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 938 s) | ok (1370 linhas, 8 s) |
| marica-rj | ok (134 linhas, 3 s) | ok (2575 linhas, 11 s) | ok (236 linhas, 62 s) | ok (548 linhas, 123 s) | ok (21873 linhas, 107 s) | ok (4434 linhas, 25 s) | ok (36 linhas, 6 s) | ok (48 linhas, 705 s) | ok (15922 linhas, 11 s) |
| mendes-rj | ok (124 linhas, 3 s) | ok (647 linhas, 4 s) | ok (277 linhas, 59 s) | ok (8 linhas, 43 s) | ok (24876 linhas, 112 s) | ok (3065 linhas, 21 s) | ok (36 linhas, 6 s) | ok (48 linhas, 938 s) | ok (3278 linhas, 8 s) |
| mesquita-rj | ok (153 linhas, 3 s) | ok (286 linhas, 6 s) | ok (253 linhas, 86 s) | ok (28 linhas, 43 s) | ok (17418 linhas, 99 s) | ok (3949 linhas, 25 s) | ok (36 linhas, 6 s) | ok (48 linhas, 705 s) | ok (819 linhas, 7 s) |
| miguel-pereira-rj | ok (155 linhas, 3 s) | ok (1295 linhas, 6 s) | ok (274 linhas, 87 s) | ok (99 linhas, 43 s) | ok (13899 linhas, 96 s) | ok (4343 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 938 s) | ok (1120 linhas, 8 s) |
| nilopolis-rj | ok (194 linhas, 4 s) | no_data (0 linhas, 11 s) | ok (248 linhas, 76 s) | ok (100 linhas, 44 s) | ok (13604 linhas, 97 s) | ok (4518 linhas, 25 s) | ok (36 linhas, 6 s) | ok (48 linhas, 705 s) | ok (1228 linhas, 7 s) |
| paracambi-rj | ok (108 linhas, 3 s) | ok (1061 linhas, 9 s) | ok (247 linhas, 48 s) | ok (689 linhas, 121 s) | ok (7473 linhas, 91 s) | ok (2409 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 938 s) | ok (1275 linhas, 11 s) |
| paty-do-alferes-rj | ok (165 linhas, 3 s) | ok (1271 linhas, 5 s) | ok (371 linhas, 153 s) | ok (139 linhas, 46 s) | ok (11324 linhas, 101 s) | ok (3912 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 938 s) | ok (4769 linhas, 9 s) |
| queimados-rj | ok (177 linhas, 3 s) | ok (1559 linhas, 6 s) | ok (337 linhas, 151 s) | ok (75 linhas, 42 s) | ok (13101 linhas, 90 s) | ok (4296 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 705 s) | ok (861 linhas, 7 s) |
| rio-bonito-rj | ok (159 linhas, 3 s) | ok (289 linhas, 7 s) | ok (328 linhas, 119 s) | ok (84 linhas, 24 s) | ok (11853 linhas, 95 s) | ok (4035 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 938 s) | ok (2096 linhas, 8 s) |
| sao-jose-do-vale-do-rio-preto-rj | ok (73 linhas, 3 s) | ok (868 linhas, 6 s) | ok (207 linhas, 36 s) | ok (254 linhas, 83 s) | ok (9658 linhas, 94 s) | ok (3655 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 938 s) | ok (2712 linhas, 8 s) |
| seropedica-rj | ok (148 linhas, 3 s) | no_data (0 linhas, 4 s) | ok (439 linhas, 191 s) | ok (24 linhas, 43 s) | ok (9094 linhas, 90 s) | ok (3683 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 938 s) | ok (506 linhas, 7 s) |
| tangua-rj | ok (173 linhas, 3 s) | no_data (0 linhas, 3 s) | ok (319 linhas, 147 s) | ok (137 linhas, 75 s) | ok (277119 linhas, 251 s) | ok (2255 linhas, 20 s) | ok (36 linhas, 6 s) | ok (48 linhas, 938 s) | ok (4196 linhas, 9 s) |
| teresopolis-rj | ok (164 linhas, 3 s) | ok (2816 linhas, 18 s) | ok (290 linhas, 74 s) | ok (112 linhas, 75 s) | ok (12753 linhas, 97 s) | ok (4150 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 705 s) | ok (2800 linhas, 8 s) |
| vassouras-rj | ok (162 linhas, 3 s) | ok (833 linhas, 11 s) | ok (303 linhas, 78 s) | ok (91 linhas, 79 s) | ok (13899 linhas, 94 s) | ok (2467 linhas, 18 s) | ok (36 linhas, 6 s) | ok (48 linhas, 938 s) | ok (2689 linhas, 9 s) |

## Reconferência da RCL

A preencher com o contador-publico: falso positivo da regra de sanidade vira achado; o corte de 30% só reabre pela regra definida na rodada anterior.

## Limitações aceitas

- A régua pode ter falso negativo (ex.: pessoal a 88,5% em um período que a regra de vizinhos não marca).
- Quando as duas vias do SIOPS divergem acima do limiar em ano recente, a cidade só passa com a nota de divergência já exibida na tela; em ano anterior, a tela oculta o indicador do ano e a cidade não é bloqueada.
- O SIOPE entra como indicador desejável, não como piso.
- O corte de população é parâmetro de volume do portal, sem base legal; a população do Censo não é a do art. 63 da LRF.
