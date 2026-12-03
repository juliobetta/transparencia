---
title: 'Story 28.23: Empenhos do processo no modal da derivada e link do PNCP com município'
type: 'feature'
created: '2026-12-03'
status: 'done'
baseline_commit: '3c8d0742caa165371b2f0e6d41433bdfc1fc67ac'
route: 'dispatch'
review_loop_iteration: 0
context:
  - 'DESIGN.md'
  - 'EXPERIENCE.md'
  - '_bmad-output/implementation-artifacts/28-22-licitacao-derivada-dos-empenhos.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** (1) o modal da licitação derivada dos empenhos (28.22) mostra o aviso de valor derivado e os cartões Empenhado, Liquidado e Pago, mas não diz de quais empenhos vem a soma: lacuna de planejamento da 28.22. (2) O link "Consultar no PNCP" busca só `?q=145%2F2026`; o número do processo sozinho não acha nada relevante para a cidade (pedido do Julio).

**Approach:** (1) tabela "Empenhos do processo" no modal, com os dados de `fct_despesas` lidos por uma query em `@transparencia/db`; (2) o link do PNCP leva o município como filtro (`ufs` + `municipios` pelo `cod_ibge`), com nome e UF vindos da camada de dados.

## Boundaries & Constraints

**Always:** consulta em `@transparencia/db`, tela só renderiza (Regra 2); `portal_slug` em todo filtro (Regra 23); nada de cidade, UF ou ano literal; nomes explícitos (Regra 9); código técnico novo em inglês, domínio fiscal e UI em português; títulos e textos pelo editor-cidadao (Regras 24 e 27); tabela e papéis visuais conforme `DESIGN.md` e `EXPERIENCE.md` (Regra 25); somente banco local 5544 (Regra 15).

**Never:** alterar `fct_despesas`, `int_licitacoes` ou qualquer modelo dbt; mostrar a soma como medida (é derivada); quebrar a seção de saúde; criar lista fixa de municípios; depender de busca do PNCP achar o processo (aceito pelo Julio: "paciência").

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior |
|----------|--------------|---------------------------|
| Derivada com poucos empenhos | processo com 12 empenhos | tabela com 12 linhas e rodapé com o total do processo |
| Muitos empenhos | 275 empenhos (máx. local; 22 processos têm mais de 100; p95 = 27) | 50 primeiras linhas (mais recentes) + botão "Mostrar mais"; o rodapé mostra o total de TODOS, nunca só da página |
| Processo em 2 entidades | 1 de 486 derivadas tem o mesmo número em duas `empresa_id` | lista filtrada pela `empresa_id` da linha aberta, para fechar com os cartões |
| Mesmo número, outra cidade | `000121/26` em duas cidades | só os empenhos do `portal_slug` ativo |
| Numeração diferente | `121/2026` x `000121/26` | casa pela chave normalizada (mesma regra de `chave_numero_licitacao`) |
| Licitação não derivada | `fonteObjeto != empenhos_do_portal` | seção e rota não são usadas |
| Falha da rota | erro ou 429 | mensagem neutra "Não foi possível carregar os empenhos"; cartões e link seguem |
| Portal sem `cod_ibge` | portal novo sem o código | link cai para a busca só por `q` com nome e UF no texto; nunca literal |

</frozen-after-approval>

## Code Map

