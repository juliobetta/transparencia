---
title: 'Licitações em lista única nas cidades sem provedor municipal'
type: 'feature'
created: '2026-11-26'
status: 'ready-for-dev'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/DESIGN.md'
  - '{project-root}/EXPERIENCE.md'
  - '{project-root}/_bmad-output/implementation-artifacts/analise-licitacoes-cidades-sem-provedor.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problema:** em cidade sem provedor municipal, `/licitacoes` mostra duas tabelas (TCE-RJ e PNCP) cortadas em 100 linhas, com busca que só alcança essas 100 e duplicidade provável entre as fontes. O Radar aponta para uma "licitação" por número/ano, que não é único por modalidade, e há alerta de deságio provavelmente falso (valor homologado simbólico).

**Approach:** três PRs em ordem: (1) alertas corretos e rastreáveis até a compra; (2) query paginada no servidor sobre as compras do PNCP, com modalidade corrigida; (3) UI de lista única de compras (só PNCP) com filtros na URL e deep link do Radar. Contratos continuam vindo do TCE-RJ.

## Boundaries & Constraints

**Decisões do Julio (2026-11-26), valem como contrato:**
1. **(Revista em 2026-11-27)** A lista de licitações usa **uma fonte só: o PNCP**. Sem dedupe e sem selo "ambas", porque o casamento PNCP×TCE-RJ foi julgado arriscado. O TCE-RJ fornece só os **contratos**, na seção abaixo. As licitações do TCE-RJ deixam de aparecer nas cidades sem provedor.
2. Alertas de deságio de cidades sem provedor ficam escondidos até a parte 1 provar a correção.
3. Porciúncula e Natividade (com provedor) não recebem o PNCP na lista única; a página antiga delas não muda.
4. 25 por página, busca por objeto e fornecedor, filtros de modalidade, situação e valor; ano pelo seletor global; filtros na URL.
5. Completude de Varre-Sai contra a API do PNCP verificada (265 de 265, ver Implementation Notes).
6. Contratos na mesma página, seção abaixo da lista.
7. No celular, botão "Filtrar" abre `ModalDialog`.
8. Pergunta de abertura "O que a Prefeitura comprou e como?" (revisada pelo `editor-cidadao`).

**Always:** regras 9, 10, 22, 23, 25 e 27 do CLAUDE.md; `portal_slug` em todo join e `group by`; códigos em snake_case, rótulos só na UI; sem literal de município, UF ou ano; camada de dados em `@transparencia/db`, UI burra; texto de alerta é indício ("merece atenção"), nunca acusação; só banco local 5544/5545 (regra 15).

**Never:** chamar o PNCP fora da verificação de leitura do spec; alterar `DenseTable`; mudar a página de cidades com provedor; usar "inexequível" como afirmação; push; commit sem pedido.

## I/O & Edge-Case Matrix

| Cenário | Entrada / estado | Comportamento esperado | Erro |
|---|---|---|---|
| Lista feliz | cidade sem provedor, ano com 265 compras | "Mostrando 1–25 de 265", 25 linhas | n/a |
| Busca fora das 100 primeiras | termo do objeto de compra antiga | acha, pois a busca é no servidor | n/a |
| Filtro sem resultado | combinação sem linhas | "Nenhuma compra com estes filtros" + "Limpar filtros" | n/a |
| Deep link de compra | `?compra=<numero_controle_pncp>` | modal da compra abre e a linha aparece destacada | compra inexistente: lista normal + aviso curto |
| Deep link de conjunto | alerta agregado (dispensas) | lista já filtrada + faixa "Limpar filtro" | n/a |
| Falha dos contratos | TCE falha, PNCP ok | lista do PNCP aparece; a seção de contratos mostra erro própria | `panel-danger` na seção que falhou |
| Ano sem PNCP | ano anterior ao início da série do PNCP | vazio com mensagem de cobertura e link para o ano mais antigo com compras | n/a |
| Homologado simbólico | itens a R$ 1,00 | não gera deságio | n/a |
| Cidade com provedor | Porciúncula/Natividade | página antiga inalterada | n/a |

