# Qualidade da onda noroeste

Gerado em 2026-11-30 a partir do banco local. Data de referência do prazo das fontes: 2026-11-30 (`periodo_no_prazo` é calculado quando o dbt constrói `fct_coletas_por_fonte`; reconstrua o mart no mesmo dia). Régua de publicação do portal, não certificação contábil: RGF e SIOPS presentes (série esperada para a periodicidade e período mais recente dentro do prazo) e nenhum período recente `dado_a_conferir` sem classificação. Só o ano recente (o último com RGF da cidade e os anteriores até o parâmetro `anos_recentes_que_bloqueiam`) bloqueia; período de ano anterior não bloqueia e fica oculto na tela com o motivo. `indeterminado` recente não passa; `erro_da_fonte` e `variacao_real` passam, então aprovar as classificações é decidir o que vai ao ar.

## Cidades

| cidade | RGF | SIOPS | SIOPE (desejável) | períodos a conferir | séries curtas | fontes ausentes | veredito |
|---|---|---|---|---|---|---|---|
| aperibe-rj | sim | sim | sim | 14 | 0 | - | publica |
| bom-jesus-do-itabapoana-rj | sim | sim | sim | 5 | 0 | - | publica |
| cambuci-rj | sim | sim | sim | 3 | 0 | - | publica |
| italva-rj | sim | sim | sim | 0 | 0 | - | publica |
| itaocara-rj | sim | sim | sim | 0 | 0 | - | publica |
| itaperuna-rj | sim | sim | sim | 6 | 0 | - | publica |
| laje-do-muriae-rj | não | não | sim | 14 | 0 | - | carregada_nao_publicada |
| miracema-rj | não | não | sim | 21 | 0 | - | carregada_nao_publicada |
| natividade-rj | sim | sim | sim | 0 | 0 | emendas_federais, tce_estadual | publica |
| porciuncula-rj | sim | sim | sim | 0 | 0 | emendas_federais, tce_estadual | publica |
| santo-antonio-de-padua-rj | sim | sim | sim | 4 | 0 | - | publica_por_excecao |
| sao-jose-de-uba-rj | sim | sim | sim | 2 | 0 | - | publica |
| varre-sai-rj | sim | sim | sim | 0 | 0 | - | publica |

## Veredito e motivos

- **aperibe-rj**: publica
- **bom-jesus-do-itabapoana-rj**: publica
- **cambuci-rj**: publica
- **italva-rj**: publica
- **itaocara-rj**: publica
- **itaperuna-rj**: publica
- **laje-do-muriae-rj**: carregada_nao_publicada (RGF ausente, incompleto ou fora do prazo; SIOPS ausente, vazio ou fora do prazo; vias do SIOPS divergem em 2 ano(s) recente(s): só passa com a nota de divergência exibida (exceção registrada)). Exceção registrada: SIOPS 3.1 de 2024 e 2025 diverge entre as vias (consulta por ano 34,90% e TABNET 47,30%, 12,40 pp; 40,10% e 51,19%, 11,09 pp, limiar de 10 pp: 2025 passa só 1,09 pp, caso de borda); as duas vias dobram em 2024 em relação a 2023 (17,32%) e sobem juntas em 2025, sem via mais coerente, e não há bimestral de 2026; mínimo de 15% em saúde cumprido (23,31% em 2024 e 27,61% em 2025) e nota de divergência exibida na tela. Aprovada pelo Julio
- **miracema-rj**: carregada_nao_publicada (RGF ausente, incompleto ou fora do prazo; SIOPS ausente, vazio ou fora do prazo; vias do SIOPS divergem em 2 ano(s) recente(s): só passa com a nota de divergência exibida (exceção registrada)). Exceção registrada: SIOPS 3.1 de 2024 e 2025 diverge entre as vias (consulta por ano 53,40% e TABNET 92,61%, 39,21 pp; 60,65% e 102,93%, 42,28 pp, limiar de 10 pp); a consulta é coerente com a série (48,56% em 2023) e com o bimestral de 2026 (53,07%), enquanto o TABNET destoa e passa de 100% em 2025, o que é suspeito; mínimo de 15% em saúde cumprido (31,24% em 2024 e 28,89% em 2025) e nota de divergência exibida na tela. Aprovada pelo Julio
- **natividade-rj**: publica
- **porciuncula-rj**: publica
- **santo-antonio-de-padua-rj**: publica_por_excecao (vias do SIOPS divergem em 1 ano(s) recente(s): só passa com a nota de divergência exibida (exceção registrada)). Exceção registrada: SIOPS 3.1 de 2025 diverge entre as vias (consulta por ano 75,15% e TABNET 102,49%, 27,34 pp, limiar de 10 pp; o TABNET acima de 100% é suspeito); 2024 (23,14 pp) fica oculto pela régua por ano recente; mínimo de 15% em saúde cumprido (20,39% em 2025) e nota de divergência exibida na tela. Aprovada pelo Julio
- **sao-jose-de-uba-rj**: publica
- **varre-sai-rj**: publica

