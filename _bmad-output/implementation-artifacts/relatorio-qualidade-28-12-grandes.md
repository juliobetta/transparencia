# Qualidade da onda grandes

Gerado em 2026-12-01 a partir do banco local. Data de referência do prazo das fontes: 2026-12-01 (`periodo_no_prazo` é calculado quando o dbt constrói `fct_coletas_por_fonte`; reconstrua o mart no mesmo dia). Régua de publicação do portal, não certificação contábil: RGF e SIOPS presentes (série esperada para a periodicidade e período mais recente dentro do prazo) e nenhum período recente `dado_a_conferir` sem classificação. Só o ano recente (o último com RGF da cidade e os anteriores até o parâmetro `anos_recentes_que_bloqueiam`) bloqueia; período de ano anterior não bloqueia e fica oculto na tela com o motivo. `indeterminado` recente não passa; `erro_da_fonte` e `variacao_real` passam, então aprovar as classificações é decidir o que vai ao ar.

## Cidades

| cidade | RGF | SIOPS | SIOPE (desejável) | períodos a conferir | séries curtas | fontes ausentes | veredito |
|---|---|---|---|---|---|---|---|
| belford-roxo-rj | não | sim | sim | 14 | 0 | saude_producao, saude_rede | publica_por_excecao |
| cabo-frio-rj | sim | sim | não | 2 | 0 | saude_producao, saude_rede, siope | publica |
| campos-dos-goytacazes-rj | sim | sim | sim | 1 | 0 | saude_producao, saude_rede | publica |
| duque-de-caxias-rj | sim | sim | sim | 8 | 0 | saude_producao, saude_rede | publica |
| itaborai-rj | sim | sim | sim | 0 | 0 | saude_producao, saude_rede | publica |
| macae-rj | sim | sim | sim | 0 | 0 | saude_producao, saude_rede | publica |
| mage-rj | sim | sim | sim | 6 | 0 | saude_producao, saude_rede | publica |
| niteroi-rj | sim | sim | sim | 0 | 0 | saude_producao, saude_rede | publica_por_excecao |
| nova-iguacu-rj | sim | sim | sim | 14 | 0 | saude_producao, saude_rede | publica |
| petropolis-rj | sim | sim | sim | 0 | 0 | saude_producao, saude_rede | publica |
| rio-de-janeiro-rj | sim | sim | sim | 0 | 0 | pncp, saude_producao, saude_rede, tce_estadual | publica |
| sao-goncalo-rj | sim | sim | sim | 3 | 0 | saude_producao, saude_rede | publica |
| sao-joao-de-meriti-rj | sim | sim | sim | 10 | 0 | saude_producao, saude_rede | publica |
| volta-redonda-rj | sim | sim | sim | 7 | 0 | saude_producao, saude_rede | publica |

## Veredito e motivos

- **belford-roxo-rj**: publica_por_excecao (vias do SIOPS divergem em 1 ano(s) recente(s): só passa com a nota de divergência exibida (exceção registrada); RGF fora do prazo na fonte: a tela explica o motivo e a cidade segue com as outras fontes fiscais no prazo). Exceção registrada: SIOPS 3.1 de 2025 diverge entre as vias (consulta por ano 124,08% e TABNET 137,57%, 13,49 pp, limiar de 10 pp); os dois valores acima de 100% são suspeitos de erro da fonte; mínimo de 15% em saúde cumprido por qualquer das vias e nota de divergência exibida na tela. Aprovada pelo Julio
- **cabo-frio-rj**: publica
- **campos-dos-goytacazes-rj**: publica
- **duque-de-caxias-rj**: publica
- **itaborai-rj**: publica
- **macae-rj**: publica
- **mage-rj**: publica
- **niteroi-rj**: publica_por_excecao (vias do SIOPS divergem em 1 ano(s) recente(s): só passa com a nota de divergência exibida (exceção registrada)). Exceção registrada: SIOPS 3.1 de 2025 diverge entre as vias (consulta por ano 39,87% e TABNET 54,95%, 15,08 pp, limiar de 10 pp); mínimo de 15% em saúde cumprido por qualquer das vias (39,87% em 2025) e nota de divergência exibida na tela. Aprovada pelo Julio
- **nova-iguacu-rj**: publica
- **petropolis-rj**: publica
- **rio-de-janeiro-rj**: publica
- **sao-goncalo-rj**: publica
- **sao-joao-de-meriti-rj**: publica
- **volta-redonda-rj**: publica