9. **(2026-11-27)** Anos anteriores ao início da série do PNCP não mostram licitações; a tela diz "o PNCP cobre a partir de [início da série]" (valor vindo do dado) e leva ao ano mais antigo com compras.
10. **(2026-11-27)** Modalidade do PNCP corrigida na parte 2, derivada do `modalidade_id` da consulta, com recarga no banco local; a causa da gravação errada é investigada na tarefa (NÃO VERIFICADA hoje).
11. **(2026-11-27)** A busca por fornecedor só alcança compras PNCP homologadas e a tela diz isso.
12. **(2026-11-27)** Radar reativado por cidade sem provedor só se, no banco local, todo alerta de deságio apontar para uma única compra, nenhum tiver valor homologado simbólico e os alertas restantes de Varre-Sai (`018/2025`, `040/2024`) forem conferidos à mão na fonte; caso contrário o gate atual permanece.
13. **(2026-11-27)** Limiares 10/50/20000 mantidos no seed como parâmetro metodológico; risco aceito registrado; texto sempre "merece atenção".

</frozen-after-approval>

## Code Map

- `elt/extract/pncp.py:345` -- 13 modalidades x janelas de 365 dias, filtra pelo CNPJ da Prefeitura; `normalize_compra_consulta` guarda `modalidade_id`/`modalidade_nome` (l.268).
- `elt/transform/models/marts/fct_pncp_compras.sql:29` -- `modalidade` vem de `codigo_snake_case(modalidade_nome)`; sem `modalidade_id`.
- `elt/transform/models/marts/fct_licitacoes_itens.sql` -- itens; **não expõe `numero_controle_pncp`**; `licitacao_numero` vem do seed de mapeamento ou do `numero_compra`.
- `elt/transform/models/marts/metrics/fct_anomalias_fiscais_metricas.sql:301-378` -- `licitacoes_itens_agrupadas` agrupa por `(portal_slug, ano, licitacao_numero)`; mesmo vício em `desconto_nulo_pregao`; severidade em l.591; limiares já vêm de `seed_constantes_fiscais` (l.329-336).
- `elt/transform/seeds/seed_constantes_fiscais.csv:47-49` -- limiares, base legal "metodológico".
- `fct_tcerj_licitacoes` e a query de contratos do TCE -- só os contratos seguem na página; licitações do TCE saem da lista das cidades sem provedor.
- `packages/db/src/queries/compras-pncp.ts:270` -- `getComprasPncp` (limit 500, totais, `comprasTruncadas`); `contratos-licitacoes-tce.ts` (483 linhas) -- TCE; reaproveitar tipos.
- `packages/db/src/queries/radar-civico-alertas.ts:34,146` -- `licitacaoNumero`; falta `numeroControlePncp`.
- `apps/web/lib/radar-url.ts:43,84` -- alerta vira `?numero=`; deve virar `?compra=`.
- `apps/web/app/[portalSlug]/view-model.tsx:859,965` e `apps/web/lib/radar-civico-narrative.ts:224` -- rótulo "Risco de Inexequibilidade" e botão "Examinar Licitações e Compras".
- `apps/web/lib/radar-alerts-by-portal.ts:16` e `apps/web/app/[portalSlug]/radar/loader.ts:35` + `radar/page.tsx:84` -- gate "sem provedor": selo zerado e "Ainda não analisamos". Reativação mexe aqui.
- `apps/web/app/[portalSlug]/licitacoes/loader-tce.ts:12` (`LIMITE_LISTA_FONTE = 100`), `contratos-tce-page.tsx`, `apps/web/components/compras-pncp-table.tsx:24` (`?compra=` e modal já existem), `licitacoes-pncp-section.tsx:82` (aviso de lista parcial).
- `packages/ui/src/components/{dense-table,modal-dialog}.tsx`, `sidebar.tsx:466` -- primitivos; `DenseTable` não muda (componente novo de lista com filtros).

## Tasks & Acceptance

**Parte 1: alertas (db/dbt)**
- [ ] `fct_licitacoes_itens.sql` -- expor `numero_controle_pncp` e `modalidade`/`registro_de_precos` da compra -- permite agrupar e excluir sem heurística.
- [ ] `fct_anomalias_fiscais_metricas.sql` -- agrupar por `(portal_slug, numero_controle_pncp)`; excluir homologado simbólico (valor unitário ≤ R$ 1,00 ou homologado < 1% do estimado, limiar em seed), credenciamento e registro de preços do deságio; manter `ano`; guardar `numero_controle_pncp` no alerta (coluna nova, contrato `_yml`) -- chave única e deep link.
- [ ] `seed_constantes_fiscais.csv` -- limiar do simbólico com base "metodológico".
- [ ] `radar-civico-alertas.ts`, `radar-url.ts` -- DTO com `numeroControlePncp`; deep link `?compra=`; concentração de dispensa vai para lista filtrada.
- [ ] `view-model.tsx`, `radar-civico-narrative.ts` -- texto de conferência (ver Design Notes), tipo `desagio_extremo_inexequibilidade` permanece como código.
- [ ] Reativação do Radar por cidade sem provedor só se o critério da decisão 12 passar; senão, o gate fica como está.
- [ ] Testes: pytest do mart (chave por compra, simbólico, credenciamento, RP) e specs TS.