- `packages/db/src/queries/` (arquivo novo `licitacao-empenhos.ts`, exportado no índice) -- `getEmpenhosDoProcesso(portalSlug, { ano, licitacaoNumero, empresaId, limite, deslocamento })` devolve `{ empenhos[], totalEmpenhos, totalEmpenhado, totalLiquidado, totalPago }`. Campos de `fct_despesas`: `data_empenho`, `fornecedor_nome`, `descricao`, `empenhado_liquido`, `liquidado`, `pago`. Filtro: `portal_slug`, `ano`, `empresa_id` e a chave normalizada (`regexp_match(trim(licitacao_numero), '^0*([0-9]+)(?:/[0-9]{2,4})?$')`, igual à macro `elt/transform/macros/chave_numero_licitacao.sql`). Ordem `data_empenho desc`, desempate estável. Totais por `sum` sobre o filtro inteiro, em consulta própria; funcional, sem loops mutáveis (Regra do pacote). Comentário apontando a macro como fonte da regra.
- `packages/db/tests/` (fixtures `seed.ts` + spec) -- cenários da matriz: paginação, totais, outra cidade, numeração diferente, duas entidades. Teste de paridade da regex contra a macro (mesmos casos `10`, `000010`, `000010/26`).
- `apps/web/app/api/[portalSlug]/licitacoes/empenhos/route.ts` (novo) -- GET `numero`, `ano`, `empresaId`, `pagina`; mesmo rate limit da rota `details`; só chama a query.
- `apps/web/components/licitacoes-em-andamento-section.tsx` (~l.1084, ao lado do bloco `!ehDerivadaDosEmpenhos`) -- para a derivada, renderiza `EmpenhosDoProcessoTable` (novo componente em `apps/web/components/`) no lugar de "Itens Licitados"; busca a primeira página ao abrir e as seguintes em "Mostrar mais".
- `apps/web/components/compra-pncp-modal.tsx` (`pncpSearchUrlByProcess`, l.15) e `.spec.ts` -- nova assinatura `pncpSearchUrlByProcess(numero, ano, municipio?: { codIbge?: number; uf: string })`: `?q=<numero como no empenho, COM zeros>%2FAAAA&ufs=<UF>&municipios=<cod_ibge>&pagina=1&status=todos` (formato confirmado pelo Julio em 2026-12-03 com `000020%2F2026`); deixa de tirar os zeros à esquerda (a 28.22 os tirava); sem `codIbge`, só `q`, `pagina` e `status`.
- `licitacoes-em-andamento-section.tsx` (~l.917) -- passa o município ao link. Nova prop opcional `municipio?: { nome: string; uf: string; codIbge?: number }` na seção (opcional: `saude-contratacao-section.tsx` continua funcionando sem ela; o título do link usa o nome só quando existir).
- `apps/web/app/[portalSlug]/licitacoes/page.tsx` (~l.300) e `saude-contratacao-section.tsx` (~l.183; recebe a prop do pai) -- levam o município da camada de dados: `getPortalConfig(portalSlug)` já retorna `displayName`, `uf`, `codIbge`; nada literal.

## Tasks & Acceptance

**Execution:**
- [x] `licitacao-empenhos.ts` + índice -- query com totais e paginação; testes e fixtures
- [x] rota `licitacoes/empenhos/route.ts` -- com rate limit e validação de parâmetros
- [x] `EmpenhosDoProcessoTable` + ligação no modal -- tabela no padrão do portal, rodapé com total, "Mostrar mais", estados de carga e erro; título "Empenhos do processo" e texto de derivado revisados pelo editor-cidadao
- [x] `pncpSearchUrlByProcess`, seção e páginas -- município até o link, sem quebrar a saúde; specs ajustados
- [x] `make test/ts` e `pnpm typecheck` verdes; conferir no Docker local (5544) que o total da tabela de um processo derivado é igual ao cartão Empenhado

**Acceptance Criteria:**
- Given uma derivada de Porciúncula com vários empenhos, when o modal abre, then a tabela lista data, fornecedor, descrição, empenhado, liquidado e pago, e o rodapé mostra o total do processo igual aos cartões.
- Given um processo com mais de 50 empenhos, when se clica em "Mostrar mais", then entram os próximos 50 e o rodapé não muda.
- Given outro portal com o mesmo número, when o modal abre, then nenhum empenho dele aparece.
- Given a derivada, when a tela fala do valor, then diz que é a soma dos empenhos listados, nunca "homologado".
- Given a página de licitações e a de saúde, when a derivada abre, then o link do PNCP leva `q`, `ufs` e `municipios` do portal ativo; sem `cod_ibge`, só `q`.
- Given um portal de outro estado ou ano 2017/2027, when o modal abre, then nada depende de literal de cidade, UF ou ano.

## Implementation Notes

**Sondagem do PNCP (2026-12-03, só leitura, 11 GETs na API de busca + 2 de arquivos, pausa de 2 s, user agent de navegador, nenhum 429/403/5xx; a busca é a API `pncp.gov.br/api/search/`, a mesma que a página `/app/editais` consome):**
- `q=034/2026` sozinho: 2.334 resultados, de todo o país (por isso o link atual não ajuda).
- `q=034/2026&ufs=RJ&municipios=3304102` (`cod_ibge` de Porciúncula, do `dim_portais`): 1 resultado, o edital 034/2026 de Porciúncula. Com o `cod_ibge` de Natividade: 0. **O filtro por `municipios` (código IBGE) + `ufs` é o mais preciso e determinístico.**
- `municipios=3304102&ufs=RJ` sem `q`: 47 editais, todos de Porciúncula.
- Nome do município em `q` (`Porciúncula`, `Porciúncula 2026`, `2026 Porciúncula`): 0 resultados na API. Divergiu do teste da Amelia (nome estreitou o resultado); possível diferença de como a página monta a busca. Não usar o nome no `q`.
- `orgaos=<CNPJ da prefeitura 28920999000106>`, com e sem `q`: 0 resultados (formato do parâmetro não confirmado; descartado). O `cod_ibge` evita depender de CNPJ, que `PortalConfig` nem expõe.
- **Página confirmada pelo Julio (2026-12-03):** `https://pncp.gov.br/app/editais?q=000020%2F2026&ufs=RJ&municipios=3304102&pagina=1&status=todos` filtra a cidade (Porciúncula, processo 000020/26). O mesmo link sem zeros (`q=20%2F2026`) e sem `pagina`/`status` NÃO funcionou; não se isolou qual dos dois fez a diferença, então o spec adota os dois: número como declarado, com zeros, e `pagina=1&status=todos`.

