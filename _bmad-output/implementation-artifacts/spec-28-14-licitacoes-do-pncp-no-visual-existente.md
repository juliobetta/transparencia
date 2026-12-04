---
title: 'Licitações do PNCP no mesmo visual da licitação existente'
type: feature
created: '2026-11-25'
status: ready-for-dev
story_key: 28-14-licitacoes-do-pncp-no-visual-existente
context:
  - _bmad-output/implementation-artifacts/epic-28-context.md
  - _bmad-output/implementation-artifacts/diretriz-design-licitacoes-pncp.md
  - _bmad-output/implementation-artifacts/spec-28-15-pncp-em-escala-cabecalho-por-municipio.md
  - docs/runbook-fallbacks-de-tenant-pncp-e-deploy.md
---

<intent>

**Problema:** nas cidades sem provedor, a seção do PNCP (`compras-pncp-table.tsx`, modal "Detalhes da Compra") é um visual paralelo ao da licitação existente (`licitacoes-em-andamento-section.tsx`, blocos de `licitacao-detalhe-blocos.tsx`). Desde a 28.15 o PNCP é só cabeçalho (sem itens e sem resultados nas cidades novas).

**Abordagem:** um modal (`LicitacaoDetalheModal`) e uma tabela no visual da referência, sem o bloco de itens. O adaptador, a economia, o órgão, a data principal e a caixa do texto ficam em `@transparencia/db` (Regra 2); a UI só traduz códigos e renderiza.

</intent>

## Fatos verificados (local 5544, só `SELECT`; API do PNCP por `curl` com user agent de navegador)

- **Abertura não é nula na origem.** A API devolve `dataAberturaProposta` (compra 39217831000155/2026/1: `2026-01-14T14:30:00`). No raw, as 1.639 linhas do extrator antigo têm abertura **vazia**; as 118 do extrator por consulta (só Varre-Sai) têm em 93 (79%). As 25 sem abertura são Dispensa (6) e Inexigibilidade (19), sem fase de disputa. O "0 de 1.082" da diretriz vinha do extrator antigo; o mart local também está desatualizado (0 de 1.757; sem `razao_social_orgao`). A tela só mostra Abertura depois de recarregar a cidade pelo extrator novo e rodar o dbt.
- **Órgão:** `razao_social_orgao` = "MUNICIPIO DE VARRE-SAI" em todas; quem distingue é `nome_unidade_orgao` ("PREFEITURA MUNICIPAL", "FUNDO MUNICIPAL DE SAÚDE", "FUNDO MUNICIPAL DE EDUCAÇÃO"). O CNPJ da Prefeitura traz compras de fundos como unidade: "só Prefeitura" (28.15) vale por CNPJ. Texto em caixa alta, sem acento em parte dos casos.
- **Link:** `link_sistema_origem` não é sempre o PNCP: 1.639 são `https://pncp.gov.br/app/editais/{cnpj}/{ano}/{sequencial}` (fallback do extrator antigo), 91 são `portaldecompraspublicas.com.br`, 27 vazios. `numero_controle_pncp` (`CNPJ-1-SEQ/ANO`) permite montar o link por compra.
- Os dados não distinguem "a Prefeitura não publica" de "ainda não carregada": `fct_coletas_por_fonte` infere a cobertura do PNCP pelas compras presentes.
- `int_licitacoes` já injeta compras do PNCP em `fct_licitacoes` (ramo `pncp_exclusivas`, `data_abertura = coalesce(abertura, publicação)`) para as cidades **com** provedor; não muda aqui.
- A economia da referência é calculada na UI (`licitacoes-em-andamento-section.tsx` ~1040); no PNCP ela vem do DTO.

## NÃO VERIFICADO

- **Link de busca por município e rota por compra no PNCP.** O portal é SPA (responde 200 a qualquer rota; parâmetros de busca em chunks sob demanda) e não vi a página renderizada. O recurso da compra existe na API de consulta. Por decisão, o único link fixo é o geral `https://pncp.gov.br/app/editais`; o link por compra (`/app/editais/{cnpj}/{ano}/{sequencial}`, padrão já em uso nas linhas antigas) só é mostrado quando montado com sucesso, e a verificação em navegador fica registrada como pendência.
- **Base legal do art. 59 da Lei 14.133/2021** para o critério de anomalia (limiares 10/50/20000): não verificável aqui; fica com o jurista-fiscal.
- Se a anomalia de desconto aparece hoje em cidade sem provedor (`fct_anomalias_fiscais_metricas` tem `portal_slug`; uso na tela não conferido).
- Lista exata de códigos de `situacao_compra` que não são homologação (conferir os valores distintos do mart antes de fixar a lista).

## Decisões do Julio (2026-11-25, seguindo as recomendações)