## Períodos marcados dado_a_conferir

| cidade | domínio | ano | período | classificação | motivo | nota da classificação |
|---|---|---|---|---|---|---|
| aperibe-rj | divida | 2021 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 11,2 mi vs mediana 77,6 mi da série não marcada (14%): receita lançada parcial; percentual distorcido pelo denominador |
| aperibe-rj | divida | 2022 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 20,3 mi vs mediana 86,6 mi da série não marcada (23%): receita lançada parcial; percentual distorcido pelo denominador |
| aperibe-rj | divida | 2023 | quadrimestral 2 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 13,5 mi vs mediana 92,0 mi da série não marcada (15%): receita lançada parcial; percentual distorcido pelo denominador |
| aperibe-rj | divida | 2023 | quadrimestral 3 | indeterminado | receita_destoa_dos_vizinhos | receita 53,9 mi vs mediana 92,0 mi da série não marcada (59%): a evidência não decide |
| aperibe-rj | divida | 2024 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 16,3 mi vs mediana 94,8 mi da série não marcada (17%): receita lançada parcial; percentual distorcido pelo denominador |
| aperibe-rj | divida | 2024 | quadrimestral 2 | variacao_real | limite_siconfi_destoa | limite em reais destoa 2.9%, mas os percentuais do Siconfi (7.19) e do portal (7.19) coincidem: diferença de base de cálculo do limite, sem efeito no percentual exibido |
| aperibe-rj | divida | 2025 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 14,6 mi vs mediana 103,7 mi da série não marcada (14%): receita lançada parcial; percentual distorcido pelo denominador |
| aperibe-rj | divida | 2025 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 50.0% do limite legal sobre a mesma receita |
| aperibe-rj | pessoal | 2021 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 11,2 mi vs mediana 77,6 mi da série não marcada (14%); gasto 33,8 mi (95% da mediana): receita lançada parcial; gasto estável |
| aperibe-rj | pessoal | 2022 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 20,3 mi vs mediana 86,6 mi da série não marcada (23%); gasto 37,7 mi (96% da mediana): receita lançada parcial; gasto estável |
| aperibe-rj | pessoal | 2023 | quadrimestral 2 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 13,5 mi vs mediana 94,8 mi da série não marcada (14%); gasto 43,6 mi (103% da mediana): receita lançada parcial; gasto estável |
| aperibe-rj | pessoal | 2023 | quadrimestral 3 | indeterminado | receita_destoa_dos_vizinhos | receita 53,9 mi vs mediana 94,8 mi da série não marcada (57%); gasto 41,5 mi (98% da mediana): a evidência não decide |
| aperibe-rj | pessoal | 2024 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 16,3 mi vs mediana 96,3 mi da série não marcada (17%); gasto 43,0 mi (99% da mediana): receita lançada parcial; gasto estável |
| aperibe-rj | pessoal | 2025 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 14,6 mi vs mediana 100,9 mi da série não marcada (14%); gasto 48,4 mi (100% da mediana): receita lançada parcial; gasto estável |
| bom-jesus-do-itabapoana-rj | divida | 2023 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 28,8 mi vs mediana 228,1 mi da série não marcada (13%): receita lançada parcial; percentual distorcido pelo denominador |
| bom-jesus-do-itabapoana-rj | divida | 2023 | quadrimestral 2 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 97,1 mi vs mediana 232,8 mi da série não marcada (42%): receita lançada parcial; percentual distorcido pelo denominador |
| bom-jesus-do-itabapoana-rj | divida | 2023 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 81.5% do limite legal sobre a mesma receita |
| bom-jesus-do-itabapoana-rj | pessoal | 2023 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 28,8 mi vs mediana 224,1 mi da série não marcada (13%); gasto 76,1 mi (107% da mediana): receita lançada parcial; gasto estável |
| bom-jesus-do-itabapoana-rj | pessoal | 2023 | quadrimestral 2 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 95,6 mi vs mediana 225,4 mi da série não marcada (42%); gasto 76,5 mi (107% da mediana): receita lançada parcial; gasto estável |
| cambuci-rj | divida | 2022 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| cambuci-rj | divida | 2022 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| cambuci-rj | divida | 2023 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| itaperuna-rj | divida | 2023 | quadrimestral 2 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 149,2 mi vs mediana 473,7 mi da série não marcada (31%): receita lançada parcial; percentual distorcido pelo denominador |
| itaperuna-rj | divida | 2023 | quadrimestral 3 | indeterminado | receita_destoa_dos_vizinhos | receita 327,1 mi vs mediana 490,3 mi da série não marcada (67%): a evidência não decide |
| itaperuna-rj | divida | 2024 | quadrimestral 3 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 192,8 mi vs mediana 627,3 mi da série não marcada (31%): receita lançada parcial; percentual distorcido pelo denominador |
| itaperuna-rj | pessoal | 2023 | quadrimestral 2 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 149,2 mi vs mediana 473,7 mi da série não marcada (31%); gasto 225,1 mi (106% da mediana): receita lançada parcial; gasto estável |
| itaperuna-rj | pessoal | 2023 | quadrimestral 3 | indeterminado | receita_destoa_dos_vizinhos | receita 327,1 mi vs mediana 490,3 mi da série não marcada (67%); gasto 229,5 mi (102% da mediana): a evidência não decide |
| itaperuna-rj | pessoal | 2024 | quadrimestral 3 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 189,3 mi vs mediana 613,6 mi da série não marcada (31%); gasto 255,9 mi (103% da mediana): receita lançada parcial; gasto estável |
| laje-do-muriae-rj | divida | 2022 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| laje-do-muriae-rj | divida | 2023 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 10,6 mi vs mediana 68,3 mi da série não marcada (16%): receita lançada parcial; percentual distorcido pelo denominador |
| laje-do-muriae-rj | divida | 2023 | quadrimestral 2 | indeterminado | receita_destoa_dos_vizinhos | série de referência insuficiente ou instável (2 períodos não marcados na janela) |
| laje-do-muriae-rj | divida | 2023 | quadrimestral 3 | indeterminado | despesa_pessoal_acima_do_plausivel | série de referência insuficiente ou instável (1 períodos não marcados na janela) |
| laje-do-muriae-rj | divida | 2024 | quadrimestral 1 | erro_da_fonte | despesa_pessoal_acima_do_plausivel | RCL do demonstrativo de dívida (11,7 mi) incompatível com a do RGF de pessoal no mesmo período (70,6 mi); receita lançada parcial só no demonstrativo da dívida |
| laje-do-muriae-rj | divida | 2024 | quadrimestral 2 | erro_da_fonte | despesa_pessoal_acima_do_plausivel | RCL do demonstrativo de dívida (16,8 mi) incompatível com a do RGF de pessoal no mesmo período (79,1 mi); receita lançada parcial só no demonstrativo da dívida |
| laje-do-muriae-rj | divida | 2024 | quadrimestral 3 | erro_da_fonte | despesa_pessoal_acima_do_plausivel | RCL do demonstrativo de dívida (14,5 mi) incompatível com a do RGF de pessoal no mesmo período (70,8 mi); receita lançada parcial só no demonstrativo da dívida |
| laje-do-muriae-rj | divida | 2025 | quadrimestral 1 | erro_da_fonte | despesa_pessoal_acima_do_plausivel | RCL de 12,3 mi, a mesma receita parcial do RGF de pessoal do período (303% de pessoal), contra 70,6 a 79,8 mi nos períodos íntegros; receita lançada parcial |
| laje-do-muriae-rj | pessoal | 2023 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 10,6 mi vs mediana 70,7 mi da série não marcada (15%); gasto 33,5 mi (103% da mediana): receita lançada parcial; gasto estável |
| laje-do-muriae-rj | pessoal | 2023 | quadrimestral 2 | variacao_real | receita_destoa_dos_vizinhos | receita 63,4 mi vs mediana 70,8 mi da série não marcada (90%); gasto 34,9 mi (106% da mediana): falso positivo da marca dos vizinhos, valor coerente com a série própria |
| laje-do-muriae-rj | pessoal | 2023 | quadrimestral 3 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 14,8 mi vs mediana 70,8 mi da série não marcada (21%); gasto 37,4 mi (114% da mediana): receita lançada parcial; gasto estável |
| laje-do-muriae-rj | pessoal | 2025 | quadrimestral 1 | erro_da_fonte | despesa_pessoal_acima_do_plausivel | receita 12,3 mi vs mediana 70,8 mi da série não marcada (17%); gasto 37,2 mi (108% da mediana): receita lançada parcial; gasto estável |
| laje-do-muriae-rj | pessoal | 2025 | quadrimestral 2 | erro_da_fonte | despesa_pessoal_acima_do_plausivel | receita 13,1 mi vs mediana 70,8 mi da série não marcada (19%); gasto 40,9 mi (118% da mediana): receita lançada parcial; gasto estável |
| laje-do-muriae-rj | pessoal | 2025 | quadrimestral 3 | variacao_real | receita_destoa_dos_vizinhos | falso positivo da marca dos vizinhos: receita de 79,8 mi coerente com a série de 2024 (70,6 a 79,1 mi) e pessoal a 49,1%; os vizinhos marcados eram os parciais de 12,3 e 13,1 mi |
| miracema-rj | divida | 2021 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| miracema-rj | divida | 2021 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| miracema-rj | divida | 2021 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| miracema-rj | divida | 2022 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| miracema-rj | divida | 2022 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| miracema-rj | divida | 2022 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa | limite em reais do Siconfi destoa 100.0% do limite legal sobre a mesma receita |
| miracema-rj | divida | 2023 | quadrimestral 1 | indeterminado | receita_destoa_dos_vizinhos | série de referência insuficiente ou instável (1 períodos não marcados na janela) |
| miracema-rj | divida | 2023 | quadrimestral 2 | indeterminado | receita_destoa_dos_vizinhos | série de referência insuficiente ou instável (1 períodos não marcados na janela) |
| miracema-rj | divida | 2023 | quadrimestral 3 | indeterminado | receita_destoa_dos_vizinhos | série de referência insuficiente ou instável (1 períodos não marcados na janela) |
| miracema-rj | divida | 2024 | quadrimestral 1 | erro_da_fonte | despesa_pessoal_acima_do_plausivel | valores declarados incoerentes entre períodos (RCL de 12 meses de 20 a 148 mi, despesa de pessoal de 86,6 mi para 27,2 mi), indício de lançamento parcial; não dá para dizer qual valor é o correto, confiança baixa |
| miracema-rj | divida | 2024 | quadrimestral 3 | erro_da_fonte | despesa_pessoal_acima_do_plausivel | valores declarados incoerentes entre períodos (RCL de 12 meses de 20 a 148 mi, despesa de pessoal de 86,6 mi para 27,2 mi), indício de lançamento parcial; não dá para dizer qual valor é o correto, confiança baixa |
| miracema-rj | divida | 2025 | quadrimestral 1 | erro_da_fonte | despesa_pessoal_acima_do_plausivel | valores declarados incoerentes entre períodos (RCL de 12 meses de 20 a 148 mi, despesa de pessoal de 86,6 mi para 27,2 mi), indício de lançamento parcial; não dá para dizer qual valor é o correto, confiança baixa |
| miracema-rj | divida | 2025 | quadrimestral 2 | erro_da_fonte | receita_destoa_dos_vizinhos | valores declarados incoerentes entre períodos (RCL de 12 meses de 20 a 148 mi, despesa de pessoal de 86,6 mi para 27,2 mi), indício de lançamento parcial; não dá para dizer qual valor é o correto, confiança baixa |
| miracema-rj | pessoal | 2023 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 20,5 mi vs mediana 144,8 mi da série não marcada (14%); gasto 71,8 mi (105% da mediana): receita lançada parcial; gasto estável |
| miracema-rj | pessoal | 2023 | quadrimestral 2 | variacao_real | receita_destoa_dos_vizinhos | receita 148,2 mi vs mediana 154,2 mi da série não marcada (96%); gasto 79,6 mi (114% da mediana): falso positivo da marca dos vizinhos, valor coerente com a série própria |
| miracema-rj | pessoal | 2023 | quadrimestral 3 | indeterminado | receita_destoa_dos_vizinhos | série de referência insuficiente ou instável (2 períodos não marcados na janela) |
| miracema-rj | pessoal | 2024 | quadrimestral 1 | erro_da_fonte | despesa_pessoal_acima_do_plausivel | valores declarados incoerentes entre períodos (RCL de 12 meses de 20 a 148 mi, despesa de pessoal de 86,6 mi para 27,2 mi), indício de lançamento parcial; não dá para dizer qual valor é o correto, confiança baixa |
| miracema-rj | pessoal | 2024 | quadrimestral 2 | erro_da_fonte | vizinhos_a_conferir | valores declarados incoerentes entre períodos (RCL de 12 meses de 20 a 148 mi, despesa de pessoal de 86,6 mi para 27,2 mi), indício de lançamento parcial; não dá para dizer qual valor é o correto, confiança baixa |
| miracema-rj | pessoal | 2024 | quadrimestral 3 | erro_da_fonte | despesa_pessoal_acima_do_plausivel | valores declarados incoerentes entre períodos (RCL de 12 meses de 20 a 148 mi, despesa de pessoal de 86,6 mi para 27,2 mi), indício de lançamento parcial; não dá para dizer qual valor é o correto, confiança baixa |
| miracema-rj | pessoal | 2025 | quadrimestral 1 | erro_da_fonte | despesa_pessoal_acima_do_plausivel | valores declarados incoerentes entre períodos (RCL de 12 meses de 20 a 148 mi, despesa de pessoal de 86,6 mi para 27,2 mi), indício de lançamento parcial; não dá para dizer qual valor é o correto, confiança baixa |
| miracema-rj | pessoal | 2025 | quadrimestral 2 | erro_da_fonte | receita_destoa_dos_vizinhos | valores declarados incoerentes entre períodos (RCL de 12 meses de 20 a 148 mi, despesa de pessoal de 86,6 mi para 27,2 mi), indício de lançamento parcial; não dá para dizer qual valor é o correto, confiança baixa |
| santo-antonio-de-padua-rj | divida | 2021 | quadrimestral 1 | indeterminado | receita_destoa_dos_vizinhos | receita 147,6 mi vs mediana 215,8 mi da série não marcada (68%): a evidência não decide |
| santo-antonio-de-padua-rj | divida | 2021 | quadrimestral 2 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 84,0 mi vs mediana 221,2 mi da série não marcada (38%): receita lançada parcial; percentual distorcido pelo denominador |
| santo-antonio-de-padua-rj | pessoal | 2021 | quadrimestral 1 | indeterminado | receita_destoa_dos_vizinhos | receita 147,6 mi vs mediana 208,5 mi da série não marcada (71%); gasto 57,5 mi (85% da mediana): a evidência não decide |
| santo-antonio-de-padua-rj | pessoal | 2021 | quadrimestral 2 | erro_da_fonte | receita_destoa_dos_vizinhos | receita 82,2 mi vs mediana 213,4 mi da série não marcada (39%); gasto 57,0 mi (81% da mediana): receita lançada parcial; gasto estável |
| sao-jose-de-uba-rj | divida | 2025 | quadrimestral 2 | erro_da_fonte | receita_destoa_dos_vizinhos | queda isolada da receita (53,3 mi contra 80,1 mi da mediana, 67%) recuperada no período seguinte (81,2 mi), com gasto estável; receita lançada parcial |
| sao-jose-de-uba-rj | pessoal | 2025 | quadrimestral 2 | erro_da_fonte | receita_destoa_dos_vizinhos | queda isolada da receita (53,3 mi contra 80,1 mi da mediana, 67%) recuperada no período seguinte (81,2 mi), com gasto estável; receita lançada parcial |