**Parte 2: mart de lista única**
- [ ] `fct_pncp_compras.sql` e extrator -- corrigir `modalidade` (hoje critério de julgamento em 147 de 265 em Varre-Sai) a partir do `modalidade_id`; recarregar local -- filtro de modalidade confiável. Sem mart novo: a lista lê `fct_pncp_compras`.
- [ ] `packages/db/src/queries/compras-pncp.ts` (ou arquivo irmão) -- query paginada (`limit/offset`, total, busca por objeto/número/fornecedor com `unaccent`, filtros modalidade, situação, faixa de valor, ano); testes de paridade.

**Parte 3: UI**
- [ ] Componente novo em `packages/ui` e `contratos-tce-page.tsx` -- lista única, filtros na URL (`nuqs`), 25/página, "Mostrando 1–25 de N", estados vazio/carregando/erro (EXPERIENCE.md), filtros no celular em `ModalDialog`, contratos do TCE-RJ abaixo, aviso de cobertura do PNCP (início da série), "Ver detalhes" para o técnico, faixa vinda do Radar.
- [ ] Atualizar `DESIGN.md`/`EXPERIENCE.md`; remover o aviso de lista parcial.

**Acceptance Criteria:**
- Given alerta de deságio, when exibido, then aponta para exatamente uma compra e abre o modal dela.
- Given compra com homologado de R$ 13 contra R$ 644 mil, when o mart roda, then não há alerta de deságio.
- Given Varre-Sai, when busca por objeto de compra de 2024, then a compra é encontrada.
- Given Porciúncula/Natividade, when abre `/licitacoes`, then nada muda.
- Given portal de outra UF, when abre a lista, then nenhum rótulo, ano ou UF fixo aparece.

## Implementation Notes

### Primeira tarefa: completude de Varre-Sai contra a API do PNCP

Feita em 2026-11-26, só leitura, 40 requisições seriais (1 s de intervalo, 0 respostas 429), consulta por município (IBGE do cadastro) e CNPJ da Prefeitura, 13 modalidades, 3 janelas (2024-04-01 a 2026-11-26), script fora do repositório.

- **Extração completa:** a API devolveu **265 compras da Prefeitura** (mais 89 de outros órgãos do município, descartadas como no extrator) e as 265 chaves `numero_controle_pncp` são **idênticas** às do mart `fct_pncp_compras` (265 de 265 presentes, nenhuma a mais ou a menos). Não há causa nem plano de extração a registrar. Limite: só vale para o intervalo e para a data da consulta; compras publicadas depois entram na coleta incremental.
- **Achado novo (modalidade):** pela API, as 265 compras se distribuem em modalidade 6 (pregão eletrônico) 103, 8 (dispensa) 79, 9 (inexigibilidade) 44, 12 (credenciamento) 24, 4 (concorrência eletrônica) 14 e 1 (leilão eletrônico) 1. O mart mostra dispensa 26, pregão 51 e "menor_preco" 102, ou seja, o campo `modalidade_nome` gravado no raw diverge do que a consulta devolve para as 147 compras sem `modalidade_id`. A modalidade correta existe na API para todas. Causa da divergência na gravação NÃO VERIFICADA (investigar na parte 2: `normalize_compra_consulta` e a carga que gravou essas linhas). Decisão 10: corrigir na parte 2.

