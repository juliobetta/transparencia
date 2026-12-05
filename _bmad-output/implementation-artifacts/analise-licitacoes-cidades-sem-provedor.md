# Análise: repensar /[portalSlug]/licitacoes em cidades sem provedor municipal

Autoria: Mary (analista). Base: banco local 5544, código da branch `feature/epic28-story-28-16`. Nada implementado, nada commitado, nenhuma chamada à API do PNCP.

## 1. Diagnóstico verificado (Varre-Sai, `varre-sai-rj`)

### 1.1 Completude: os "100 itens" são corte da tela, não do PNCP
- `raw_pncp.compras` tem 1.757 linhas no total; `analytics.fct_pncp_compras` de Varre-Sai tem **265** compras (2024: 43, 2025: 116, 2026: 106), todas com `numero_controle_pncp` único.
- A tela corta em **100**: `LIMITE_LISTA_FONTE = 100` em `apps/web/app/[portalSlug]/licitacoes/loader-tce.ts:12`, repassado como `limit` às duas queries (`compras-pncp.ts`, `contratos-licitacoes-tce.ts`; o default delas é 500). A tela de Varre-Sai tem 265 compras PNCP e 431 licitações TCE-RJ, então as duas listas mostram 100.
- **Correção (revisão da Sally):** a UI lê `comprasTruncadas` / `licitacoesTruncadas` (`licitacoes-pncp-section.tsx:83`, `contratos-tce-section.tsx:136`) e mostra uma legenda "Lista parcial: mostramos as primeiras compras, e o total cobre todas", mas sem dizer quantas (100 de 265) e depois da tabela. As tabelas são `DenseTable` com busca, ordenação e paginação de 10 em 10, **só sobre as 100 linhas já carregadas**. Ou seja: a busca existe, mas não acha as 165 restantes, e o cidadão não sabe disso. Esse é o defeito que parece "dado incompleto".
- Dado em Varre-Sai: 2024 tem só 43 compras e a mais antiga é de 2024-04-10 (primeira carga de 12 meses somada à janela do pipeline). **Completude da extração contra a API do PNCP: NÃO VERIFICADO** (exigiria 13 modalidades × meses na API; não fiz para não martelar). A contagem raw → mart é consistente (265 = 265, sem duplicata de chave).

### 1.2 Duas tabelas e duplicidade
- Em cidade sem provedor, `page.tsx` desvia para `ContratosTcePage` e `loadContratosTceData` carrega **TCE-RJ** (`fct_tcerj_licitacoes`: 431 linhas em Varre-Sai, 2021–2026) **e PNCP** (265, 2024–2026). São duas fontes, duas tabelas, sem chave comum.
- Sobreposição: PNCP não traz `processo` em Varre-Sai (vazio), então não casa por processo. Casando só por ano + valor estimado igual: **81 de 261** compras PNCP (≥2024, com valor) têm um par no TCE. É um piso aproximado, não um casamento confiável; a duplicidade real é plausível e **não está medida**. O cidadão vê a mesma licitação duas vezes, com rótulos de modalidade diferentes.
- Em Porciúncula/Natividade (com provedor), o desvio não ocorre: `getComprasPncp` só é chamado em `loader-tce.ts`. O PNCP (43 e 29 compras) existe no mart mas não aparece nessa página. Relação provedor × PNCP nessas cidades: **NÃO VERIFICADO** (sem chave de ligação conhecida).

### 1.3 Alertas do Radar: o problema é de chave, não de cabeçalho
- A premissa "só cabeçalho, sem itens" **não vale**: `fct_licitacoes_itens` é montado de `stg_pncp__itens` e há 3.924 itens de Varre-Sai (11.222 em Bom Jesus). O deságio **é** calculado (só com itens homologados, `total_estimado >= 20000`, `desconto >= 50`).
- Varre-Sai tem 12 alertas de `desagio_extremo_inexequibilidade` (2024: 3, 2025: 4, 2026: 5) e 1 de `concentracao_dispensa` (2026, `iqr_processos`).
- Amostra contra o dado cru:
  - `147/2026` (100,00% de deságio): 5 itens com estimado R$ 644.618,77 e **homologado R$ 13,00 no total** (valor unitário R$ 1,00, 1,00, 5,00, 3,00, 3,00; quantidade 1). Isso parece valor simbólico/placeholder de credenciamento ou registro de preços, não preço inexequível. Alerta provavelmente falso.
  - `018/2025`: R$ 589.000,00 estimado × R$ 48.777,00 homologado (91,72%); `040/2024`: R$ 94.992,54 × R$ 20.800,00. Não confirmei se são reais (precisam do edital).