## Observações aprovadas (não bloqueiam)

- **rio-de-janeiro-rj**: `tce_estadual` sem nenhum contrato no TCE estadual (a base não traz a cidade, ou a extração falhou). A tela mostra a lacuna `tce_estadual_sem_registros`. Observação aprovada, não bloqueia: a fonte não entra na régua.

## Períodos marcados dado_a_conferir

| cidade | domínio | ano | período | classificação | motivo | nota da classificação |
|---|---|---|---|---|---|---|
| belford-roxo-rj | divida | 2021 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa | Campo do limite da dívida no Siconfi traz 120 (o percentual legal) em vez do valor em reais; o percentual da dívida calculado (24,60% da RCL de 800,2 mi) coincide com o informado no Siconfi (24,60%) |
| belford-roxo-rj | divida | 2021 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa | Campo do limite da dívida no Siconfi traz 120 (o percentual legal) em vez do valor em reais; o percentual da dívida calculado (5,14% da RCL de 1.072,1 mi) coincide com o informado no Siconfi (5,14%) |
| belford-roxo-rj | divida | 2022 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa | Campo do limite da dívida no Siconfi traz 120 (o percentual legal) em vez do valor em reais; o percentual da dívida calculado (0,66% da RCL de 1.061,5 mi) coincide com o informado no Siconfi (0,66%) |
| belford-roxo-rj | divida | 2022 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa | Campo do limite da dívida no Siconfi traz 120 (o percentual legal) em vez do valor em reais; o percentual da dívida calculado (29,24% da RCL de 1.055,4 mi) coincide com o informado no Siconfi (29,24%) |
| belford-roxo-rj | divida | 2023 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa | Campo do limite da dívida no Siconfi traz 120 (o percentual legal) em vez do valor em reais; o percentual da dívida calculado (25,76% da RCL de 1.024,3 mi) coincide com o informado no Siconfi (25,76%) |
| belford-roxo-rj | divida | 2023 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa | Campo do limite da dívida no Siconfi traz 120 (o percentual legal) em vez do valor em reais; o percentual da dívida calculado (22,04% da RCL de 1.052,3 mi) coincide com o informado no Siconfi (22,04%) |
| belford-roxo-rj | divida | 2023 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa | Campo do limite da dívida no Siconfi traz 120 (o percentual legal) em vez do valor em reais; o percentual da dívida calculado (42,44% da RCL de 1.109,3 mi) coincide com o informado no Siconfi (42,44%) |
| belford-roxo-rj | divida | 2024 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa | Campo do limite da dívida no Siconfi traz 120 (o percentual legal) em vez do valor em reais; o percentual da dívida calculado (40,40% da RCL de 1.244,3 mi) coincide com o informado no Siconfi (40,40%) |
| belford-roxo-rj | divida | 2024 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa | Campo do limite da dívida no Siconfi traz 120 (o percentual legal) em vez do valor em reais; o percentual da dívida calculado (21,45% da RCL de 1.397,7 mi) coincide com o informado no Siconfi (21,45%) |
| belford-roxo-rj | divida | 2024 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa | Campo do limite da dívida no Siconfi traz 120 (o percentual legal) em vez do valor em reais; o percentual da dívida calculado (47,10% da RCL de 1.560,9 mi) coincide com o informado no Siconfi (47,10%) |
| belford-roxo-rj | divida | 2025 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa | Campo do limite da dívida no Siconfi traz 120 (o percentual legal) em vez do valor em reais; o percentual da dívida calculado (17,98% da RCL de 1.565,5 mi) coincide com o informado no Siconfi (17,98%) |
| belford-roxo-rj | divida | 2025 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa | Campo do limite da dívida no Siconfi traz 120 (o percentual legal) em vez do valor em reais; o percentual da dívida calculado (33,40% da RCL de 1.431,5 mi) coincide com o informado no Siconfi (33,40%) |
| belford-roxo-rj | divida | 2025 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa | Campo do limite da dívida no Siconfi traz 120 (o percentual legal) em vez do valor em reais; o percentual da dívida calculado (43,77% da RCL de 1.331,0 mi) coincide com o informado no Siconfi (43,77%) |
| belford-roxo-rj | divida | 2026 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa | Campo do limite da dívida no Siconfi traz 120 (o percentual legal) em vez do valor em reais; o percentual da dívida calculado (34,34% da RCL de 1.370,2 mi) coincide com o informado no Siconfi (34,34%) |
| cabo-frio-rj | divida | 2023 | quadrimestral 2 | sem_classificacao | limite_siconfi_destoa | - |
| cabo-frio-rj | divida | 2023 | quadrimestral 3 | sem_classificacao | limite_siconfi_destoa | - |
| campos-dos-goytacazes-rj | divida | 2021 | quadrimestral 1 | sem_classificacao | receita_ausente | - |
| duque-de-caxias-rj | divida | 2021 | quadrimestral 1 | sem_classificacao | limite_siconfi_destoa | - |
| duque-de-caxias-rj | divida | 2021 | quadrimestral 2 | sem_classificacao | limite_siconfi_destoa | - |
| duque-de-caxias-rj | divida | 2021 | quadrimestral 3 | sem_classificacao | limite_siconfi_destoa | - |
| duque-de-caxias-rj | divida | 2022 | quadrimestral 2 | sem_classificacao | limite_siconfi_destoa | - |
| duque-de-caxias-rj | divida | 2022 | quadrimestral 3 | sem_classificacao | limite_siconfi_destoa | - |
| duque-de-caxias-rj | divida | 2023 | quadrimestral 1 | sem_classificacao | limite_siconfi_destoa | - |
| duque-de-caxias-rj | divida | 2023 | quadrimestral 2 | sem_classificacao | limite_siconfi_destoa | - |
| duque-de-caxias-rj | divida | 2023 | quadrimestral 3 | sem_classificacao | limite_siconfi_destoa | - |
| mage-rj | divida | 2021 | quadrimestral 3 | variacao_real | receita_destoa_dos_vizinhos | RCL de 901,9 mi entre a do período anterior (584,5 mi) e a do posterior comparável (1.262,0 mi), em tendência de alta; despesa de pessoal de 379,2 mi estável e 42,05% da RCL coerente com a série. Confirmar |
| mage-rj | divida | 2022 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | RCL do período (169,0 mi) muito abaixo da dos períodos vizinhos (cerca de 1.100 a 1.260 mi), com despesa de pessoal de 344,7 mi dando 203,95% da RCL (impossível); receita lançada parcial no Siconfi |
| mage-rj | divida | 2026 | quadrimestral 2 | erro_da_fonte | receita_destoa_dos_vizinhos | RCL do período (188,2 mi) muito abaixo da dos períodos vizinhos (cerca de 1.100 a 1.260 mi), com despesa de pessoal de 732,9 mi dando 389,44% da RCL (impossível); receita lançada parcial no Siconfi |
| mage-rj | pessoal | 2021 | quadrimestral 3 | variacao_real | receita_destoa_dos_vizinhos | RCL de 901,9 mi entre a do período anterior (584,5 mi) e a do posterior comparável (1.262,0 mi), em tendência de alta; despesa de pessoal de 379,2 mi estável e 42,05% da RCL coerente com a série. Confirmar |
| mage-rj | pessoal | 2022 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos | RCL do período (169,0 mi) muito abaixo da dos períodos vizinhos (cerca de 1.100 a 1.260 mi), com despesa de pessoal de 344,7 mi dando 203,95% da RCL (impossível); receita lançada parcial no Siconfi |
| mage-rj | pessoal | 2026 | quadrimestral 2 | erro_da_fonte | receita_destoa_dos_vizinhos | RCL do período (188,2 mi) muito abaixo da dos períodos vizinhos (cerca de 1.100 a 1.260 mi), com despesa de pessoal de 732,9 mi dando 389,44% da RCL (impossível); receita lançada parcial no Siconfi |
| nova-iguacu-rj | divida | 2021 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa | Campo do limite da dívida no Siconfi traz 120 (o percentual legal) em vez do valor em reais; o percentual da dívida calculado (31,36% da RCL de 1.685,0 mi) coincide com o informado no Siconfi (31,36%) |
| nova-iguacu-rj | divida | 2021 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa | Campo do limite da dívida no Siconfi traz 120 (o percentual legal) em vez do valor em reais; o percentual da dívida calculado (10,14% da RCL de 2.024,6 mi) coincide com o informado no Siconfi (10,14%) |
| nova-iguacu-rj | divida | 2021 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa | Campo do limite da dívida no Siconfi traz 120 (o percentual legal) em vez do valor em reais; o percentual da dívida calculado (9,12% da RCL de 2.150,6 mi) coincide com o informado no Siconfi (9,12%) |
| nova-iguacu-rj | divida | 2022 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa | Campo do limite da dívida no Siconfi traz 120 (o percentual legal) em vez do valor em reais; o percentual da dívida calculado (4,48% da RCL de 2.240,3 mi) coincide com o informado no Siconfi (4,48%) |
| nova-iguacu-rj | divida | 2022 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa | Campo do limite da dívida no Siconfi traz 120 (o percentual legal) em vez do valor em reais; o percentual da dívida calculado (14,93% da RCL de 2.003,2 mi) coincide com o informado no Siconfi (14,93%) |
| nova-iguacu-rj | divida | 2022 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa | Campo do limite da dívida no Siconfi traz 120 (o percentual legal) em vez do valor em reais; o percentual da dívida calculado (22,22% da RCL de 2.042,3 mi) coincide com o informado no Siconfi (22,22%) |
| nova-iguacu-rj | divida | 2023 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa | Campo do limite da dívida no Siconfi traz 120 (o percentual legal) em vez do valor em reais; o percentual da dívida calculado (16,72% da RCL de 2.210,4 mi) coincide com o informado no Siconfi (16,72%) |
| nova-iguacu-rj | divida | 2023 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa | Campo do limite da dívida no Siconfi traz 120 (o percentual legal) em vez do valor em reais; o percentual da dívida calculado (27,63% da RCL de 2.205,6 mi) coincide com o informado no Siconfi (27,63%) |
| nova-iguacu-rj | divida | 2023 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa | Campo do limite da dívida no Siconfi traz 120 (o percentual legal) em vez do valor em reais; o percentual da dívida calculado (37,37% da RCL de 2.212,2 mi) coincide com o informado no Siconfi (37,37%) |
| nova-iguacu-rj | divida | 2024 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa | Campo do limite da dívida no Siconfi traz 120 (o percentual legal) em vez do valor em reais; o percentual da dívida calculado (44,58% da RCL de 2.410,8 mi) coincide com o informado no Siconfi (44,58%) |
| nova-iguacu-rj | divida | 2025 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa | Campo do limite da dívida no Siconfi traz 120 (o percentual legal) em vez do valor em reais; o percentual da dívida calculado (43,06% da RCL de 2.424,7 mi) coincide com o informado no Siconfi (43,06%) |
| nova-iguacu-rj | divida | 2025 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa | Campo do limite da dívida no Siconfi traz 22,00 (não é um valor em reais) em vez do limite em reais; o percentual da dívida calculado (44,90% da RCL de 2.451,3 mi) coincide com o informado no Siconfi (44,90%) |
| nova-iguacu-rj | divida | 2026 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa | Campo do limite da dívida no Siconfi traz 120 (o percentual legal) em vez do valor em reais; o percentual da dívida calculado (42,57% da RCL de 2.546,6 mi) coincide com o informado no Siconfi (42,57%) |
| nova-iguacu-rj | divida | 2026 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa | Campo do limite da dívida no Siconfi traz 120 (o percentual legal) em vez do valor em reais; o percentual da dívida calculado (51,26% da RCL de 2.622,2 mi) coincide com o informado no Siconfi (51,26%) |
| sao-goncalo-rj | divida | 2021 | quadrimestral 1 | sem_classificacao | limite_siconfi_destoa | - |
| sao-goncalo-rj | divida | 2021 | quadrimestral 2 | sem_classificacao | limite_siconfi_destoa | - |
| sao-goncalo-rj | divida | 2024 | quadrimestral 1 | sem_classificacao | limite_siconfi_destoa | - |
| sao-joao-de-meriti-rj | divida | 2021 | quadrimestral 1 | sem_classificacao | limite_siconfi_destoa | - |
| sao-joao-de-meriti-rj | divida | 2021 | quadrimestral 2 | sem_classificacao | limite_siconfi_destoa | - |
| sao-joao-de-meriti-rj | divida | 2021 | quadrimestral 3 | sem_classificacao | limite_siconfi_destoa | - |
| sao-joao-de-meriti-rj | divida | 2022 | quadrimestral 1 | sem_classificacao | limite_siconfi_destoa | - |
| sao-joao-de-meriti-rj | divida | 2022 | quadrimestral 2 | sem_classificacao | limite_siconfi_destoa | - |
| sao-joao-de-meriti-rj | divida | 2022 | quadrimestral 3 | sem_classificacao | limite_siconfi_destoa | - |
| sao-joao-de-meriti-rj | divida | 2023 | quadrimestral 1 | sem_classificacao | limite_siconfi_destoa | - |
| sao-joao-de-meriti-rj | divida | 2023 | quadrimestral 2 | sem_classificacao | limite_siconfi_destoa | - |
| sao-joao-de-meriti-rj | divida | 2023 | quadrimestral 3 | sem_classificacao | limite_siconfi_destoa | - |
| sao-joao-de-meriti-rj | divida | 2024 | quadrimestral 2 | sem_classificacao | limite_siconfi_destoa | - |
| volta-redonda-rj | divida | 2022 | quadrimestral 1 | sem_classificacao | limite_siconfi_destoa | - |
| volta-redonda-rj | divida | 2022 | quadrimestral 2 | sem_classificacao | limite_siconfi_destoa | - |
| volta-redonda-rj | divida | 2022 | quadrimestral 3 | sem_classificacao | limite_siconfi_destoa | - |
| volta-redonda-rj | divida | 2023 | quadrimestral 1 | sem_classificacao | limite_siconfi_destoa | - |
| volta-redonda-rj | divida | 2023 | quadrimestral 2 | sem_classificacao | limite_siconfi_destoa | - |
| volta-redonda-rj | divida | 2023 | quadrimestral 3 | sem_classificacao | limite_siconfi_destoa | - |
| volta-redonda-rj | divida | 2024 | quadrimestral 1 | sem_classificacao | limite_siconfi_destoa | - |