## Períodos ocultos por ano anterior

Não bloqueiam a cidade. A tela não mostra o número destes períodos, qualquer que seja a classificação, e explica o motivo. Ordem: sem classificação ou `indeterminado`, `erro_da_fonte`, `variacao_real`.

| cidade | fonte | ano | período | classificação | motivo |
|---|---|---|---|---|---|
| aperibe-rj | RGF divida | 2023 | quadrimestral 3 | indeterminado | receita_destoa_dos_vizinhos |
| aperibe-rj | RGF pessoal | 2023 | quadrimestral 3 | indeterminado | receita_destoa_dos_vizinhos |
| itaperuna-rj | RGF divida | 2023 | quadrimestral 3 | indeterminado | receita_destoa_dos_vizinhos |
| itaperuna-rj | RGF pessoal | 2023 | quadrimestral 3 | indeterminado | receita_destoa_dos_vizinhos |
| laje-do-muriae-rj | RGF divida | 2023 | quadrimestral 2 | indeterminado | receita_destoa_dos_vizinhos |
| laje-do-muriae-rj | RGF divida | 2023 | quadrimestral 3 | indeterminado | despesa_pessoal_acima_do_plausivel |
| miracema-rj | RGF divida | 2023 | quadrimestral 1 | indeterminado | receita_destoa_dos_vizinhos |
| miracema-rj | RGF divida | 2023 | quadrimestral 2 | indeterminado | receita_destoa_dos_vizinhos |
| miracema-rj | RGF divida | 2023 | quadrimestral 3 | indeterminado | receita_destoa_dos_vizinhos |
| miracema-rj | RGF pessoal | 2023 | quadrimestral 3 | indeterminado | receita_destoa_dos_vizinhos |
| santo-antonio-de-padua-rj | RGF divida | 2021 | quadrimestral 1 | indeterminado | receita_destoa_dos_vizinhos |
| santo-antonio-de-padua-rj | RGF pessoal | 2021 | quadrimestral 1 | indeterminado | receita_destoa_dos_vizinhos |
| aperibe-rj | RGF divida | 2021 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos |
| aperibe-rj | RGF divida | 2022 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos |
| aperibe-rj | RGF divida | 2023 | quadrimestral 2 | erro_da_fonte | receita_destoa_dos_vizinhos |
| aperibe-rj | RGF divida | 2024 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos |
| aperibe-rj | RGF pessoal | 2021 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos |
| aperibe-rj | RGF pessoal | 2022 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos |
| aperibe-rj | RGF pessoal | 2023 | quadrimestral 2 | erro_da_fonte | receita_destoa_dos_vizinhos |
| aperibe-rj | RGF pessoal | 2024 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos |
| bom-jesus-do-itabapoana-rj | RGF divida | 2023 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos |
| bom-jesus-do-itabapoana-rj | RGF divida | 2023 | quadrimestral 2 | erro_da_fonte | receita_destoa_dos_vizinhos |
| bom-jesus-do-itabapoana-rj | RGF divida | 2023 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa |
| bom-jesus-do-itabapoana-rj | RGF pessoal | 2023 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos |
| bom-jesus-do-itabapoana-rj | RGF pessoal | 2023 | quadrimestral 2 | erro_da_fonte | receita_destoa_dos_vizinhos |
| cambuci-rj | RGF divida | 2022 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa |
| cambuci-rj | RGF divida | 2022 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa |
| cambuci-rj | RGF divida | 2023 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa |
| itaperuna-rj | RGF divida | 2023 | quadrimestral 2 | erro_da_fonte | receita_destoa_dos_vizinhos |
| itaperuna-rj | RGF divida | 2024 | quadrimestral 3 | erro_da_fonte | receita_destoa_dos_vizinhos |
| itaperuna-rj | RGF pessoal | 2023 | quadrimestral 2 | erro_da_fonte | receita_destoa_dos_vizinhos |
| itaperuna-rj | RGF pessoal | 2024 | quadrimestral 3 | erro_da_fonte | receita_destoa_dos_vizinhos |
| laje-do-muriae-rj | RGF divida | 2022 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa |
| laje-do-muriae-rj | RGF divida | 2023 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos |
| laje-do-muriae-rj | RGF pessoal | 2023 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos |
| laje-do-muriae-rj | RGF pessoal | 2023 | quadrimestral 3 | erro_da_fonte | receita_destoa_dos_vizinhos |
| miracema-rj | RGF divida | 2021 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa |
| miracema-rj | RGF divida | 2021 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa |
| miracema-rj | RGF divida | 2021 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa |
| miracema-rj | RGF divida | 2022 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa |
| miracema-rj | RGF divida | 2022 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa |
| miracema-rj | RGF divida | 2022 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa |
| miracema-rj | RGF pessoal | 2023 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos |
| santo-antonio-de-padua-rj | RGF divida | 2021 | quadrimestral 2 | erro_da_fonte | receita_destoa_dos_vizinhos |
| santo-antonio-de-padua-rj | RGF pessoal | 2021 | quadrimestral 2 | erro_da_fonte | receita_destoa_dos_vizinhos |
| aperibe-rj | RGF divida | 2024 | quadrimestral 2 | variacao_real | limite_siconfi_destoa |
| laje-do-muriae-rj | RGF pessoal | 2023 | quadrimestral 2 | variacao_real | receita_destoa_dos_vizinhos |
| miracema-rj | RGF pessoal | 2023 | quadrimestral 2 | variacao_real | receita_destoa_dos_vizinhos |
| santo-antonio-de-padua-rj | SIOPS 3.1 | 2024 | anual | - | vias divergem em 23.14 pontos percentuais |

