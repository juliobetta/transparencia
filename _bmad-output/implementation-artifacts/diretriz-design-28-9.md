# Diretriz de design da Story 28.9 (Sally, 2026-11-22)

Régua: `DESIGN.md`, `EXPERIENCE.md`, `diretriz-design-28-8.md`. Elemento nu e papéis (`eyebrow`, `caption`, `stat-value-lg`); sem `text-xs`/`uppercase`/`tracking`/`leading` soltos, sem `slate-*`/`gray-*`, sem `<button>` com classe própria. Nada de componente novo quando o padrão existe. Cada bloco abre com a pergunta do cidadão (Regra 27); dado derivado diz que é derivado.

## 1. `/orcamento` sem provedor
- Pergunta: "Quanto dinheiro a Prefeitura tem em caixa e nos bancos?". Título da página e hero são os da seção, sem a tela neutra.
- Molde: `SaldoCaixaResumoCard` em `app/[portalSlug]/page.tsx:118-127` (`SectionWithHeader id="caixa-bancos"`), sem `detailUrl` (nunca link para página neutra).
- Abaixo do resumo: saldo por entidade no padrão de `components/saldo-caixa-entidades-section.tsx` (dados que o loader já traz, `loader.ts:147-148`). RPPS aparece como linha da tabela.
- `caption` fixo no fim: "Fonte: Siconfi (Tesouro Nacional), contas enviadas pela Prefeitura. A execução do orçamento (empenhado, liquidado, pago) vem do portal da cidade e ainda não está aqui." Sem seção vazia para o que falta; o aviso é uma frase, não um bloco.

## 2. `/pessoal` sem provedor
- Pergunta: "A Prefeitura respeita o limite de gasto com pessoal?". Só RGF.
- Hero em `licitacoes/page.tsx:146-190` (grade `sm:grid-cols-2`): `p.stat-value-lg.text-brand-text` com o % da RCL ajustada, `p.caption` com "Limite legal: X% (alerta e prudencial pelo seed)"; segundo valor: despesa com pessoal em reais acumulada em 12 meses. Régua (limite) vem junto do número.
- Abaixo: `IndicatorPanel` do limite (o mesmo da `/pessoal` com portal, `pessoal-metrics.ts:199-225`) e série por quadrimestre em tabela nua. Sem folha, sem "servidores", sem gráficos que dependam do portal.
- Texto: "Este é o número oficial do RGF enviado pela Prefeitura ao Tesouro; não é calculado por nós." Lei citada com link oficial (editor-cidadão, regra 7). Indício, não acusação.
- Sem RGF no ano: `caption` "A Prefeitura ainda não enviou o RGF deste período." Nunca "dentro do limite" sem dado.

## 3. `/previdencia` e `/caprem` sem portal
- Nunca "Este município não tem fundo próprio" quando há RPPS no caixa. Trocar a tela de desabilitado: se `habilitado` é falso por falta de portal, mostrar o conteúdo do SICONFI; só afirmar "sem fundo próprio" quando a fonte oficial disser isso.
- Pergunta: "Quanto dinheiro o instituto de aposentadoria dos servidores tem em caixa?". Molde: `SaldoCaixaResumoCard` filtrado ao RPPS + linha da entidade.
- Blocos CADPREV e atuarial: omitidos inteiros (título e caption) quando não há dado, como na 28.8 (§6). No lugar, uma única linha `caption` no fim: "Os dados atuariais do instituto vêm do portal da cidade e ainda não estão aqui." Sem buraco de grade.
- `/caprem` segue o mesmo critério. Se não houver nenhum dado a mostrar, vale o bloco do item 5.

## 4. Card da LRF na home (cidade com e sem provedor)
- Título/pergunta: "A Prefeitura respeita o limite de gasto com pessoal?". Valor: % da RCL ajustada em `stat-value-lg`, `caption` com o limite e a data do RGF; `Ver detalhes` leva a `/pessoal`; `Compartilhar` como nos demais cards.
- Posição: logo depois do card de Educação, antes do de Emendas (a ordem da home: Saúde, Obras, Educação, LRF, Emendas). Isso mantém "saúde e educação mínimas" juntos e deixa Emendas, que é só consulta, no fim.
- Mesmo componente e mesma posição para cidades com e sem provedor (um padrão só). Sem RGF: o card some (sem linha vazia).
- Fonte do card: Siconfi/RGF com link.

## 5. Aviso "estamos trabalhando" (Receitas e Despesas)
- Substitui `SecaoIndisponivel` (`components/secao-indisponivel.tsx`) nas páginas que só vêm do portal. Mesma estrutura nua: `PageEyebrow`, `h1`, parágrafos; sem `AlertBox` de erro (não é falha).
- Texto: "Estamos trabalhando para trazer {o que a página mostra} desta cidade. Esses dados vêm do portal da Prefeitura, que ainda não está neste site." + `h2`/pergunta "Quer ser avisado quando chegar?" + formulário.
- Formulário: reaproveitar a inscrição da newsletter (`components/newsletter-modal.tsx`, `/api/newsletter/subscribe`, double opt-in), enviando a finalidade nova "aviso de dados da cidade"; um campo de e-mail, botão do design system, `caption` com "Só usamos seu e-mail para este aviso. Política de privacidade" (link para `/privacidade`, texto ajustado).
- Estados: enviado ("Confirme no seu e-mail para receber o aviso"), erro (mensagem curta, com nova tentativa), já inscrito. Sem pop-up automático.
- Abaixo, uma linha com o que já há na cidade: links para as páginas com dado (Saúde, Educação, Emendas, Licitações).

## 6. Menu "Administrativo" sem provedor
- Manter todos os itens (não esconder: o cidadão acharia que a cidade não tem essas informações). Molde: a lista em `packages/ui/src/components/sidebar.tsx:445-466`.
- Marcação sutil nos itens que só vêm do portal (Receitas, Despesas): `caption` "em breve" ao lado do nome, em `text-mute`, sem ícone novo nem cor de alerta. Itens parciais (Orçamento, Pessoal, Previdência) sem marca: mostram conteúdo real.
- Sem lógica de tenant: a marca vem de um campo de cobertura da seção (28.2), não de slug.

## 7. "Como atualizamos"
- `como-atualizamos/page.tsx:116`: "Dados até" nulo hoje vira "Ainda não disponível". Três estados:
  - nunca coletada: "Ainda não disponível";
  - coletada, sem período publicado pela fonte: "Coletado em dd/mm/aaaa; a fonte não informa até que mês vão os dados";
  - coletada com período: "Dados até mês/ano".
- "Última coleta com 0 linhas" não é "sem dado": se o mart tem linhas, é o segundo estado.
- `portal_municipal` não aparece na lista da cidade sem provedor (não aplicável); o aviso do item 5 cobre o assunto.
- `caption` abaixo da lista: "Algumas fontes não dizem até que data vão os dados. Mostramos quando a nossa coleta rodou."

## Ordem de implementação
1. Dados e flag (RPPS, RGF só-RGF). 2. `/orcamento`, `/pessoal`, `/previdencia`, `/caprem`. 3. Home (card da LRF). 4. Aviso + menu + "Como atualizamos".
