# Qualidade da onda centro

Gerado em 2026-11-30 a partir do banco local. Data de referência do prazo das fontes: 2026-11-30 (`periodo_no_prazo` é calculado quando o dbt constrói `fct_coletas_por_fonte`; reconstrua o mart no mesmo dia). Régua de publicação do portal, não certificação contábil: RGF e SIOPS presentes (série esperada para a periodicidade e período mais recente dentro do prazo) e nenhum período recente `dado_a_conferir` sem classificação. Só o ano recente (o último com RGF da cidade e os anteriores até o parâmetro `anos_recentes_que_bloqueiam`) bloqueia; período de ano anterior não bloqueia e fica oculto na tela com o motivo. `indeterminado` recente não passa; `erro_da_fonte` e `variacao_real` passam, então aprovar as classificações é decidir o que vai ao ar.

## Cidades

| cidade | RGF | SIOPS | SIOPE (desejável) | períodos a conferir | séries curtas | fontes ausentes | veredito |
|---|---|---|---|---|---|---|---|
| areal-rj | sim | sim | sim | 12 | 0 | - | publica |
| bom-jardim-rj | sim | sim | sim | 16 | 0 | - | publica |
| cantagalo-rj | sim | sim | sim | 0 | 0 | - | publica |
| carmo-rj | não | não | sim | 0 | 0 | - | carregada_nao_publicada |
| comendador-levy-gasparian-rj | sim | sim | sim | 11 | 0 | - | publica |
| cordeiro-rj | sim | sim | sim | 7 | 0 | - | publica |
| duas-barras-rj | sim | sim | sim | 8 | 0 | - | publica |
| macuco-rj | sim | não | sim | 7 | 0 | - | carregada_nao_publicada |
| nova-friburgo-rj | sim | sim | sim | 6 | 0 | - | carregada_nao_publicada |
| paraiba-do-sul-rj | sim | sim | sim | 1 | 0 | - | publica |
| santa-maria-madalena-rj | sim | sim | sim | 2 | 0 | - | publica |
| sao-sebastiao-do-alto-rj | sim | sim | sim | 0 | 0 | - | publica |
| sapucaia-rj | sim | sim | sim | 0 | 0 | - | publica |
| sumidouro-rj | sim | sim | sim | 9 | 0 | - | publica_por_excecao |
| trajano-de-moraes-rj | sim | sim | sim | 15 | 0 | - | publica |
| tres-rios-rj | sim | sim | sim | 10 | 0 | - | publica |

## Veredito e motivos

- **areal-rj**: publica
- **bom-jardim-rj**: publica
- **cantagalo-rj**: publica
- **carmo-rj**: carregada_nao_publicada (RGF ausente, incompleto ou fora do prazo; SIOPS ausente, vazio ou fora do prazo)
- **comendador-levy-gasparian-rj**: publica
- **cordeiro-rj**: publica
- **duas-barras-rj**: publica
- **macuco-rj**: carregada_nao_publicada (SIOPS ausente, vazio ou fora do prazo)
- **nova-friburgo-rj**: carregada_nao_publicada (2 período(s) recente(s) dado_a_conferir sem classificação que resolva)
- **paraiba-do-sul-rj**: publica
- **santa-maria-madalena-rj**: publica
- **sao-sebastiao-do-alto-rj**: publica
- **sapucaia-rj**: publica
- **sumidouro-rj**: publica_por_excecao (vias do SIOPS divergem em 1 ano(s) recente(s): só passa com a nota de divergência exibida (exceção registrada)). Exceção registrada: SIOPS 3.1 de 2025 diverge entre as vias (consulta por ano 44,97% e TABNET 55,60%, 10,63 pp, limiar de 10 pp: passa só 0,63 pp, caso de borda); mínimo de 15% em saúde cumprido (31,36% em 2025) e nota de divergência exibida na tela. Aprovada pelo Julio
- **trajano-de-moraes-rj**: publica
- **tres-rios-rj**: publica

## Períodos marcados dado_a_conferir