## Rodada por cidade e fonte

| cidade | emendas_federais | farmacia_sus | obrasgov | pncp | saude_datasus | siconfi_msc | siconfi_rgf | siope | siops | tce_estadual |
|---|---|---|---|---|---|---|---|---|---|---|
| aperibe-rj | ok (144 linhas, 4 s) | no_data (0 linhas, 3 s) | ok (242 linhas, 31 s) | ok (9075 linhas, 4278 s) | ok (- linhas, 1448 s) | ok (6497 linhas, 97 s) | ok (3496 linhas, 25 s) | ok (36 linhas, 8 s) | ok (48 linhas, 58 s) | ok (519 linhas, 8 s) |
| bom-jesus-do-itabapoana-rj | ok (206 linhas, 3 s) | no_data (0 linhas, 9 s) | ok (342 linhas, 79 s) | ok (22899 linhas, 5063 s) | ok (- linhas, 1448 s) | ok (11128 linhas, 103 s) | ok (4435 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 61 s) | ok (10379 linhas, 11 s) |
| cambuci-rj | ok (106 linhas, 4 s) | ok (446 linhas, 3 s) | ok (346 linhas, 97 s) | no_data (0 linhas, 231 s) | ok (- linhas, 1448 s) | ok (21330 linhas, 127 s) | ok (4185 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 39 s) | ok (1274 linhas, 8 s) |
| italva-rj | ok (124 linhas, 4 s) | ok (38 linhas, 2 s) | ok (360 linhas, 103 s) | no_data (0 linhas, 232 s) | ok (- linhas, 1139 s) | ok (9583 linhas, 93 s) | ok (2387 linhas, 181 s) | ok (36 linhas, 6 s) | ok (48 linhas, 36 s) | ok (2318 linhas, 9 s) |
| itaocara-rj | ok (139 linhas, 3 s) | ok (384 linhas, 4 s) | ok (279 linhas, 72 s) | ok (8684 linhas, 4006 s) | ok (- linhas, 1448 s) | ok (13081 linhas, 104 s) | ok (4222 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 58 s) | ok (2684 linhas, 9 s) |
| itaperuna-rj | - | - | - | ok (5479 linhas, 3388 s) | - | - | - | - | - | ok (2294 linhas, 9 s) |
| laje-do-muriae-rj | ok (76 linhas, 3 s) | ok (82 linhas, 3 s) | ok (218 linhas, 48 s) | no_data (0 linhas, 250 s) | ok (- linhas, 1448 s) | ok (10542 linhas, 106 s) | ok (3310 linhas, 22 s) | ok (36 linhas, 6 s) | ok (45 linhas, 669 s) | ok (33 linhas, 8 s) |
| miracema-rj | ok (163 linhas, 3 s) | ok (824 linhas, 4 s) | ok (395 linhas, 133 s) | ok (4811 linhas, 2820 s) | ok (- linhas, 1448 s) | ok (11773 linhas, 99 s) | ok (2882 linhas, 22 s) | ok (36 linhas, 6 s) | ok (48 linhas, 669 s) | ok (196 linhas, 9 s) |
| natividade-rj | - | - | - | - | - | - | - | - | - | - |
| porciuncula-rj | - | - | - | - | - | - | - | - | - | - |
| santo-antonio-de-padua-rj | ok (170 linhas, 3 s) | ok (117 linhas, 4 s) | ok (288 linhas, 98 s) | ok (3198 linhas, 2278 s) | ok (- linhas, 1192 s) | ok (11915 linhas, 95 s) | ok (3560 linhas, 182 s) | ok (36 linhas, 6 s) | ok (48 linhas, 37 s) | ok (1768 linhas, 9 s) |
| sao-jose-de-uba-rj | ok (66 linhas, 3 s) | ok (225 linhas, 2 s) | ok (214 linhas, 47 s) | ok (25 linhas, 205 s) | ok (- linhas, 1448 s) | ok (11335 linhas, 105 s) | ok (4006 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 37 s) | ok (2007 linhas, 9 s) |
| varre-sai-rj | ok (77 linhas, 3 s) | ok (272 linhas, 3 s) | ok (256 linhas, 54 s) | ok (7192 linhas, 4140 s) | ok (- linhas, 1652 s) | ok (8874 linhas, 109 s) | ok (3776 linhas, 182 s) | ok (36 linhas, 6 s) | ok (48 linhas, 40 s) | ok (1599 linhas, 9 s) |

## Reconferência da RCL

A preencher com o contador-publico: falso positivo da regra de sanidade vira achado; o corte de 30% só reabre pela regra definida na rodada anterior.

## Limitações aceitas

- A régua pode ter falso negativo (ex.: pessoal a 88,5% em um período que a regra de vizinhos não marca).
- Quando as duas vias do SIOPS divergem acima do limiar em ano recente, a cidade só passa com a nota de divergência já exibida na tela; em ano anterior, a tela oculta o indicador do ano e a cidade não é bloqueada.
- O SIOPE entra como indicador desejável, não como piso.
- O corte de população é parâmetro de volume do portal, sem base legal; a população do Censo não é a do art. 63 da LRF.