### Revisão do jurista-fiscal (sem advogado)
- Art. 59 da Lei 14.133/2021: NÃO VERIFICADO neste ambiente (o Planalto devolveu resposta vazia ao `curl`); o seed já diz que trata de desclassificação por preço inexequível e não fixa 50%. Confirmar o texto em https://www.planalto.gov.br/ccivil_03/_ato2019-2022/2021/lei/l14133.htm antes de citar artigo na tela.
- 10/50/20.000 são parâmetros metodológicos do portal, nunca lei; texto da tela diz "merece atenção", nunca "inexequível" nem "ilegal". Risco aceito e registrado.
- O PNCP é declaração da Prefeitura: a tela diz "informado pela Prefeitura no PNCP, este site não confere".
- Se a tela citar artigo, leva link oficial (web.md §20).

### Revisão do editor-cidadao
- "O que a Prefeitura comprou e como?": adequada; usar "e como" com a modalidade como resposta (pregão, dispensa, etc.).
- Alerta: "Esta compra foi fechada por muito menos que o estimado?" + "Estimado R$ X · fechado R$ Y. Vale conferir." Trocar "Risco de Inexequibilidade" por "Preço muito abaixo do estimado" (inexequibilidade é jargão e soa a veredito). Glossário: incluir "Deságio" e "Homologado" (fechado/contratado) se faltarem.
- Fonte: "PNCP" explicado na primeira vez (glossário já define); sem selo por linha, a fonte é dita uma vez no topo da lista.
- Contagem "Mostrando 1–25 de 265 compras" e vazio "Nenhuma compra com estes filtros": aprovados. Faixa do Radar: "Mostrando as dispensas de 2026 que geraram o alerta. Limpar filtro" sem o ano fixo no código (vem do alerta).
- Botões: "Ver esta compra" / "Ver as dispensas do ano" (o ano vem do alerta).

### Metodologia do deságio: do total para o preço unitário (2026-11-27, aprovada pelo Julio)

- **Mudança:** o alerta de deságio (`desagio_extremo_inexequibilidade`) passou a medir a diferença pelo **preço unitário ponderado pela quantidade estimada** (1 − Σ quantidade × unitário homologado ÷ Σ quantidade × unitário estimado), e não mais pela diferença entre os totais. O `desconto_nulo_pregao` continua pelo total. O limiar de 50%, o mínimo de R$ 20 mil e as exclusões (valor simbólico, credenciamento, registro de preços) seguem iguais.
- **Motivo:** em Varre-Sai, 018/2025 (transporte de pacientes) tinha o preço unitário homologado igual ao estimado (R$ 5,50 e R$ 3,69 por km); o total caía de R$ 589.000 para R$ 48.777 só porque foi homologada uma fração da quantidade. Isso não é preço baixo e dava alerta de 91,72%.
- **Antes -> depois (banco local):** aperibe 1 -> 1, bom-jesus-do-itabapoana 184 -> 57, itaocara 15 -> 15, itaperuna 1 -> 1, miracema 2 -> 2, porciuncula 5 -> 5, santo-antonio-de-padua 12 -> 12, varre-sai 9 -> 8 (sai só 018/2025). Nenhuma compra passou a alertar. 040/2024 permanece (um item, quantidade 1, R$ 94.992,54 -> R$ 20.800,00, 78,10%).
- **Conferir na fonte:** 007/2024, item 44 (porca para parafuso de lâmina de patrol): quantidade 120, unitário estimado R$ 4,8125 -> homologado R$ 0,63. O filtro de valor simbólico (unitário <= R$ 1,00) o descarta; pode ser preço legítimo de peça pequena ou erro de digitação. O alerta de 007/2024 existe com ou sem esse item.
- **Atualização (2026-11-27, ver "Achados da conferência na fonte"):** registro de preços ou modalidade **desconhecidos** (srp vazio, `nao_informada` sem `modalidade_id`) também saem do deságio até a recarga; o srp vazio já não vira "não" em `fct_licitacoes_itens.registro_de_precos` (nulo = desconhecido). Antes -> depois (banco local): aperibe 1 -> 0, bom-jesus-do-itabapoana 57 -> 0, itaocara 15 -> 0, itaperuna 1 -> 0, miracema 2 -> 0, porciuncula 5 -> 3, santo-antonio-de-padua 12 -> 0, varre-sai 8 -> 2. Sai também 040/2024, cujo alerta foi conferido como verdadeiro: volta com a recarga.
- **Limites que continuam:** o gate do Radar nas cidades sem provedor permanece; as compras sem `modalidade_id` só voltam a alertar depois da recarga da Parte 2.

## Design Notes

