# Spike: escala do cabeçalho do PNCP para o RJ (92) e MG (853) (2026-11-24)

Medição de leitura em 2026-11-24, sem alterar extrator e sem gravar no banco. Rede: `pncp.gov.br/api/consulta/v1/contratacoes/publicacao` (user agent do extrator, janelas de 365 dias, 9 modalidades com compra: 1, 4, 5, 6, 7, 8, 9, 10, 12, 50 por página) e `dadosabertos.compras.gov.br`. Scripts e respostas completas ficaram fora do repositório.

## Resposta curta

1. **A hipótese de paralelismo não se sustentou.** Com 4 requisições em voo e partidas espaçadas de 1 s, a consulta do PNCP devolveu **429 quatro vezes em 12 requisições (41 s)**, sem `Retry-After`; parei no primeiro 429 repetido, como combinado. N=7 e o teste de 2 req/s não foram feitos. O baseline serial (N=1) não deu 429 nas 56 requisições dos dois baselines. Conclusão medida: concorrência 4 não é segura; N=2 não foi testado (NÃO MEDIDO).
2. **O tempo serial é dominado pela latência e ela varia muito:** Varre-Sai 163 s (28 requisições, média 5,8 s), Aperibé **1.174 s** (28 requisições, média 7,6 s, máximo 41,6 s, 2 erros de tempo esgotado de 90 s). O número da cidade pequena não é estável.
3. **A fonte em massa existente (Compras.gov.br) não serve:** é um espelho parcial do PNCP (5 cidades do RJ: 328 compras contra 1.041 no PNCP; Varre-Sai e Aperibé com 0).
4. **A melhor via de escala medida é o filtro por `uf` da própria consulta do PNCP** (sem filtro de município), útil para o MG; para o RJ a consulta por município é um pouco mais barata (B2).

## Teste A: concorrência controlada (varre-sai-rj, aperibe-rj, 2024 em diante)

| Cidade | N em voo | Limite | Requisições | Tempo | Latência média / máxima | 429 | Erros | Compras | Idêntico ao serial |
|---|---|---|---|---|---|---|---|---|---|
| varre-sai | 1 | 1 req/s | 28 | 163 s | 5,8 s / 14,3 s | 0 | 0 | 360 | sim (mesmo conjunto da medição anterior, diferença 0) |
| varre-sai | 4 | 1 req/s | 12 | 41 s (abortado) | 1,1 s / 4,3 s | **4** (sem `Retry-After`) | 0 | 57 (parcial) | não aplicável |
| aperibe | 1 | 1 req/s | 28 | 1.174 s | 7,6 s / 41,6 s | 0 | 2 | 140 | sim (mesmo conjunto, diferença 0) |
| varre-sai e aperibe | 7 | 1 req/s | NÃO EXECUTADO | | | | | | |
| qualquer | 2 | 1 req/s | NÃO EXECUTADO | | | | | | |

- 28 requisições = 9 modalidades x 3 janelas (2024, 2025, 2026 até hoje) + 1 página extra.
- As respostas 429 voltaram rápido (latência média de 1,1 s no N=4 por isso). O limite parece ser sobre requisições simultâneas ou taxa média numa janela curta; não distingui. Não repeti depois da recusa.

### Extrapolação (NÃO MEDIDO em escala)

Base: 8,4 s por requisição (média das 349 requisições da coleta de 8 cidades de hoje, 13 modalidades, 2024+); o serial das duas cidades acima deu 5,8 s e 7,6 s. Uma requisição por vez, 1 s de intervalo.

| Cenário | Requisições por cidade | Por cidade | RJ (92) | MG (853) |
|---|---|---|---|---|
| 2024+, 9 modalidades, 3 janelas | ~28 a 30 | ~4 min (varia de 2,7 a 19,6 min nas duas medidas) | ~6,4 h | ~60 h |
| Primeira carga de 12 meses (1 janela, 9 modalidades) | ~10 | ~1,4 min | ~2,1 h | ~20 h |
| Rodada incremental por `atualizacao`, 30 dias, 9 modalidades | ~9 a 10 | ~1,3 min | ~2,0 h | ~19 h |