1. **Valor:** a UI só mostra o cabeçalho oficial (estimado e homologado). A anomalia de desconto segue pela soma de itens, restrita a compras com itens; compra sem itens fica "não avaliada".
2. **Link:** geral `https://pncp.gov.br/app/editais`; por município e por compra NÃO VERIFICADO.
3. **Abertura x Publicação:** rótulo explícito por linha.
4. **Órgão:** unidade como linha principal, razão social como segunda.
5. **Cidade sem compras:** texto neutro, sem afirmar causa.
6. **Modal:** extrair o modal compartilhado.

## Fora do escopo

Carga sob demanda (28.15b); recarregar cidades ou rodar dbt em produção (Regra 15); apagar itens já carregados; trocar o cálculo inline da economia no modal de provedor (dívida registrada); **limiares 10/50/20000 literais no SQL da anomalia** (fct_anomalias_fiscais_metricas) e a base legal do art. 59 (jurista-fiscal): só registrados; verificação do link por município/compra em navegador.

## Code Map

- `packages/db/src/queries/compras-pncp.ts` — `getComprasPncp`, `CompraPncpDTO`; mart `fct_pncp_compras` (já traz `razao_social_orgao`, `nome_unidade_orgao`).
- `apps/web/app/[portalSlug]/licitacoes/view-model-tce.ts` — `linhaCompra` (hoje `numeroCompra ?? numeroControlePncp`, não `processo`); `contratos-tce-page.tsx`, `licitacoes-pncp-section.tsx`, `compras-pncp-table.tsx`.
- Referência: `licitacoes-em-andamento-section.tsx` (modal 858-1060), `licitacao-detalhe-blocos.tsx` (`LicitacaoMetadados`, `LicitacaoObjetoIntegral`, `LicitacaoCartoesValor`), `lib/rotulos-contratacao.ts`, `ano-da-secao-sem-provedor.tsx`, `secao-indisponivel.tsx`.

## Tasks

- [ ] **DTO (`compras-pncp.ts`).** Acrescentar, tudo pronto para renderizar e sem texto de exibição fixo nos códigos (Regra 10):
  - `orgao: { unidade: string | null; razaoSocial: string | null }`, com a caixa normalizada na camada de dados (título; siglas de lista fixa, ex. "SUS", "CNPJ"; preposições "de/da/do/e" minúsculas; **sem restaurar acentos**).
  - `dataPrincipal: { tipo: "abertura_propostas" | "publicacao"; data: string } | null` (abertura se existir, senão publicação); manter `dataAberturaProposta` e `dataPublicacao`.
  - `valorHomologadoSituacao`: `"com_economia" | "sem_contratacao_registrada" | "acima_do_estimado" | "nao_informado"` e `economia: { valor; percentual } | null`, calculada no db. Regras: **sem percentual** se estimado nulo ou ≤ 0, homologado nulo, ou situação da compra não homologada (revogada, anulada, suspensa; lista confirmada nos valores do mart); homologado = 0 → `sem_contratacao_registrada`; homologado > estimado → `acima_do_estimado`, nunca economia negativa; **registro de preços não destaca percentual** (`economia` nulo).
  - `linkPncp` (montado de `numero_controle_pncp`; nulo se o formato não bater) e `linkSistemaOrigem` só quando o host não for `pncp.gov.br`.
  - `anomaliaDesconto`: `"nao_avaliada"` para compra sem itens; para compra com itens, o resultado já existente da soma de itens, com a base (soma de itens) no próprio DTO. Sem tocar nos limiares.