Decisões minhas: página de 50 linhas (mediana pequena, máx. 275; evita centenas de linhas no modal); ordem da mais recente para a mais antiga; lista filtrada também por `empresa_id` (1 caso em 486 em que o número aparece em duas entidades, para fechar com os cartões); rota própria em vez de inflar `details`, que serve também a modais que não precisam dos empenhos; a regra da chave normalizada fica duplicada em SQL do Kysely e na macro dbt, com teste de paridade.

## Design Notes

Pergunta do cidadão que a tabela responde: "De quais gastos vem o valor desta compra?" Texto sugerido para o editor-cidadao refinar: título "Empenhos do processo"; legenda "Este valor é a soma dos empenhos abaixo, feitos pela Prefeitura para este processo. Não é o valor de um contrato nem de uma licitação homologada." Coluna da descrição com `line-clamp` e texto completo no `title`; valores com `numeric`; cabeçalho de tabela e rodapé conforme DESIGN.md. Seção para especialista fica no fim do modal, atrás de "Ver detalhes" se a página de empenhos passar de 1 tela.

Riscos: (1) divergência futura entre a regex do TS e a macro (teste de paridade cobre); (2) a SPA do PNCP pode ignorar os filtros (degrada para o comportamento de hoje).

## Verification

**Commands:**
- `pnpm test` / `make test/ts` e `pnpm typecheck` -- expected: verdes
- consulta local (5544) comparando `sum(empenhado_liquido)` da query com `valor_empenhado_liquido` de `fct_licitacoes` para 3 derivadas (uma com mais de 50 empenhos) -- expected: iguais

## Spec Change Log

- **Filtro de ano (desvio do spec).** A query filtra pelo **ano do processo**, lido do sufixo do número (`/26` ou `/2026`), e não por `fct_despesas.ano` (ano do empenho). Motivo: `int_licitacoes` agrupa os empenhos pelo ano do sufixo; filtrando pelo ano do empenho, 471 de 487 derivadas fechavam com o cartão Empenhado, e com o ano do processo fecham 487 de 487 (conferido no 5544 chamando `getEmpenhosDoProcesso` para todas). Empenhos sem sufixo de ano não entram.
- **Premissa dos 275 empenhos.** Por processo derivado (número + ano do processo + entidade), o máximo local é 4 empenhos; os 275 do spec vinham de contar só pelo número, entre anos. "Mostrar mais" não aparece com dado real local; paginação e rodapé cobertos por testes (query e componente).
- A legenda da tabela repete em parte o aviso `aviso-licitacao-derivada` (28.22); mantidas as duas por ora.
- Rótulos: "Reservado" (empenhado), "Entregue e conferido" (liquidado), "Pago", conforme o glossário.
- Validação no navegador não feita (sem ferramenta do Chrome na sessão).
- **Escopo aceito pelo Julio na revisão (2026-12-03).** Entram na 28.23, além do pedido: busca global pelo texto dos empenhos (índice gin no mart `fct_licitacoes_busca`), compras que só aparecem nos empenhos, data do primeiro empenho, painel de totais e empenhos também nas licitações da lista. O que mexeu em dbt (`fct_licitacoes_busca.sql`, índice gin) contraria o "Never" sobre modelos dbt do spec congelado; desvio aceito, registrado aqui.
- **Rodapé = card.** A tabela só lista empenhos no formato `NNNNNN/YY` (o mesmo de `int_licitacoes`); o ano do processo é 2000+YY. Empenho sem sufixo de ano, ou com número que não é só número (ex.: "PE 099/2025"), fica fora da licitação derivada no modal e na busca; o fallback do ano do empenho saiu de `fct_licitacoes_busca.sql`, que passou a usar a chave `chave_numero_licitacao` do `int_licitacoes`. O teste dbt `assert_licitacao_derivada_fecha_com_empenhos_da_tabela` confere card = soma da tabela.
- **Link do PNCP com número zero-padded aceito** (decisão do Julio).
- **Revisão, correções feitas:** isolamento por portal no cruzamento da busca (Regra 23); rota com validação de ano e página (com teto), limite de texto, 404 para portal desconhecido, 500 controlado, rate limit por portal e IP, e spec da rota; "Primeiro empenho" por linha em lista mista e valor exato no painel de totais (Regra 27); tabela com cancelamento da carga anterior, mensagens distintas para 429 e falha e "Tentar de novo".