`consulta/v1/contratacoes/atualizacao` tem os mesmos parâmetros da de publicação (modalidade obrigatória, 365 dias no máximo, 50 por página); só confirmei o esquema no documento oficial da API, não medi o custo. O incremental por cidade custa quase o mesmo que a primeira carga de 12 meses, porque a latência vem das ~9 consultas base e não do volume.

## Teste B: via em massa

### B1. API de consulta do PNCP (`pncp.gov.br/api/consulta`, documento oficial `v3/api-docs`)
- Endpoints de contratação: `publicacao`, `atualizacao`, `proposta`; também contratos e atas. Todos paginados, **50 por página** (100 e 200 deram 400 na medição anterior).
- `publicacao` e `atualizacao` pedem `codigoModalidadeContratacao` (obrigatório) e aceitam `uf`, `codigoMunicipioIbge`, `cnpj` (opcionais). **`uf` sem município funciona** e devolve o estado inteiro.
- Janela máxima 365 dias. Campos: o cabeçalho completo (processo, modalidade, objeto, datas, valores estimado e homologado, situação, órgão/CNPJ, link de origem), como já usamos.
- Taxa: ver Teste A (429 com 4 em voo).

### B2. Volume por estado, últimos 365 dias (2025-11-25 a 2026-11-24), por modalidade (medido, 1 requisição por modalidade)

| UF | Modalidades 4 / 6 / 8 / 9 (concorrência, pregão eletrônico, dispensa, inexigibilidade) | Total das 13 modalidades | Páginas de 50 | Latência média das 13 sondagens |
|---|---|---|---|---|
| RJ | 1.397 / 14.910 / 26.795 / 14.075 | 58.067 | ~1.168 | 8,2 s |
| MG | 7.074 / 49.469 / 51.823 / 24.275 | 139.515 | ~2.796 | 12,8 s |

Páginas = soma de `totalPaginas` das 13 consultas. Tempo serial para o estado inteiro, 12 meses: RJ ~1.168 x 8,2 s = **2,7 h**; MG ~2.796 x 12,8 s = **9,9 h** (6,5 h a 8,4 s). Para 2024+ (~2,9 anos), linear: RJ ~7,8 h e MG ~29 h (NÃO MEDIDO; só extrapolei o volume de 12 meses). Incremental por `atualizacao` no estado, 30 dias: RJ ~110 requisições (~15 min) e MG ~250 (~53 min), NÃO MEDIDO (o volume por atualização pode superar o por publicação).

Comparação, 12 meses: **MG pelo estado (~9,9 h) é mais barato que MG por município (~20 h)**, e traz também os municípios que ainda não cadastramos; **RJ por município (~2,1 h) é mais barato que o estado (~2,7 h)** e não puxa a capital. Não decompus quanto do estado é a capital (NÃO MEDIDO por município).

### B3. Compras.gov.br (`dadosabertos.compras.gov.br`, módulo contratações, `1_consultarContratacoes_PNCP_14133`)
- Filtros: `unidadeOrgaoUfSigla`, `unidadeOrgaoCodigoIbge`, `orgaoEntidadeCnpj`, `dataPublicacaoPncpInicial/Final` (obrigatório, máximo 365 dias), `codigoModalidade` (obrigatório; **o código do Compras não é o do PNCP**: 6 = dispensa no Compras e 8 no PNCP), `objetoCompra`, `dataAualizacaoPncp`.
- Página: mínimo 10, **máximo 500**. Medi ~3 s por página de 500 (RJ: 1,1 MB) a ~24 s em consulta mais pesada. Mesmos campos do cabeçalho (processo, objeto, valor estimado e homologado, situação, datas, órgão, CNPJ, município e IBGE); link de origem não conferi.
- **Cobertura parcial, medida (últimos 365 dias, todos os códigos de modalidade 1 a 14):**