- **Chave ambígua**: `licitacao_numero` (numero_compra / ano) **não é único** por modalidade. Em Varre-Sai há 23 pares ano+número repetidos (ex.: 2026 nº 6 = pregão, dispensa e concorrência; nº 7 = pregão, credenciamento e concorrência). `fct_anomalias_fiscais_metricas` agrupa itens por `(portal_slug, ano, licitacao_numero)`, logo **soma itens de compras diferentes** e o alerta `licitacao_007_2026` não aponta para uma compra só. Isso quebra também o deep link do alerta para a compra (`?compra=<numero_controle_pncp>`).
- Limiares (10 / 50 / 20.000) são literais no SQL (`fct_anomalias_fiscais_metricas.sql` ~l.320–366); o art. 59 da Lei 14.133 não fixa 10% nem 50%. Parecer jurídico **NÃO VERIFICADO**; sem depender de advogado, registrar como risco aceito e reformular o texto como "valor muito abaixo do estimado, conferir".

### 1.4 Usabilidade
A página tem busca e ordenação por tabela (client-side, 100 linhas), sem filtros por ano/modalidade/situação/faixa de valor e sem busca única entre as duas fontes; duas tabelas de até 100 linhas. O link do alerta leva à página sem destino. Regra 27 do CLAUDE.md pede pergunta do cidadão primeiro; aqui o dado vem primeiro.

### 1.5 Limites do PNCP
Compras de cabeçalho + itens/resultados existem no pipeline; link por compra e por cidade **NÃO VERIFICADO** (só o geral `https://pncp.gov.br/app/editais`). `link_sistema_origem` existe, mas qualidade não medida.

## 2. Opções

| Opção | O que é | Prós | Contras |
|---|---|---|---|
| A. Remendo | Paginação + aviso de corte + busca client-side nas duas tabelas | Barato, resolve o "100" | Duas fontes, duplicidade, alertas errados continuam |
| B. Lista única por cidade (recomendada) | Um mart `fct_licitacoes_cidade` (db/dbt) unindo PNCP + TCE com chave de dedupe e coluna `fonte`/`fontes`; UI com busca, filtros (ano, modalidade, situação, faixa de valor), ordenação, paginação server-side, deep link do alerta | Uma lista coerente, vale para as 92 cidades e futuras UFs, UI burra | Casamento PNCP×TCE é heurístico; mais trabalho |
| C. Só PNCP | Esconder TCE-RJ | Simples | Perde 2021–2023 e compras fora do PNCP |

## 3. Recomendação
Opção B, em três stories (a decidir pelo Julio como nova story/épico):
1. **Corrigir a chave e os alertas (db/dbt, urgente):** agrupar itens por `numero_controle_pncp` (não por número/ano); ignorar homologado simbólico (ex.: valor unitário ≤ R$ 1,00 ou homologado < 1% do estimado com `quantidade` 1) e credenciamento/registro de preços no deságio; guardar `numero_controle_pncp` no alerta para o deep link; reescrever o texto ("conferir", sem acusação). Mantém o Radar confiável antes de expor mais cidades.
2. **Mart de lista única (db/dbt):** `portal_slug` + chave de dedupe (ano, número do edital normalizado, valor), coluna de fonte, códigos snake_case; query com busca por objeto/fornecedor, filtros, ordenação, paginação (`LIMIT/OFFSET` com total).
3. **UI da página:** lista única, filtros e busca por parâmetros de URL, pergunta do cidadão no topo ("A Prefeitura comprou X?"), "Ver detalhes" para o técnico; o aviso do corte some porque há paginação.
Pequeno adiantamento seguro, sem esperar: ligar `comprasTruncadas` a um aviso na UI ("mostrando 100 de 265").