## Períodos ocultos por ano anterior

Não bloqueiam a cidade. A tela não mostra o número destes períodos, qualquer que seja a classificação, e explica o motivo. Ordem: sem classificação ou `indeterminado`, `erro_da_fonte`, `variacao_real`.

| cidade | fonte | ano | período | classificação | motivo |
|---|---|---|---|---|---|
| cabo-frio-rj | RGF divida | 2023 | quadrimestral 2 | sem_classificacao | limite_siconfi_destoa |
| cabo-frio-rj | RGF divida | 2023 | quadrimestral 3 | sem_classificacao | limite_siconfi_destoa |
| campos-dos-goytacazes-rj | RGF divida | 2021 | quadrimestral 1 | sem_classificacao | receita_ausente |
| duque-de-caxias-rj | RGF divida | 2021 | quadrimestral 1 | sem_classificacao | limite_siconfi_destoa |
| duque-de-caxias-rj | RGF divida | 2021 | quadrimestral 2 | sem_classificacao | limite_siconfi_destoa |
| duque-de-caxias-rj | RGF divida | 2021 | quadrimestral 3 | sem_classificacao | limite_siconfi_destoa |
| duque-de-caxias-rj | RGF divida | 2022 | quadrimestral 2 | sem_classificacao | limite_siconfi_destoa |
| duque-de-caxias-rj | RGF divida | 2022 | quadrimestral 3 | sem_classificacao | limite_siconfi_destoa |
| duque-de-caxias-rj | RGF divida | 2023 | quadrimestral 1 | sem_classificacao | limite_siconfi_destoa |
| duque-de-caxias-rj | RGF divida | 2023 | quadrimestral 2 | sem_classificacao | limite_siconfi_destoa |
| duque-de-caxias-rj | RGF divida | 2023 | quadrimestral 3 | sem_classificacao | limite_siconfi_destoa |
| sao-goncalo-rj | RGF divida | 2021 | quadrimestral 1 | sem_classificacao | limite_siconfi_destoa |
| sao-goncalo-rj | RGF divida | 2021 | quadrimestral 2 | sem_classificacao | limite_siconfi_destoa |
| sao-goncalo-rj | RGF divida | 2024 | quadrimestral 1 | sem_classificacao | limite_siconfi_destoa |
| sao-joao-de-meriti-rj | RGF divida | 2021 | quadrimestral 1 | sem_classificacao | limite_siconfi_destoa |
| sao-joao-de-meriti-rj | RGF divida | 2021 | quadrimestral 2 | sem_classificacao | limite_siconfi_destoa |
| sao-joao-de-meriti-rj | RGF divida | 2021 | quadrimestral 3 | sem_classificacao | limite_siconfi_destoa |
| sao-joao-de-meriti-rj | RGF divida | 2022 | quadrimestral 1 | sem_classificacao | limite_siconfi_destoa |
| sao-joao-de-meriti-rj | RGF divida | 2022 | quadrimestral 2 | sem_classificacao | limite_siconfi_destoa |
| sao-joao-de-meriti-rj | RGF divida | 2022 | quadrimestral 3 | sem_classificacao | limite_siconfi_destoa |
| sao-joao-de-meriti-rj | RGF divida | 2023 | quadrimestral 1 | sem_classificacao | limite_siconfi_destoa |
| sao-joao-de-meriti-rj | RGF divida | 2023 | quadrimestral 2 | sem_classificacao | limite_siconfi_destoa |
| sao-joao-de-meriti-rj | RGF divida | 2023 | quadrimestral 3 | sem_classificacao | limite_siconfi_destoa |
| sao-joao-de-meriti-rj | RGF divida | 2024 | quadrimestral 2 | sem_classificacao | limite_siconfi_destoa |
| volta-redonda-rj | RGF divida | 2022 | quadrimestral 1 | sem_classificacao | limite_siconfi_destoa |
| volta-redonda-rj | RGF divida | 2022 | quadrimestral 2 | sem_classificacao | limite_siconfi_destoa |
| volta-redonda-rj | RGF divida | 2022 | quadrimestral 3 | sem_classificacao | limite_siconfi_destoa |
| volta-redonda-rj | RGF divida | 2023 | quadrimestral 1 | sem_classificacao | limite_siconfi_destoa |
| volta-redonda-rj | RGF divida | 2023 | quadrimestral 2 | sem_classificacao | limite_siconfi_destoa |
| volta-redonda-rj | RGF divida | 2023 | quadrimestral 3 | sem_classificacao | limite_siconfi_destoa |
| volta-redonda-rj | RGF divida | 2024 | quadrimestral 1 | sem_classificacao | limite_siconfi_destoa |
| belford-roxo-rj | RGF divida | 2021 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa |
| belford-roxo-rj | RGF divida | 2021 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa |
| belford-roxo-rj | RGF divida | 2022 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa |
| belford-roxo-rj | RGF divida | 2022 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa |
| belford-roxo-rj | RGF divida | 2023 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa |
| belford-roxo-rj | RGF divida | 2023 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa |
| belford-roxo-rj | RGF divida | 2023 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa |
| belford-roxo-rj | RGF divida | 2024 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa |
| belford-roxo-rj | RGF divida | 2024 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa |
| belford-roxo-rj | RGF divida | 2024 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa |
| mage-rj | RGF divida | 2022 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos |
| mage-rj | RGF pessoal | 2022 | quadrimestral 1 | erro_da_fonte | receita_destoa_dos_vizinhos |
| nova-iguacu-rj | RGF divida | 2021 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa |
| nova-iguacu-rj | RGF divida | 2021 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa |
| nova-iguacu-rj | RGF divida | 2021 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa |
| nova-iguacu-rj | RGF divida | 2022 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa |
| nova-iguacu-rj | RGF divida | 2022 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa |
| nova-iguacu-rj | RGF divida | 2022 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa |
| nova-iguacu-rj | RGF divida | 2023 | quadrimestral 1 | erro_da_fonte | limite_siconfi_destoa |
| nova-iguacu-rj | RGF divida | 2023 | quadrimestral 2 | erro_da_fonte | limite_siconfi_destoa |
| nova-iguacu-rj | RGF divida | 2023 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa |
| nova-iguacu-rj | RGF divida | 2024 | quadrimestral 3 | erro_da_fonte | limite_siconfi_destoa |
| mage-rj | RGF divida | 2021 | quadrimestral 3 | variacao_real | receita_destoa_dos_vizinhos |
| mage-rj | RGF pessoal | 2021 | quadrimestral 3 | variacao_real | receita_destoa_dos_vizinhos |