- [ ] **Estados (db).** `ultimoAnoComCompras` (maior `ano` do `portal_slug`, só usado quando o ano pedido vem vazio; um único scan, Regra 22). Sem literais de município, UF ou ano (Regra 23).
- [ ] **Modal único.** Extrair `licitacoes-em-andamento-section.tsx:858-1060` para `components/licitacao-detalhe-modal.tsx` (`LicitacaoDetalheModal`), com props de apresentação: título "Processo N/AAAA", selo de situação, faixa `LicitacaoMetadados` ("Órgão" = unidade, razão social como segunda linha; Modalidade; data com rótulo "Abertura das propostas" ou "Publicado em"; Exercício), `LicitacaoObjetoIntegral`, `LicitacaoCartoesValor`, slot opcional de itens e links. A seção de provedor passa a chamá-lo sem mudar comportamento. Sem itens, o slot vira a frase **"A lista de itens desta compra está no PNCP."** com o link (nunca bloco vazio, nunca "não informado"). Deep link conforme §24.
- [ ] **Cartões.** Grid 3→2 colunas sem buraco quando a economia não existe; frases por `valorHomologadoSituacao`: "Economia obtida" (com valor e %), "Sem contratação registrada", "Acima do valor estimado" (sem valor negativo), "—" sem a unidade para valor ausente. Anomalia: frase com a base ("Calculado pela soma dos itens registrados") ou "Não avaliada: esta compra não tem itens registrados".
- [ ] **Tabela (`compras-pncp-table.tsx`).** Colunas Processo, Objeto, Modalidade, Abertura das propostas ou "Publicado em" (rótulo por linha, vindo de `dataPrincipal.tipo`), Valor estimado (ordenáveis); expansão com faixa, linha "ÓRGÃO · PNCP", "Ver detalhes" e "Sala de Disputa". **Legenda única no rodapé da tabela** explica as duas datas. `view-model-tce.ts` usa `processo ?? numeroCompra ?? numeroControlePncp`. Fora "Detalhes da Compra", "Registro de preços" em destaque e "Ver no sistema de origem"; "Registro de preços" vira selo só quando verdadeiro. Mobile: faixa e cartões empilham.
- [ ] **Seção (`licitacoes-pncp-section.tsx`).** Rodapé com **nota de fonte única** ("Dados declarados pela Prefeitura no Portal Nacional de Contratações Públicas (PNCP); este site não os confere.", link, regra §20), legenda das datas e link geral; sem repetir no modal. Estados: sem compras no ano e com outros anos → `SecaoSemDadoNoAno` com link ao `ultimoAnoComCompras`; cidade sem nenhuma compra → **"Não encontramos compras desta Prefeitura no Portal Nacional de Contratações Públicas (PNCP)."** + link `https://pncp.gov.br/app/editais`, sem afirmar causa nem sugerir omissão.
- [ ] **Glossário.** Termos novos: PNCP, Homologada, Registro de preços, Inexigibilidade, Economia obtida (no glossário existente do portal; vocabulário §24).
- [ ] `apps/web/public/llms.txt` e `llms-full.txt` (regra web §12) se rótulo ou rota mudar.
- [ ] **Testes.** `getComprasPncp`: órgão com unidade e sem, caixa e siglas, `dataPrincipal` com e sem abertura, economia (estimado nulo/0, homologado nulo/0/maior, situação não homologada, registro de preços), `linkPncp` malformado, host `pncp.gov.br` vs outro, anomalia `nao_avaliada`, isolamento por `portalSlug`, `ultimoAnoComCompras`. `view-model-tce.spec.ts`, `licitacoes-pncp-section.spec.tsx` (estados), spec do `LicitacaoDetalheModal`. **Regressão:** specs existentes de `licitacoes-em-andamento-section` passam **sem alterar asserção**. Rodar `make db/test/build` (5545), `make test/ts`, `pnpm typecheck`, biome.
- [ ] **Checagem visual nas cidades com provedor** (Porciúncula e Natividade): modal com itens, tabela, compra sem economia, mobile.

## Acceptance Criteria

- Given uma compra do PNCP com abertura, when abro "Ver detalhes", then o modal tem "Processo N/AAAA", faixa com órgão (unidade, razão social abaixo), modalidade, "Abertura das propostas" e exercício, objeto integral e cartões de valor, e a frase "A lista de itens desta compra está no PNCP." com link no lugar dos itens.
- Given uma Dispensa ou Inexigibilidade sem abertura, then a faixa e a tabela mostram "Publicado em" com a data (nunca "Abertura" com data de publicação) e a legenda do rodapé explica as duas.
- Given estimado > 0 e homologado menor e situação homologada, then o DTO traz a economia e o cartão mostra valor e %; given estimado nulo ou ≤ 0, homologado nulo ou situação não homologada, then não há percentual.
- Given homologado = 0, then "Sem contratação registrada"; given homologado > estimado, then "Acima do valor estimado" sem valor negativo; given registro de preços, then sem percentual destacado; o grid de cartões não deixa buraco.
- Given compra sem itens, then a anomalia de desconto aparece como "Não avaliada" com a base; given compra com itens, then a frase cita a soma dos itens.
- Given duas cidades com a mesma `numeroCompra`, then cada modal mostra só dados do seu `portalSlug`.
- Given unidade "FUNDO MUNICIPAL DE SAÚDE DE X", then o órgão exibido é "Fundo Municipal de Saúde de X" (siglas da lista fixa preservadas, acentos como vierem).
- Given cidade sem nenhuma compra carregada, then não há tabela vazia, o texto é o neutro com o link geral; given ano vazio e outro ano com compras, then `SecaoSemDadoNoAno` com link ao último ano.
- Given o modal e a tabela das cidades com provedor, then nada muda (specs sem alteração de asserção e checagem visual feita).

## Riscos

- Mart e staging locais desatualizados: `make db/test/build` só no 5545 (apaga banco local; nunca no 5544); recarregar cidades e rodar dbt em produção exige autorização do Julio (Regra 15).
- Sem recarga, as cidades antigas mostram "Publicado em" quase sempre e unidade nula (omitida); a validação visual completa só existe após a carga.
- A frase da anomalia depende de a anomalia aparecer em cidade sem provedor (NÃO VERIFICADO); se não aparecer, a tarefa se limita ao DTO.
- Limiares 10/50/20000 e art. 59 seguem sem base verificada (fora do escopo; jurista-fiscal).