## 4. Perguntas abertas ao Julio
1. Ok a unificação PNCP + TCE com dedupe heurístico (e rótulo "pode aparecer em ambas")? Ou prefere só PNCP a partir de 2024 e TCE só para anos anteriores?
2. Quer que o alerta de deságio fique escondido até a story 1 sair (hoje há risco de alertas falsos como o 147/2026)?
3. Em Porciúncula/Natividade, o PNCP deve aparecer na lista única junto do provedor, ou só o provedor?
4. Paginação de 50 por página e busca por objeto/fornecedor bastam para a primeira versão?
5. Quer uma verificação pontual da completude na API do PNCP por Varre-Sai (poucas chamadas) antes da story 2?

## 5. Não verificado (resumo)
Completude vs API do PNCP; real sobreposição PNCP×TCE (só piso de 81/261); relação provedor×PNCP em Porciúncula/Natividade; legitimidade dos alertas 018/2025 e 040/2024; link por compra no PNCP; efeito nas 92 cidades (extrapolado, não medido).

---

## 6. Visão UI/UX (Sally)

Base: `DESIGN.md` (`table`, `expandable-row`, `ModalDialog`, `alert-box`), `EXPERIENCE.md` (State Patterns, Interaction Primitives, regra 27 do CLAUDE.md) e o código atual (`contratos-tce-page.tsx`, `compras-pncp-table.tsx`, `DenseTable`). Não vi a tela renderizada no navegador: tudo abaixo vem do código e dos specs.

### 6.1 O que o cidadão vive hoje
1. Chega do Radar pelo botão "Examinar Licitações e Compras" (`view-model.tsx:965`). O rótulo promete um exame e a página não aponta para nada: abre no topo, com a explicação sobre fontes ("em listas separadas") antes de qualquer pergunta.
2. Encontra duas seções com a mesma coisa em dois formatos (TCE: licitações e contratos; PNCP: compras), cada uma com sua busca. Não sabe qual vale, nem que a mesma licitação pode estar nas duas.
3. Busca uma compra e não acha porque ela está nas 165 linhas não carregadas, sem saber disso (a legenda de lista parcial vem depois da tabela, sem número).
4. O alerta citou "licitação 007/2026" e três compras diferentes têm esse número (ver 1.3). Ele não consegue confirmar o que o alerta afirmou.
A régua do `CLAUDE.md` regra 27 falha em dois pontos: não há pergunta do cidadão antes dos dados e o dado derivado (alerta) não é rastreável até o dado medido.

### 6.2 Princípios para o redesenho
- **Uma pergunta, uma lista.** Título e primeiro bloco respondem "O que a Prefeitura comprou e como?". Uma única lista por cidade; a fonte vira uma coluna/selo, não uma seção.
- **Chegar do alerta ao fato.** O botão do Radar leva a `?compra=<numero_controle_pncp>` (modal da 28.14 abre sozinho) com a compra destacada; quando o alerta é agregado (concentração de dispensas), leva à lista já filtrada (`?modalidade=dispensa&ano=2026`), com um faixa "Mostrando as dispensas de 2026 que geraram o alerta · Limpar filtro".
- **Contagem honesta.** Sempre "Mostrando 1–10 de 265 compras" acima da lista; nunca mais "lista parcial" sem número.
- **Técnico atrás de "Ver detalhes".** Linha mostra objeto, fornecedor/órgão, modalidade, situação e valor; itens, datas e valores homologados ficam no `expandable-row` + `ModalDialog` já existentes.
- **Dado derivado diz que é derivado.** Valor "homologado" simbólico (R$ 1,00) aparece como "valor simbólico informado" e não entra em deságio; selo "informado pela Prefeitura no PNCP, este site não confere" no modal, como hoje.