| Cidade | Compras.gov.br | PNCP (consulta) |
|---|---|---|
| varre-sai | 0 | 136 |
| aperibe | 0 | 46 |
| itaperuna | 2 | 345 |
| itaocara | 10 | 192 |
| bom-jesus-do-itabapoana | 316 | 322 |
| **Total** | **328** | **1.041** |

Bom Jesus tem quase tudo; as outras quatro quase nada. O espelho parece incluir só órgãos que publicam por certos sistemas; o critério NÃO FOI VERIFICADO. Os arquivos CSV (`comprasGOV-diario|mensal|anual-VW_FT_PNCP_COMPRA-latest.csv`, atualização diária, mensal e anual, com anos anteriores a 2025 em pasta separada) são, segundo o manual oficial, a mesma tabela da API, então têm a mesma lacuna; **não baixei nenhum arquivo**. Conjunto no `dados.gov.br`: "Compras Públicas do Governo Federal", o título já diz federal.
- Taxa: nenhuma recusa nas ~100 requisições feitas; limite NÃO VERIFICADO.

### B4. Outras vias
- **Painel PNCP em Números, "Exportar Dados"** (`gov.br/pncp`): é um painel Qlik; existe, mas não confirmei formato, limite nem se traz o cabeçalho. NÃO VERIFICADO.
- **Arquivos periódicos do PNCP por ano ou UF:** não encontrei página oficial de download em massa; relatório da Transparência Brasil cita a falta de download em massa como barreira (pode estar desatualizado). NÃO VERIFICADO.
- **Espelho do Tesouro, CGU ou TCU com as contratações do PNCP em lote:** não achei. NÃO VERIFICADO (busca superficial).

## Recomendação

**(i) cabeçalho pela consulta, uma requisição por vez, com fila e retomada; não paralelo.** Nenhuma fonte em massa serve hoje.
- **RJ (92):** consulta por município, serial, 1 janela de 365 dias na primeira carga (~2,1 h para as 92, NÃO MEDIDO em escala) e depois `atualizacao` por município (~2 h por rodada completa; o custo é quase fixo por cidade, então só vale rodar semanal ou escalonar cidades por dia). Esperar picos de latência: Aperibé levou 1.174 s para o que Varre-Sai fez em 163 s.
- **MG (853):** o filtro por `uf` é mais barato (~9,9 h para 12 meses contra ~20 h por município) e não depende do cadastro de cidades; vale pela carga inicial. Incremental por UF (~1 h por 30 dias, NÃO MEDIDO).
- **(iii) sob demanda como complemento:** o cidadão abre a cidade ainda sem cabeçalho e dispara a leitura em segundo plano (~1 a 2 min, 10 requisições), mostrando "carregando" e depois a lista; aproveita a fila serial.
- **(ii) fonte em massa:** descartar por ora (Compras.gov.br cobre ~32% nas 5 cidades medidas e 0% em duas); só reavaliar se o Julio confirmar com o órgão o critério de inclusão.
- **(iv) só link** fica como o fallback para cidade ainda não carregada.

Riscos: (1) o limite de taxa do PNCP não é documentado e já recusou 4 em voo e requisição isolada em outra medição; qualquer ganho de paralelismo precisa de N=2 medido antes. (2) Latência de 5 a 40 s por requisição muda a estimativa de uma ordem de grandeza. (3) Tempo de MG por UF assume 12,8 s por requisição (média das sondagens), que foi maior que no RJ. (4) A janela de 365 dias obriga a várias janelas na carga histórica.

## Limites desta medição
- Teste A parou no N=4 por 429; N=7 e 2 req/s não foram executados.
- Aperibé foi medida só serial (N=1); Varre-Sai serial e N=4.
- Estimativas de 92 e 853 cidades, incremental e UF 2024+ são NÃO MEDIDAS.
- Volumes por UF são de publicação nos últimos 365 dias; não decompus por município.