| cidade | domínio | ano | período | classificação | motivo | nota da classificação |
|---|---|---|---|---|---|---|
| areal-rj | divida | 2021 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| areal-rj | divida | 2021 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| areal-rj | divida | 2023 | quadrimestral 2 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 19,1 mi vs mediana 128,8 mi da série não marcada (15%): receita lançada parcial; percentual distorcido pelo denominador |
| areal-rj | divida | 2023 | quadrimestral 3 | variacao_real | receita_destoa_dos_vizinhos | receita 129,6 mi vs mediana 129,5 mi da série não marcada (100%): falso positivo da marca dos vizinhos, valor coerente com a série própria |
| areal-rj | divida | 2024 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 25,5 mi vs mediana 131,9 mi da série não marcada (19%): receita lançada parcial; percentual distorcido pelo denominador |
| areal-rj | divida | 2024 | quadrimestral 2 | indeterminado | receita_destoa_dos_vizinhos | receita 70,0 mi vs mediana 135,2 mi da série não marcada (52%): a evidência não decide |
| areal-rj | divida | 2024 | quadrimestral 3 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 45,3 mi vs mediana 135,2 mi da série não marcada (34%): receita lançada parcial; percentual distorcido pelo denominador |
| areal-rj | pessoal | 2023 | quadrimestral 2 | erro_da_fonte | despesa_pessoal_acima_do_plausivel | receita 19,0 mi vs mediana 126,8 mi da série não marcada (15%); gasto 56,6 mi (111% da mediana): receita lançada parcial; gasto estável |
| areal-rj | pessoal | 2023 | quadrimestral 3 | erro_da_fonte | despesa_pessoal_acima_do_plausivel | receita 26,7 mi vs mediana 128,9 mi da série não marcada (21%); gasto 59,2 mi (110% da mediana): receita lançada parcial; gasto estável |
| areal-rj | pessoal | 2024 | quadrimestral 1 | erro_da_fonte | despesa_pessoal_acima_do_plausivel | receita 25,5 mi vs mediana 131,3 mi da série não marcada (19%); gasto 61,0 mi (97% da mediana): receita lançada parcial; gasto estável |
| areal-rj | pessoal | 2024 | quadrimestral 2 | indeterminado | receita_destoa_dos_vizinhos | receita 69,5 mi vs mediana 132,9 mi da série não marcada (52%); gasto 65,1 mi (92% da mediana): a evidência não decide |
| areal-rj | pessoal | 2024 | quadrimestral 3 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 44,8 mi vs mediana 132,9 mi da série não marcada (34%); gasto 69,1 mi (97% da mediana): receita lançada parcial; gasto estável |
| bom-jardim-rj | divida | 2022 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 30,6 mi vs mediana 130,6 mi da série não marcada (23%): receita lançada parcial; percentual distorcido pelo denominador |
| bom-jardim-rj | divida | 2023 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 21,1 mi vs mediana 138,9 mi da série não marcada (15%): receita lançada parcial; percentual distorcido pelo denominador |
| bom-jardim-rj | divida | 2023 | quadrimestral 2 | indeterminado | receita_destoa_dos_vizinhos | série de referência insuficiente ou instável (2 períodos não marcados na janela) |
| bom-jardim-rj | divida | 2023 | quadrimestral 3 | indeterminado | receita_destoa_dos_vizinhos | série de referência insuficiente ou instável (2 períodos não marcados na janela) |
| bom-jardim-rj | divida | 2024 | quadrimestral 1 | indeterminado | receita_destoa_dos_vizinhos | série de referência insuficiente ou instável (2 períodos não marcados na janela) |
| bom-jardim-rj | divida | 2024 | quadrimestral 2 | indeterminado | receita_destoa_dos_vizinhos | série de referência insuficiente ou instável (2 períodos não marcados na janela) |
| bom-jardim-rj | divida | 2024 | quadrimestral 3 | indeterminado | receita_destoa_dos_vizinhos | receita 126,1 mi vs mediana 171,9 mi da série não marcada (73%): a evidência não decide |
| bom-jardim-rj | divida | 2025 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 27,2 mi vs mediana 178,2 mi da série não marcada (15%): receita lançada parcial; percentual distorcido pelo denominador |
| bom-jardim-rj | pessoal | 2022 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 30,6 mi vs mediana 130,6 mi da série não marcada (23%); gasto 46,6 mi (100% da mediana): receita lançada parcial; gasto estável |
| bom-jardim-rj | pessoal | 2023 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 21,1 mi vs mediana 138,9 mi da série não marcada (15%); gasto 52,8 mi (108% da mediana): receita lançada parcial; gasto estável |
| bom-jardim-rj | pessoal | 2023 | quadrimestral 2 | indeterminado | receita_destoa_dos_vizinhos | série de referência insuficiente ou instável (2 períodos não marcados na janela) |
| bom-jardim-rj | pessoal | 2023 | quadrimestral 3 | indeterminado | receita_destoa_dos_vizinhos | série de referência insuficiente ou instável (2 períodos não marcados na janela) |
| bom-jardim-rj | pessoal | 2024 | quadrimestral 1 | indeterminado | receita_destoa_dos_vizinhos | série de referência insuficiente ou instável (2 períodos não marcados na janela) |
| bom-jardim-rj | pessoal | 2024 | quadrimestral 2 | indeterminado | receita_destoa_dos_vizinhos | série de referência insuficiente ou instável (2 períodos não marcados na janela) |
| bom-jardim-rj | pessoal | 2024 | quadrimestral 3 | indeterminado | receita_destoa_dos_vizinhos | receita 126,1 mi vs mediana 171,1 mi da série não marcada (74%); gasto 61,5 mi (66% da mediana): a evidência não decide |
| bom-jardim-rj | pessoal | 2025 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 27,2 mi vs mediana 177,8 mi da série não marcada (15%); gasto 71,7 mi (82% da mediana): receita lançada parcial; gasto estável |
| comendador-levy-gasparian-rj | divida | 2021 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| comendador-levy-gasparian-rj | divida | 2021 | quadrimestral 3 | indeterminado | receita_destoa_dos_vizinhos | série de referência insuficiente ou instável (2 períodos não marcados na janela) |
| comendador-levy-gasparian-rj | divida | 2022 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 28,3 mi vs mediana 85,2 mi da série não marcada (33%): receita lançada parcial; percentual distorcido pelo denominador |
| comendador-levy-gasparian-rj | divida | 2022 | quadrimestral 2 | indeterminado | receita_destoa_dos_vizinhos | receita 56,8 mi vs mediana 85,4 mi da série não marcada (67%): a evidência não decide |
| comendador-levy-gasparian-rj | divida | 2024 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 14,0 mi vs mediana 88,0 mi da série não marcada (16%): receita lançada parcial; percentual distorcido pelo denominador |
| comendador-levy-gasparian-rj | pessoal | 2021 | quadrimestral 1 | indeterminado | receita_destoa_dos_vizinhos | série de referência insuficiente ou instável (0 períodos não marcados na janela) |
| comendador-levy-gasparian-rj | pessoal | 2021 | quadrimestral 2 | indeterminado | receita_destoa_dos_vizinhos | série de referência insuficiente ou instável (1 períodos não marcados na janela) |
| comendador-levy-gasparian-rj | pessoal | 2021 | quadrimestral 3 | indeterminado | receita_destoa_dos_vizinhos | série de referência insuficiente ou instável (2 períodos não marcados na janela) |
| comendador-levy-gasparian-rj | pessoal | 2022 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 28,3 mi vs mediana 85,2 mi da série não marcada (33%); gasto 32,0 mi (81% da mediana): receita lançada parcial; gasto estável |
| comendador-levy-gasparian-rj | pessoal | 2022 | quadrimestral 2 | indeterminado | receita_destoa_dos_vizinhos | receita 56,8 mi vs mediana 85,1 mi da série não marcada (67%); gasto 34,2 mi (85% da mediana): a evidência não decide |
| comendador-levy-gasparian-rj | pessoal | 2024 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 14,0 mi vs mediana 87,6 mi da série não marcada (16%); gasto 43,1 mi (107% da mediana): receita lançada parcial; gasto estável |
| cordeiro-rj | divida | 2023 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| cordeiro-rj | divida | 2024 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| cordeiro-rj | divida | 2024 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| cordeiro-rj | divida | 2024 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| cordeiro-rj | divida | 2025 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| cordeiro-rj | divida | 2026 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| cordeiro-rj | divida | 2026 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| duas-barras-rj | divida | 2021 | quadrimestral 1 | indeterminado | receita_destoa_dos_vizinhos | série de referência insuficiente ou instável (4 períodos não marcados na janela) |
| duas-barras-rj | divida | 2024 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 17,3 mi vs mediana 90,1 mi da série não marcada (19%): receita lançada parcial; percentual distorcido pelo denominador |
| duas-barras-rj | divida | 2024 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 45.4% do limite legal sobre a mesma receita |
| duas-barras-rj | divida | 2024 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| duas-barras-rj | divida | 2025 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 16,0 mi vs mediana 102,2 mi da série não marcada (16%): receita lançada parcial; percentual distorcido pelo denominador |
| duas-barras-rj | pessoal | 2021 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 15,1 mi vs mediana 90,1 mi da série não marcada (17%); gasto 29,8 mi (95% da mediana): receita lançada parcial; gasto estável |
| duas-barras-rj | pessoal | 2024 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 17,3 mi vs mediana 93,9 mi da série não marcada (18%); gasto 45,0 mi (108% da mediana): receita lançada parcial; gasto estável |
| duas-barras-rj | pessoal | 2025 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 16,0 mi vs mediana 101,4 mi da série não marcada (16%); gasto 40,7 mi (92% da mediana): receita lançada parcial; gasto estável |
| macuco-rj | divida | 2021 | semestral 1 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| macuco-rj | divida | 2023 | quadrimestral 1 | indeterminado | receita_destoa_dos_vizinhos | série de referência insuficiente ou instável (0 períodos não marcados na janela) |
| macuco-rj | divida | 2023 | quadrimestral 2 | indeterminado | receita_destoa_dos_vizinhos | série de referência insuficiente ou instável (0 períodos não marcados na janela) |
| macuco-rj | divida | 2023 | quadrimestral 3 | indeterminado | receita_destoa_dos_vizinhos | série de referência insuficiente ou instável (0 períodos não marcados na janela) |
| macuco-rj | pessoal | 2023 | quadrimestral 1 | indeterminado | receita_destoa_dos_vizinhos | série de referência insuficiente ou instável (0 períodos não marcados na janela) |
| macuco-rj | pessoal | 2023 | quadrimestral 2 | indeterminado | receita_destoa_dos_vizinhos | série de referência insuficiente ou instável (0 períodos não marcados na janela) |
| macuco-rj | pessoal | 2023 | quadrimestral 3 | indeterminado | receita_destoa_dos_vizinhos | série de referência insuficiente ou instável (0 períodos não marcados na janela) |
| nova-friburgo-rj | divida | 2022 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 131,4 mi vs mediana 730,6 mi da série não marcada (18%): receita lançada parcial; percentual distorcido pelo denominador |
| nova-friburgo-rj | divida | 2025 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 309,9 mi vs mediana 808,2 mi da série não marcada (38%): receita lançada parcial; percentual distorcido pelo denominador |
| nova-friburgo-rj | divida | 2025 | quadrimestral 2 | indeterminado | receita_destoa_dos_vizinhos | receita 568,5 mi vs mediana 829,9 mi da série não marcada (69%): a evidência não decide |
| nova-friburgo-rj | pessoal | 2022 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 131,4 mi vs mediana 730,6 mi da série não marcada (18%); gasto 306,9 mi (94% da mediana): receita lançada parcial; gasto estável |
| nova-friburgo-rj | pessoal | 2025 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 308,0 mi vs mediana 804,2 mi da série não marcada (38%); gasto 444,5 mi (106% da mediana): receita lançada parcial; gasto estável |
| nova-friburgo-rj | pessoal | 2025 | quadrimestral 2 | indeterminado | receita_destoa_dos_vizinhos | receita 564,6 mi vs mediana 824,6 mi da série não marcada (68%); gasto 456,6 mi (105% da mediana): a evidência não decide |
| paraiba-do-sul-rj | divida | 2022 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| santa-maria-madalena-rj | divida | 2021 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 12,1 mi vs mediana 88,0 mi da série não marcada (14%): receita lançada parcial; percentual distorcido pelo denominador |
| santa-maria-madalena-rj | pessoal | 2021 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 12,1 mi vs mediana 88,0 mi da série não marcada (14%); gasto 33,3 mi (93% da mediana): receita lançada parcial; gasto estável |
| sumidouro-rj | divida | 2021 | quadrimestral 3 | indeterminado | receita_destoa_dos_vizinhos | série de referência insuficiente ou instável (4 períodos não marcados na janela) |
| sumidouro-rj | divida | 2022 | quadrimestral 1 | indeterminado | receita_destoa_dos_vizinhos | série de referência insuficiente ou instável (4 períodos não marcados na janela) |
| sumidouro-rj | divida | 2022 | quadrimestral 2 | indeterminado | receita_destoa_dos_vizinhos | série de referência insuficiente ou instável (4 períodos não marcados na janela) |
| sumidouro-rj | divida | 2023 | quadrimestral 2 | indeterminado | despesa_pessoal_acima_do_plausivel | série de referência insuficiente ou instável (5 períodos não marcados na janela) |
| sumidouro-rj | divida | 2023 | quadrimestral 3 | indeterminado | receita_destoa_dos_vizinhos | série de referência insuficiente ou instável (6 períodos não marcados na janela) |
| sumidouro-rj | pessoal | 2021 | quadrimestral 3 | indeterminado | receita_destoa_dos_vizinhos | série de referência insuficiente ou instável (4 períodos não marcados na janela) |
| sumidouro-rj | pessoal | 2022 | quadrimestral 1 | indeterminado | receita_destoa_dos_vizinhos | série de referência insuficiente ou instável (4 períodos não marcados na janela) |
| sumidouro-rj | pessoal | 2022 | quadrimestral 2 | indeterminado | receita_destoa_dos_vizinhos | série de referência insuficiente ou instável (5 períodos não marcados na janela) |
| sumidouro-rj | pessoal | 2023 | quadrimestral 2 | indeterminado | despesa_pessoal_acima_do_plausivel | série de referência insuficiente ou instável (6 períodos não marcados na janela) |
| trajano-de-moraes-rj | divida | 2021 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| trajano-de-moraes-rj | divida | 2021 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| trajano-de-moraes-rj | divida | 2021 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| trajano-de-moraes-rj | divida | 2022 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| trajano-de-moraes-rj | divida | 2022 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| trajano-de-moraes-rj | divida | 2022 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| trajano-de-moraes-rj | divida | 2023 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| trajano-de-moraes-rj | divida | 2023 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| trajano-de-moraes-rj | divida | 2023 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| trajano-de-moraes-rj | divida | 2024 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| trajano-de-moraes-rj | divida | 2024 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| trajano-de-moraes-rj | divida | 2024 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| trajano-de-moraes-rj | divida | 2025 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| trajano-de-moraes-rj | divida | 2026 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| trajano-de-moraes-rj | divida | 2026 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| tres-rios-rj | divida | 2021 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| tres-rios-rj | divida | 2021 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| tres-rios-rj | divida | 2021 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| tres-rios-rj | divida | 2022 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| tres-rios-rj | divida | 2022 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| tres-rios-rj | divida | 2022 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| tres-rios-rj | divida | 2023 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| tres-rios-rj | divida | 2023 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| tres-rios-rj | divida | 2023 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| tres-rios-rj | divida | 2024 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |

## Períodos ocultos por ano anterior

Não bloqueiam a cidade. A tela não mostra o número destes períodos, qualquer que seja a classificação, e explica o motivo. Ordem: sem classificação ou `indeterminado`, `erro_da_fonte`, `variacao_real`.

| cidade | fonte | ano | período | classificação | motivo |
|---|---|---|---|---|---|
| areal-rj | RGF divida | 2024 | quadrimestral 2 | indeterminado | receita_destoa_dos_vizinhos |
| areal-rj | RGF pessoal | 2024 | quadrimestral 2 | indeterminado | receita_destoa_dos_vizinhos |
| bom-jardim-rj | RGF divida | 2023 | quadrimestral 2 | indeterminado | receita_destoa_dos_vizinhos |
| bom-jardim-rj | RGF divida | 2023 | quadrimestral 3 | indeterminado | receita_destoa_dos_vizinhos |
| bom-jardim-rj | RGF divida | 2024 | quadrimestral 1 | indeterminado | receita_destoa_dos_vizinhos |
| bom-jardim-rj | RGF divida | 2024 | quadrimestral 2 | indeterminado | receita_destoa_dos_vizinhos |
| bom-jardim-rj | RGF divida | 2024 | quadrimestral 3 | indeterminado | receita_destoa_dos_vizinhos |
| bom-jardim-rj | RGF pessoal | 2023 | quadrimestral 2 | indeterminado | receita_destoa_dos_vizinhos |
| bom-jardim-rj | RGF pessoal | 2023 | quadrimestral 3 | indeterminado | receita_destoa_dos_vizinhos |
| bom-jardim-rj | RGF pessoal | 2024 | quadrimestral 1 | indeterminado | receita_destoa_dos_vizinhos |
| bom-jardim-rj | RGF pessoal | 2024 | quadrimestral 2 | indeterminado | receita_destoa_dos_vizinhos |
| bom-jardim-rj | RGF pessoal | 2024 | quadrimestral 3 | indeterminado | receita_destoa_dos_vizinhos |
| comendador-levy-gasparian-rj | RGF divida | 2021 | quadrimestral 3 | indeterminado | receita_destoa_dos_vizinhos |
| comendador-levy-gasparian-rj | RGF divida | 2022 | quadrimestral 2 | indeterminado | receita_destoa_dos_vizinhos |
| comendador-levy-gasparian-rj | RGF pessoal | 2021 | quadrimestral 1 | indeterminado | receita_destoa_dos_vizinhos |
| comendador-levy-gasparian-rj | RGF pessoal | 2021 | quadrimestral 2 | indeterminado | receita_destoa_dos_vizinhos |
| comendador-levy-gasparian-rj | RGF pessoal | 2021 | quadrimestral 3 | indeterminado | receita_destoa_dos_vizinhos |
| comendador-levy-gasparian-rj | RGF pessoal | 2022 | quadrimestral 2 | indeterminado | receita_destoa_dos_vizinhos |
| duas-barras-rj | RGF divida | 2021 | quadrimestral 1 | indeterminado | receita_destoa_dos_vizinhos |
| macuco-rj | RGF divida | 2023 | quadrimestral 1 | indeterminado | receita_destoa_dos_vizinhos |
| macuco-rj | RGF divida | 2023 | quadrimestral 2 | indeterminado | receita_destoa_dos_vizinhos |
| macuco-rj | RGF divida | 2023 | quadrimestral 3 | indeterminado | receita_destoa_dos_vizinhos |
| macuco-rj | RGF pessoal | 2023 | quadrimestral 1 | indeterminado | receita_destoa_dos_vizinhos |
| macuco-rj | RGF pessoal | 2023 | quadrimestral 2 | indeterminado | receita_destoa_dos_vizinhos |
| macuco-rj | RGF pessoal | 2023 | quadrimestral 3 | indeterminado | receita_destoa_dos_vizinhos |
| sumidouro-rj | RGF divida | 2021 | quadrimestral 3 | indeterminado | receita_destoa_dos_vizinhos |
| sumidouro-rj | RGF divida | 2022 | quadrimestral 1 | indeterminado | receita_destoa_dos_vizinhos |
| sumidouro-rj | RGF divida | 2022 | quadrimestral 2 | indeterminado | receita_destoa_dos_vizinhos |
| sumidouro-rj | RGF divida | 2023 | quadrimestral 2 | indeterminado | despesa_pessoal_acima_do_plausivel |
| sumidouro-rj | RGF divida | 2023 | quadrimestral 3 | indeterminado | receita_destoa_dos_vizinhos |
| sumidouro-rj | RGF pessoal | 2021 | quadrimestral 3 | indeterminado | receita_destoa_dos_vizinhos |
| sumidouro-rj | RGF pessoal | 2022 | quadrimestral 1 | indeterminado | receita_destoa_dos_vizinhos |
| sumidouro-rj | RGF pessoal | 2022 | quadrimestral 2 | indeterminado | receita_destoa_dos_vizinhos |
| sumidouro-rj | RGF pessoal | 2023 | quadrimestral 2 | indeterminado | despesa_pessoal_acima_do_plausivel |
| areal-rj | RGF divida | 2021 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa |
| areal-rj | RGF divida | 2021 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa |
| areal-rj | RGF divida | 2023 | quadrimestral 2 | erro_da_fonte | receita_destoa_dos_vizinhos |
| areal-rj | RGF divida | 2024 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos |
| areal-rj | RGF divida | 2024 | quadrimestral 3 | erro_da_fonte | receita_destoa_dos_vizinhos |
| areal-rj | RGF pessoal | 2023 | quadrimestral 2 | erro_da_fonte | despesa_pessoal_acima_do_plausivel |
| areal-rj | RGF pessoal | 2023 | quadrimestral 3 | erro_da_fonte | despesa_pessoal_acima_do_plausivel |
| areal-rj | RGF pessoal | 2024 | quadrimestral 1 | erro_da_fonte | despesa_pessoal_acima_do_plausivel |
| areal-rj | RGF pessoal | 2024 | quadrimestral 3 | erro_da_fonte | receita_destoa_dos_vizinhos |
| bom-jardim-rj | RGF divida | 2022 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos |
| bom-jardim-rj | RGF divida | 2023 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos |
| bom-jardim-rj | RGF pessoal | 2022 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos |
| bom-jardim-rj | RGF pessoal | 2023 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos |
| comendador-levy-gasparian-rj | RGF divida | 2021 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa |
| comendador-levy-gasparian-rj | RGF divida | 2022 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos |
| comendador-levy-gasparian-rj | RGF divida | 2024 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos |
| comendador-levy-gasparian-rj | RGF pessoal | 2022 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos |
| comendador-levy-gasparian-rj | RGF pessoal | 2024 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos |
| cordeiro-rj | RGF divida | 2023 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa |
| cordeiro-rj | RGF divida | 2024 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa |
| cordeiro-rj | RGF divida | 2024 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa |
| cordeiro-rj | RGF divida | 2024 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa |
| duas-barras-rj | RGF divida | 2024 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos |
| duas-barras-rj | RGF divida | 2024 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa |
| duas-barras-rj | RGF divida | 2024 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa |
| duas-barras-rj | RGF pessoal | 2021 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos |
| duas-barras-rj | RGF pessoal | 2024 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos |
| macuco-rj | RGF divida | 2021 | semestral 1 | erro_da_fonte | limite_siconfi_destoa |
| nova-friburgo-rj | RGF divida | 2022 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos |
| nova-friburgo-rj | RGF pessoal | 2022 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos |
| paraiba-do-sul-rj | RGF divida | 2022 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa |
| santa-maria-madalena-rj | RGF divida | 2021 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos |
| santa-maria-madalena-rj | RGF pessoal | 2021 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos |
| trajano-de-moraes-rj | RGF divida | 2021 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa |
| trajano-de-moraes-rj | RGF divida | 2021 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa |
| trajano-de-moraes-rj | RGF divida | 2021 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa |
| trajano-de-moraes-rj | RGF divida | 2022 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa |
| trajano-de-moraes-rj | RGF divida | 2022 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa |
| trajano-de-moraes-rj | RGF divida | 2022 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa |
| trajano-de-moraes-rj | RGF divida | 2023 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa |
| trajano-de-moraes-rj | RGF divida | 2023 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa |
| trajano-de-moraes-rj | RGF divida | 2023 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa |
| trajano-de-moraes-rj | RGF divida | 2024 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa |
| trajano-de-moraes-rj | RGF divida | 2024 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa |
| trajano-de-moraes-rj | RGF divida | 2024 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa |
| tres-rios-rj | RGF divida | 2021 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa |
| tres-rios-rj | RGF divida | 2021 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa |
| tres-rios-rj | RGF divida | 2021 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa |
| tres-rios-rj | RGF divida | 2022 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa |
| tres-rios-rj | RGF divida | 2022 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa |
| tres-rios-rj | RGF divida | 2022 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa |
| tres-rios-rj | RGF divida | 2023 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa |
| tres-rios-rj | RGF divida | 2023 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa |
| tres-rios-rj | RGF divida | 2023 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa |
| tres-rios-rj | RGF divida | 2024 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa |
| areal-rj | RGF divida | 2023 | quadrimestral 3 | variacao_real | receita_destoa_dos_vizinhos |
| comendador-levy-gasparian-rj | SIOPS 3.1 | 2024 | anual | - | vias divergem em 11.37 pontos percentuais |