### 6.3 Estrutura proposta (mobile primeiro)
```
Eyebrow: Administrativo · Exercício 2026
h1  Licitações e Contratos
p   [uma linha: de onde vêm os dados; a explicação das fontes vai para "Sobre estes dados"]

[ Buscar por objeto, fornecedor ou número... ]   ← busca única, no servidor
[ Ano ▾ ] [ Modalidade ▾ ] [ Situação ▾ ] [ Valor ▾ ]   [Limpar]
  (no celular: um botão "Filtrar (2)" que abre ModalDialog)

265 compras · R$ 38,2 mi estimados          ← pergunta respondida em números
(faixa do alerta, se veio do Radar)

Lista (DenseTable servidor): Objeto | Modalidade | Situação | Valor | Fonte
  linha → expandable-row (3–4 campos) → "Ver detalhes" → ModalDialog
Paginação 25/página · "Mostrando 1–25 de 265"

Contratos (se houver, seção própria, abaixo; é outra pergunta: "O que foi contratado?")
Sobre estes dados (recolhida): fontes, limites, "só os dados declarados"
```
O filtro de ano usa o seletor global já existente (feedback: não duplicar o seletor de ano); os demais filtros ficam na página e vão para a URL (compartilhável, volta do navegador funciona).

### 6.4 Estados (conforme `EXPERIENCE.md`)
- **Vazio com filtro:** "Nenhuma compra com estes filtros" + botão "Limpar filtros" (hoje o spec deixa "busca sem resultados" fora do escopo; precisa entrar).
- **Carregando:** linhas de esqueleto com o mesmo número de colunas; troca de filtro mantém a lista anterior com opacidade, sem salto.
- **Erro:** `panel-danger` no lugar do corpo, "Tentar novamente"; falha do TCE não pode derrubar a lista do PNCP (hoje a falha do TCE vira "seção indisponível" para a página inteira).
- **Sem dados do PNCP** (cidade sem compras no ano): mensagem curta e link "Ver outros anos" com o último ano que tem compras (o dado `ultimoAno` já existe).
- Estado nunca só por cor; alvo de toque `spacing.touch-target`; foco visível; filtros por `<select>` nativo ou `ModalDialog`, com `label` visível.

### 6.4b Alertas do Radar (texto, com o `editor-cidadao` em mente)
Trocar "desagio_extremo_inexequibilidade" por pergunta e régua: "Esta compra foi fechada por muito menos que o estimado?" com "estimado R$ X · fechado R$ Y". Linguagem de conferência, nunca de acusação ("vale conferir"). Mostrar sempre a compra de origem. O botão deixa de ser "Examinar Licitações e Compras" e vira "Ver esta compra" ou "Ver as dispensas de 2026".

### 6.5 Decisões de UX para o Julio
1. **Busca/filtros no servidor.** É o que destrava "buscar nas 265". Custa uma query paginada (db) e muda `DenseTable` de client para servidor ou um componente novo; o spec de `DenseTable` diz que seu comportamento não deve mudar, então provavelmente é um componente novo (`ListaComprasFiltravel`) em `packages/ui`.
2. **Filtros no celular:** botão "Filtrar" abrindo `ModalDialog` (recomendado) ou linha de selects empilhados.
3. **Contratos na mesma página** (seção abaixo da lista) ou página à parte? Recomendo a mesma página, abaixo, porque é outra pergunta.
4. **Selo de fonte por linha** ("TCE-RJ" / "PNCP" / "ambas") ou só no modal? Recomendo selo discreto na linha enquanto a dedupe for heurística.
5. **Pergunta de abertura da página**, a validar com o Julio: "O que a Prefeitura comprou e como?".

### 6.6 Aceite de UX sugerido (para a story de UI)
- Do Radar, em até um clique o cidadão vê exatamente a compra (ou o conjunto filtrado) que gerou o alerta.
- Em Varre-Sai, buscar um objeto de uma compra de 2024 encontra a compra (hoje não, se estiver fora das 100).
- Nenhum lugar diz "lista parcial" sem número.
- Teste de verificação visual em 390 px e 1280 px, com vazio, carregando e erro; teste de teclado (Tab até o modal e volta ao botão).
- Em cidade com provedor municipal a página antiga não muda.