- Fonte única: sem dedupe nem selo "ambas". A 28.14 ("PNCP nunca somado nem cruzado com o TCE-RJ") continua valendo.
- Escopo: o spec passa de 1600 tokens por carregar três PRs coordenados; o orquestrador pediu um spec só.

## Verification

**Commands:**
- `nice -n 10 make test` (uma suíte por vez, só pytest do mart) -- passa
- `nice -n 10 pnpm --filter @transparencia/db test` e `pnpm typecheck` -- passam
- Verificação visual a 390 px e 1280 px, com vazio, carregando e erro; teste de teclado até o modal e volta.

### Achados da conferência na fonte (2026-11-27)

O Julio conferiu duas compras de Varre-Sai no PNCP.

- **A. 040/2024** (`39217831000155-1-000040/2024`): PNCP "Edital nº 1 | Processo 4235/2024", concorrência eletrônica, registro de preços não, estimado R$ 94.992,54, homologado R$ 20.800,00, 1 item de quantidade 1. Valores batem com o portal; o alerta é verdadeiro.
- **B. 007/2024**: PNCP "Aviso de Contratação Direta nº 14 | Processo 1744/2024", dispensa (art. 75, II), **registro de preços = sim**, estimado R$ 56.887,62, homologado R$ 22.675,92, 64 itens. O portal mostra `registro_de_precos=false`, modalidade `menor_preco` e processo vazio: o alerta era **falso**.
- **C. Raw sem os campos:** em `raw_pncp.compras` (5544), essas linhas têm `modalidade_id`, `modalidade_nome`, `srp` e `processo` vazios (string vazia, não nulo). 147 das 265 compras de Varre-Sai estão assim.
- **D.** `numero_compra` do portal (`007/2024`) é o sequencial da compra, não o número do edital/aviso do PNCP ("nº 14").
- **E.** O link por compra `https://pncp.gov.br/app/editais/<CNPJ>/<ano>/<sequencial>` abriu a compra certa (2 casos).
- **F.** `situacao_compra` do portal = `homologado`, enquanto o PNCP mostra "Divulgada no PNCP".

**Causa provável (evidências de leitura; PNCP não foi chamado):**

1. As 147 linhas foram gravadas em 2026-11-24 entre 03:27 e 04:15 UTC, todas com `data_atualizacao_global` nulo e sem `modalidade_id`, `modalidade_nome`, `srp`, `processo`. As 118 restantes são de 2026-11-25 12:41 UTC, completas.
2. Em 2026-11-24 o extrator era a varredura por sequencial (`743da947`, `d851c69c`). Ela **montava o cabeçalho a partir dos itens**: `numeroCompra = "{seq:03d}/{ano}"` (explica D), `modalidadeNome` vinda de `criterioJulgamentoNome` do 1º item, e **nunca** preenchia `modalidadeId`, `srp` nem `processo`; `normalize_compra` gravava `str(x or "")`, daí a string vazia (C).
3. O extrator por consulta (`b26f2f3d`, 2026-11-25 09:46) mapeia todos esses campos em `normalize_compra_consulta` e grava nulo no vazio; a carga de 11-25 gravou 118 linhas completas. As 147 não foram regravadas, provavelmente porque a janela da consulta não as reabriu (NÃO VERIFICADO: o critério de upsert/janela não foi reexecutado).
4. O padrão é geral: nas outras 9 prefeituras do banco quase todas as linhas estão sem `modalidade_id`/`srp` (Itaocara 246 de 246, Bom Jesus 675 de 675, Santo Antônio de Pádua 81 de 81, etc.); Porciúncula 11 de 29 e 4 de 43 nos dois CNPJs. NÃO VERIFICADO: a data de gravação dessas outras linhas.
5. `fct_licitacoes_itens` e `fct_pncp_compras` transformavam srp vazio em `registro_de_precos = false` (falso "não"). É o mesmo defeito da exclusão de credenciamento.

**Ação desta parte (Parte 1):** `fct_licitacoes_itens.registro_de_precos` passa a ser nulo quando o srp é vazio; o deságio não alerta se o registro de preços ou a modalidade forem desconhecidos. Teste unitário: srp desconhecido e modalidade `nao_informada` com 70% de diferença não alertam. Efeito no banco local: ver a atualização da seção de metodologia acima.

**Tarefas sugeridas (Parte 2 e 3, não implementadas):**