## Rodada por cidade e fonte

| cidade | emendas_federais | farmacia_sus | obrasgov | pncp | saude_datasus | siconfi_msc | siconfi_rgf | siope | siops | tce_estadual |
|---|---|---|---|---|---|---|---|---|---|---|
| areal-rj | ok (66 linhas, 3 s) | ok (868 linhas, 3 s) | ok (215 linhas, 58 s) | ok (1 linhas, 88 s) | ok (- linhas, 1089 s) | ok (9505 linhas, 628 s) | ok (4102 linhas, 68 s) | ok (36 linhas, 6 s) | ok (48 linhas, 140 s) | ok (2091 linhas, 13 s) |
| bom-jardim-rj | ok (57 linhas, 3 s) | ok (657 linhas, 4 s) | ok (185 linhas, 32 s) | ok (65 linhas, 200 s) | ok (- linhas, 1089 s) | ok (11676 linhas, 145 s) | ok (3774 linhas, 75 s) | ok (36 linhas, 6 s) | ok (48 linhas, 140 s) | ok (5726 linhas, 13 s) |
| cantagalo-rj | ok (86 linhas, 3 s) | ok (807 linhas, 5 s) | ok (206 linhas, 48 s) | ok (104 linhas, 228 s) | ok (- linhas, 1089 s) | ok (15306 linhas, 117 s) | ok (2999 linhas, 19 s) | ok (36 linhas, 6 s) | ok (48 linhas, 140 s) | ok (5120 linhas, 12 s) |
| carmo-rj | ok (127 linhas, 3 s) | ok (300 linhas, 4 s) | ok (172 linhas, 34 s) | ok (37 linhas, 165 s) | ok (- linhas, 1089 s) | ok (9849 linhas, 128 s) | ok (1460 linhas, 23 s) | ok (30 linhas, 6 s) | ok (48 linhas, 140 s) | ok (9291 linhas, 14 s) |
| comendador-levy-gasparian-rj | ok (81 linhas, 3 s) | ok (120 linhas, 3 s) | ok (202 linhas, 46 s) | no_data (0 linhas, 199 s) | ok (- linhas, 1089 s) | ok (11269 linhas, 122 s) | ok (3724 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 140 s) | ok (2342 linhas, 21 s) |
| cordeiro-rj | ok (95 linhas, 3 s) | ok (852 linhas, 5 s) | ok (199 linhas, 41 s) | ok (184 linhas, 226 s) | ok (- linhas, 1089 s) | ok (10510 linhas, 107 s) | ok (4253 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 140 s) | ok (3695 linhas, 12 s) |
| duas-barras-rj | ok (78 linhas, 3 s) | ok (10 linhas, 5 s) | ok (140 linhas, 30 s) | ok (2 linhas, 171 s) | ok (- linhas, 1089 s) | ok (15400 linhas, 111 s) | ok (4104 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 140 s) | ok (5768 linhas, 13 s) |
| macuco-rj | ok (83 linhas, 3 s) | ok (306 linhas, 3 s) | ok (138 linhas, 24 s) | no_data (0 linhas, 124 s) | ok (- linhas, 1089 s) | ok (9604 linhas, 109 s) | ok (1863 linhas, 19 s) | ok (30 linhas, 6 s) | ok (48 linhas, 140 s) | ok (1958 linhas, 12 s) |
| nova-friburgo-rj | ok (332 linhas, 3 s) | ok (576 linhas, 25 s) | ok (389 linhas, 126 s) | ok (209 linhas, 244 s) | ok (- linhas, 1089 s) | ok (12766 linhas, 111 s) | ok (4573 linhas, 25 s) | ok (36 linhas, 6 s) | ok (48 linhas, 140 s) | ok (4121 linhas, 13 s) |
| paraiba-do-sul-rj | ok (139 linhas, 3 s) | ok (1087 linhas, 6 s) | ok (279 linhas, 104 s) | ok (80 linhas, 143 s) | ok (- linhas, 1089 s) | ok (12717 linhas, 117 s) | ok (4557 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 140 s) | ok (3442 linhas, 13 s) |
| santa-maria-madalena-rj | ok (54 linhas, 3 s) | no_data (0 linhas, 2 s) | ok (243 linhas, 53 s) | ok (10 linhas, 88 s) | ok (- linhas, 1089 s) | ok (10234 linhas, 118 s) | ok (3648 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 140 s) | ok (1501 linhas, 11 s) |
| sao-sebastiao-do-alto-rj | ok (61 linhas, 3 s) | ok (787 linhas, 2 s) | ok (139 linhas, 26 s) | ok (103 linhas, 260 s) | ok (- linhas, 1089 s) | ok (7113 linhas, 108 s) | ok (3849 linhas, 25 s) | ok (36 linhas, 6 s) | ok (48 linhas, 140 s) | ok (1834 linhas, 12 s) |
| sapucaia-rj | ok (103 linhas, 3 s) | ok (1558 linhas, 4 s) | ok (283 linhas, 58 s) | ok (55 linhas, 202 s) | ok (- linhas, 1089 s) | ok (23812 linhas, 126 s) | ok (3974 linhas, 25 s) | ok (36 linhas, 6 s) | ok (48 linhas, 140 s) | ok (2903 linhas, 14 s) |
| sumidouro-rj | ok (81 linhas, 3 s) | ok (592 linhas, 3 s) | ok (265 linhas, 44 s) | ok (106 linhas, 196 s) | ok (- linhas, 1089 s) | ok (11180 linhas, 127 s) | ok (3023 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 140 s) | ok (3379 linhas, 14 s) |
| trajano-de-moraes-rj | ok (31 linhas, 3 s) | ok (297 linhas, 3 s) | ok (264 linhas, 53 s) | ok (56 linhas, 252 s) | ok (- linhas, 1089 s) | ok (10923 linhas, 112 s) | ok (3981 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 140 s) | ok (3768 linhas, 11 s) |
| tres-rios-rj | ok (209 linhas, 3 s) | ok (983 linhas, 15 s) | ok (301 linhas, 93 s) | ok (180 linhas, 324 s) | ok (- linhas, 1089 s) | ok (11184 linhas, 119 s) | ok (3891 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 140 s) | ok (3544 linhas, 12 s) |

## Reconferência da RCL

A preencher com o contador-publico: falso positivo da regra de sanidade vira achado; o corte de 30% só reabre pela regra definida na rodada anterior.

## Limitações aceitas

- A régua pode ter falso negativo (ex.: pessoal a 88,5% em um período que a regra de vizinhos não marca).
- Quando as duas vias do SIOPS divergem acima do limiar em ano recente, a cidade só passa com a nota de divergência já exibida na tela; em ano anterior, a tela oculta o indicador do ano e a cidade não é bloqueada.
- O SIOPE entra como indicador desejável, não como piso.
- O corte de população é parâmetro de volume do portal, sem base legal; a população do Censo não é a do art. 63 da LRF.