## Rodada por cidade e fonte

| cidade | emendas_federais | farmacia_sus | obrasgov | pncp | saude_datasus | siconfi_msc | siconfi_rgf | siope | siops | tce_estadual |
|---|---|---|---|---|---|---|---|---|---|---|
| belford-roxo-rj | ok (353 linhas, 3 s) | no_data (0 linhas, 13 s) | ok (3264 linhas, 130 s) | ok (83 linhas, 157 s) | failed (- linhas, 2069 s) | no_data (0 linhas, 92 s) | ok (4215 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 634 s) | ok (3264 linhas, 9 s) |
| cabo-frio-rj | ok (192 linhas, 3 s) | no_data (0 linhas, 24 s) | ok (196 linhas, 68 s) | ok (189 linhas, 243 s) | - | ok (505879 linhas, 470 s) | ok (4462 linhas, 24 s) | failed (0 linhas, 6 s) | ok (48 linhas, 967 s) | ok (5632 linhas, 9 s) |
| campos-dos-goytacazes-rj | ok (629 linhas, 3 s) | no_data (0 linhas, 43 s) | ok (697 linhas, 312 s) | ok (91 linhas, 268 s) | - | ok (15798 linhas, 109 s) | ok (4324 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 904 s) | ok (9384 linhas, 10 s) |
| duque-de-caxias-rj | ok (866 linhas, 3 s) | no_data (0 linhas, 36 s) | ok (681 linhas, 317 s) | ok (130 linhas, 264 s) | - | ok (14803 linhas, 111 s) | ok (4435 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 904 s) | ok (12670 linhas, 11 s) |
| itaborai-rj | ok (328 linhas, 3 s) | ok (685 linhas, 16 s) | no_data (0 linhas, 195 s) | ok (269487 linhas, 233 s) | failed (- linhas, 2069 s) | ok (380884 linhas, 309 s) | ok (4275 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 634 s) | ok (4087 linhas, 10 s) |
| macae-rj | ok (96 linhas, 3 s) | ok (1462 linhas, 49 s) | ok (286 linhas, 72 s) | ok (948 linhas, 400 s) | - | ok (16508 linhas, 115 s) | ok (4232 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 967 s) | ok (6519 linhas, 125 s) |
| mage-rj | ok (146 linhas, 3 s) | no_data (0 linhas, 12 s) | ok (8911 linhas, 126 s) | ok (23303 linhas, 258 s) | failed (- linhas, 2069 s) | ok (23303 linhas, 107 s) | no_data (0 linhas, 23 s) | ok (36 linhas, 6 s) | ok (48 linhas, 634 s) | no_data (0 linhas, 7 s) |
| niteroi-rj | ok (1087 linhas, 3 s) | ok (19214 linhas, 72 s) | ok (535 linhas, 204 s) | ok (436 linhas, 1031 s) | - | ok (30548 linhas, 126 s) | ok (4888 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 904 s) | ok (8314 linhas, 10 s) |
| nova-iguacu-rj | ok (533 linhas, 3 s) | no_data (0 linhas, 44 s) | no_data (0 linhas, 183 s) | ok (12792 linhas, 212 s) | failed (- linhas, 2069 s) | ok (12792 linhas, 102 s) | ok (4662 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 634 s) | ok (3482 linhas, 9 s) |
| petropolis-rj | ok (331 linhas, 3 s) | ok (1425 linhas, 241 s) | ok (487 linhas, 208 s) | ok (401 linhas, 309 s) | - | ok (82758 linhas, 215 s) | ok (4632 linhas, 25 s) | ok (30 linhas, 6 s) | ok (48 linhas, 967 s) | ok (3619 linhas, 8 s) |
| rio-de-janeiro-rj | ok (11220 linhas, 5 s) | ok (3 linhas, 52 s) | ok (8193 linhas, 3598 s) | failed (0 linhas, 7964 s) | - | ok (25795 linhas, 121 s) | ok (5257 linhas, 25 s) | ok (36 linhas, 6 s) | ok (48 linhas, 1306 s) | failed (0 linhas, 7 s) |
| sao-goncalo-rj | ok (605 linhas, 3 s) | no_data (0 linhas, 80 s) | ok (554 linhas, 240 s) | ok (53 linhas, 267 s) | - | ok (14364 linhas, 124 s) | ok (4428 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 967 s) | ok (3273 linhas, 8 s) |
| sao-joao-de-meriti-rj | ok (468 linhas, 4 s) | no_data (0 linhas, 14 s) | ok (20821 linhas, 135 s) | ok (26823 linhas, 174 s) | failed (- linhas, 2069 s) | ok (26823 linhas, 113 s) | no_data (0 linhas, 25 s) | no_data (0 linhas, 6 s) | ok (48 linhas, 634 s) | ok (661 linhas, 7 s) |
| volta-redonda-rj | ok (444 linhas, 3 s) | ok (9413 linhas, 39 s) | ok (330 linhas, 141 s) | ok (488 linhas, 475 s) | - | ok (9384 linhas, 107 s) | ok (4699 linhas, 24 s) | ok (36 linhas, 6 s) | ok (48 linhas, 904 s) | ok (7670 linhas, 10 s) |

## Reconferência da RCL

A preencher com o contador-publico: falso positivo da regra de sanidade vira achado; o corte de 30% só reabre pela regra definida na rodada anterior.

## Limitações aceitas

- A régua pode ter falso negativo (ex.: pessoal a 88,5% em um período que a regra de vizinhos não marca).
- Quando as duas vias do SIOPS divergem acima do limiar em ano recente, a cidade só passa com a nota de divergência já exibida na tela; em ano anterior, a tela oculta o indicador do ano e a cidade não é bloqueada.
- O SIOPE entra como indicador desejável, não como piso.
- O corte de população é parâmetro de volume do portal, sem base legal; a população do Censo não é a do art. 63 da LRF.