- Recarga: refazer a coleta por consulta para as compras legadas (`data_atualizacao_global` nulo) e conferir o critério de upsert.
- `fct_pncp_compras`: `registro_de_precos` tri-estado (nulo = desconhecido).
- Exibir `processo` e o número do edital/aviso como o PNCP mostra (hoje `numero_compra` é o sequencial).
- Seed para `modalidade_id` 12 (credenciamento) e demais códigos.
- Reavaliar a Decisão 12 (gate do Radar) só depois da recarga; reconferir 007/2024 e 040/2024.
- Parte 3: usar o link por compra `https://pncp.gov.br/app/editais/<CNPJ>/<ano>/<sequencial>`; revisar o texto da situação (`homologado` x "Divulgada no PNCP").

### Correções do review da Parte 1 (2026-11-27)

- `registro_de_precos` é tri-estado também em `fct_pncp_compras` e no DTO (`registroDePrecos: boolean | null`): nulo = desconhecido, sem selo "Registro de preços", valor homologado `nao_informado` (nunca `sem_economia`/`com_economia`) e sem alerta de desconto na compra.
- Deságio: só itens com quantidade e preço estimado positivos entram nas duas somas; nulo quando não calculável. A exclusão de valor simbólico no filtro compartilhado também altera total e desconto do `desconto_nulo_pregao`; o limiar de 1% fica quase inerte.
- `desconto_nulo_pregao` também some para compras com modalidade desconhecida até a recarga (não são reconhecidas como pregão). Conferência no 5544: nenhuma compra de modalidade desconhecida é pregão pela `fct_licitacoes` com desconto abaixo de 1% e homologado >= R$ 20 mil, então o "101 -> 5" não escondeu alerta de pregão; alertas atuais: porciuncula-rj 1, varre-sai-rj 5.


### Parte 2: recarga de Varre-Sai e causa da não regravação (2026-11-27)

- **Causa verificada no código:** a carga completa do extrator por consulta cobre só os últimos 365 dias (`compute_window`) e a incremental parte da maior `data_extracao` do órgão, que já contava a carga antiga. Compras com publicação mais antiga que a janela, gravadas pelo extrator por sequencial, nunca eram regravadas. NÃO VERIFICADO: como as 118 linhas completas de 2026-11-25 (inclusive de 2024) foram carregadas, já que a carga completa padrão não alcança 2024.
- **Correção:** `--inicio AAAA-MM-DD` no modo completo (`compute_history_windows`) consulta janelas contíguas de até 365 dias. A rotina diária continua com a janela padrão; cada cidade com linhas legadas precisa de uma recarga com `--inicio`.
- **Modalidade:** `seed_pncp_modalidades` (id -> código) substitui o literal 12 e o nome gravado; id nulo vira `nao_informada`. Ids 1, 4, 6, 8, 9 e 12 conferidos na API; os demais NÃO conferidos na fonte neste ambiente.
- **Recarga (5544, só Varre-Sai, `--inicio 2024-01-01`):** 40 requisições, 0 respostas 429, 266 compras (uma a mais que as 265 de 26/11, publicada depois). Preenchidos antes -> depois: modalidade_id 118 -> 266, srp 118 -> 266, processo 118 -> 266, data_atualizacao_global 118 -> 266.
- **Conferência na fonte:** 007/2024 = dispensa, registro de preços sim, sem alerta de deságio; 040/2024 = concorrência eletrônica, registro de preços não, alerta mantido. Situação passou de `homologado` para `divulgada_no_pncp` (nome de situação da compra, não do item). **Correção (review da Parte 2):** os campos de identificação NÃO vêm limpos como o PNCP os exibe. No raw, 007/2024 tem `numero_compra` = "14 | Processo 1744" e `processo` = "14"; 040/2024 tem `numero_compra` = "1 | Processo 4235" e `processo` = "1"; 022/2026 tem `numero_compra` = "12" e `processo` = "1570". É dado declarado pela Prefeitura (o município preenche os dois campos de forma diferente conforme a compra): a tela da Parte 3 não deve supor que `processo` seja o processo nem que `numero_compra` seja só o número do edital; mostrar o que existe e, se preciso, separar "nº | Processo" só com regra explícita e testada.

### Correções do review da Parte 2 (2026-11-27)

- **Busca por fornecedor:** passou de `EXISTS` correlacionado dentro do `OR` (um subplano por linha) para `numero_controle_pncp IN (subconsulta não correlacionada)` filtrada por `portal_slug`, uma varredura por termo, mantendo a Decisão 11 e o isolamento por município.
- **Índices:** `fct_licitacoes_itens (portal_slug, numero_controle_pncp)` e `fct_pncp_compras (portal_slug, ano)` por `config(indexes=)`. Sem índice trigram/GIN por ora: o `like '%termo%'` com `unaccent` não o aproveita sem uma coluna normalizada, e o volume atual (milhares de compras por cidade, dezenas de milhares de itens) não justifica o custo de manter esse índice; reavaliar se a busca passar de ~1 s com mais cidades.
- **Entradas inválidas:** `limit`, `offset`, `valorMinimo` e `valorMaximo` com NaN, infinito ou negativo nunca chegam ao SQL (caem no padrão ou em zero).
- **Testes dbt:** `assert_pncp_modalidade_credenciamento_no_seed` (id 12 = `credenciamento`) e, como aviso, `assert_pncp_modalidade_id_sem_correspondencia_no_seed`.
- **Extrator:** `--inicio` fora do modo completo agora gera aviso no log.

### Recarga local das demais cidades e produção (2026-11-27)

- **Local (5544), `--inicio 2024-01-01`, 0 respostas 429 em todas:** São José de Ubá 8, Natividade 29, Porciúncula 43, Aperibé 66, Santo Antônio de Pádua 83, Miracema 110, Itaperuna 236, Itaocara 247, Bom Jesus 675 compras. Aperibé, Miracema e Itaperuna também tiveram passada desde 2021-01-01 e ficaram completas; a de Itaocara foi cancelada por decisão do Julio antes de gravar, então Itaocara mantém 9 linhas legadas (sem `modalidade_id`, `srp`, `processo`).
- **Sem compras:** Laje do Muriaé e Italva (`sem_publicacao_no_periodo`, nenhum órgão do município no período) e Cambuci (CNPJ do cadastro `29111085000167`: o PNCP devolveu só 2 compras de outros órgãos e nenhuma desse CNPJ; para o Julio conferir na fonte se o CNPJ está certo ou se a Prefeitura não publica; NÃO VERIFICADO qual dos dois). Nada foi gravado nem o CNPJ trocado.
- **Produção:** não haverá recarga de anos anteriores nas cidades sem portal próprio (decisão do Julio: demora demais e é desnecessária). Produção segue só com a carga incremental normal, então linhas legadas (sem `modalidade_id`, `srp` e `processo`) podem existir lá. Consequências: a Parte 3 deve exibir bem esses casos (modalidade "não informada", sem selo de registro de preços, `numero_compra` e `processo` como declarados) e os guardas do alerta (sem alerta de deságio quando o registro de preços é nulo ou a modalidade não tem id) já os cobrem. O Radar só pode ser reativado onde os dados estiverem completos; a Decisão 12 fica adiada para o Julio e não foi reativada.

### Correção das regras do deságio após a conferência de Bom Jesus e Santo Antônio de Pádua (2026-11-27)

- **Bom Jesus 243/2026 (inexigibilidade, locação, 28 meses):** o alerta comparava a parcela mensal (R$ 28.800) com o valor do contrato (R$ 806.400). Causa: o filtro do deságio só excluía credenciamento e registro de preços; contratação direta não era excluída (dos 29 alertas de deságio, 10 eram dispensa ou inexigibilidade, 4 deles em Bom Jesus). Correção: coluna `disputa_de_preco` em `seed_pncp_modalidades` (verdadeira só em pregão e concorrência, ids 4 a 7); o deságio só é avaliado nelas. Contratação direta nunca alerta.
- **Santo Antônio de Pádua 16/2025:** a hipótese de homologação parcial NÃO se confirmou. Os 42 itens de seguro automotivo (quantidade 1) têm valor unitário homologado (situação 2), com preços entre 10% e 40% do estimado (por exemplo R$ 4.019,07 estimado contra R$ 456,84 homologado); a soma estimada e a homologada cobrem os mesmos 42 itens (R$ 171.791,58 contra R$ 27.829,82, 83,80%). O cálculo já usa só os itens homologados, então o alerta é aritmeticamente correto. NÃO VERIFICADO se o preço homologado por item é o prêmio real ou outra unidade (seguro costuma ser disputado por taxa); fica como "merece atenção" para o Julio conferir no PNCP.
- **Varre-Sai 124/2025 (desconto nulo):** 13 itens com valor unitário homologado até R$ 1,00 (R$ 112.906,28 estimados contra R$ 54.431,00) eram excluídos pelo filtro de valor simbólico, que valia para os dois alertas. Sem esses itens o desconto dava -0,25%; com eles, 10,6%. Correção: o filtro de valor simbólico vale só para o deságio; o desconto nulo usa todos os itens homologados. 118/2025 (um de dois itens homologado, desconto de 0,03% sobre ele) e 085/2026 (16 de 24 itens homologados, homologado 10,47% acima do estimado) continuam como estão: o cálculo já usa só os itens homologados.
- **Efeito no banco local (5544):** deságio 29 -> 19 (Bom Jesus 12 -> 8, Itaocara 4 -> 2, Miracema 1 -> 0, Varre-Sai 6 -> 3); desconto nulo: Varre-Sai 9 -> 8, demais iguais. Testes de regressão no unit do mart: inexigibilidade e dispensa sem alerta, homologação parcial compara só o homologado, item simbólico não esconde o desconto real.
- **Observação:** "desconto nulo" também dispara quando o homologado fica ACIMA do estimado (desconto negativo, como 085/2026 e 071/2025); o texto da tela deve dizer "sem desconto" e não supor economia.

## Parte 3: desenho e textos (Sally e editor-cidadão)

- **Ordem da página:** `h1`, aviso de cobertura, seção PNCP (busca, filtros, resumo, tabela, "Mostrando 1–25 de N", paginação), contratos do TCE-RJ abaixo. Licitações do TCE-RJ saem da página.
- **Filtros:** desktop em barra (busca, modalidade, situação, valor estimado de/até, "Limpar filtros"); celular com busca e botão "Filtrar" (contador de filtros ativos) que abre `ModalDialog`. Estado todo na URL (`nuqs`): `q`, `modalidade`, `situacao`, `valorMin`, `valorMax`, `pagina`, `compra`, `ano`.
- **Linha:** compra (abre "Ver detalhes"), objeto, modalidade, data com rótulo, valor estimado, link para o PNCP. Legada: modalidade "Não informada", sem selo de registro de preços, número e processo como declarados.
- **Estados:** carregando (esqueleto, `aria-busy`), vazio (com "Limpar filtros"), erro (`panel-danger`, "Tentar novamente").
- **Textos finais:** aviso "Esta lista começa em {ano}, o primeiro ano em que encontramos compras desta Prefeitura no PNCP. Compras de anos anteriores não aparecem aqui."; resumo "{N} compras · valor estimado somado: {R$}"; fornecedor "só encontra compras já homologadas, que são as que têm vencedor registrado"; preço acima do estimado "O preço homologado ficou acima do estimado. Isso pode ter explicação (preço de mercado, quantidade); vale consultar o processo."; desconto alto "merece atenção. Vale consultar o processo no PNCP."; sem desconto "O preço homologado ficou igual ao estimado, sem desconto na disputa."
- **Glossário:** entradas novas "Valor estimado somado" e "Modalidade não informada".

### Parte 3: implementação e o que não foi verificado

- **Entregue:** `getPrimeiroAnoComprasPncp`, `getOpcoesFiltroComprasPncp` e filtro por `numeroControlePncp` no db; `PaginationFooter` em `packages/ui`; `ComprasPncpLista` (nuqs, busca, filtros, 25 por página, estados) e `CompraPncpModal` em `apps/web`; página das cidades sem provedor com a lista do PNCP primeiro e só contratos do TCE-RJ abaixo; aviso de cobertura; deep link `?compra=` com busca à parte; modalidade "Não informada" sem selo de registro de preços; texto de preço acima do estimado; aviso de lista parcial removido; DESIGN.md, EXPERIENCE.md, glossário e templates do `llms`.
- **Não feito:** faixa explícita "veio do Radar" (o filtro vindo do Radar aparece só como filtros ativos); estado de carregando não tem teste automatizado; nada foi aberto em navegador, nem no celular (modal de filtros). Consultas conferidas contra o 5544 (Varre-Sai 2025: 116 compras, 25 na página 1, dispensa 34).
- **Correção durante a entrega:** a tabela de licitações do TCE-RJ foi apagada por engano e restaurada (`licitacoes-tce-table` ainda é usada pela fiscalização federal).
