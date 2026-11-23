# Diretriz de design da Story 28.10 (Sally, revisada em 2026-11-22)

Régua: `DESIGN.md`, `EXPERIENCE.md`, `diretriz-design-28-9.md`. Elemento nu e papéis (`eyebrow`, `caption`, `stat-value`); sem `text-xs`/`uppercase`/`tracking` soltos, sem `slate-*`/`gray-*`, sem componente novo quando o padrão existe. Escopo: só **dívida consolidada líquida**; crédito e garantias ficam fora. Cada bloco abre com a pergunta do cidadão (Regra 27); o percentual é derivado e diz que é cálculo. Sem "descumpre", sem "irregular" (indício, não acusação). Sem veredito único.

## O que MUDA nesta revisão (decisão do Julio, 2026-11-22)
Feedback: a dívida dentro de "Gasto com pessoal" não fazia sentido (dívida é estoque, não gasto) e o card ficou desbalanceado, com o número-chave sem destaque. Decisão: a dívida **sai** de `/pessoal` e do card de pessoal da home e passa a viver em `/orcamento`, ao lado do caixa, porque a dívida líquida é dívida menos caixa e valores a receber.

**Amelia remove:**
- o bloco "Dívida da Prefeitura" do card de pessoal em `situacao-cidade-section.tsx` (o `border-t border-line pt-3` e o texto da dívida): o card volta ao layout da 28.9 (esquerda: número, limite, fonte; direita: `MedidorLimite` + linha em reais), sem segundo indicador;
- a seção da dívida em `/pessoal`, nos dois caminhos (`pessoal-sem-provedor.tsx` e a `/pessoal` com portal);
- o texto "A dívida da Prefeitura passou do limite?" nessas páginas e seus testes.
Mantém: mart, consultas (`getRgfDividaPorAno`), regra de sanidade, `medidor-limite.tsx`, a nota de dado a conferir do pessoal.

## 1. Seção de dívida em `/orcamento`
- Pergunta (`h2`/`SectionHeader`, descrição curta): **"A Prefeitura deve mais do que tem?"**, com a descrição "Quanto a Prefeitura deve, descontado o dinheiro e os valores a receber, comparado ao limite da lei."
- Lugar: **logo depois** de "Quanto dinheiro a Prefeitura tem em caixa e bancos?" (`orcamento/page.tsx:~159`, `<div id="disponibilidade-caixa">`), em `<div id="divida">`. No caminho sem provedor, depois de `SaldoCaixaEntidadesSection` e antes da linha de fonte (`orcamento-sem-provedor.tsx:~36`). Só aparece quando o ente tem RGF da dívida.
- Número-chave em destaque (`stat-value`): o percentual do limite ("38% do limite legal"), com a linha em reais abaixo ("Dívida líquida de R$ X mi no fim do 2º quadrimestre de 2026"). Abaixo, `MedidorLimite` (`components/medidor-limite.tsx`) com o par "Dívida: X% do limite / Limite legal: 120% da receita", traço no limite e link da base legal como `caption` (`CLASSE_LINK_LEI`, `target="_blank"`, `rel="noopener noreferrer"`, regra web §20).
- Um só bloco, sem segunda coluna de texto: número, régua, uma linha de fonte. O texto longo vai para "Ver detalhes".
- `caption` fixo: "O percentual é calculado por nós: dívida líquida dividida pelo limite em reais. Fonte: Siconfi (RGF)." Período vem do dado (quadrimestre ou semestre).
- "Ver detalhes" (`CollapsibleSection`, mesmo padrão de `MaisDetalhesSection`): tabela nua com dívida consolidada, deduções ("Dinheiro em caixa e valores a receber") e **dívida consolidada líquida** (aqui o termo técnico aparece, com a frase: "dívida menos o dinheiro e os valores a receber"). Só com Anexo 02; simplificado mostra só o número e o limite, sem "Ver detalhes".

## 2. Home: a dívida não entra no card de pessoal
- Card de pessoal: layout da 28.9, um indicador só (esquerda resposta, direita barra e linha em reais).
- Card próprio da dívida na home: **só quando a dívida está em "perto do limite" ou "acima do limite"**. Justificativa: é notícia só em alerta; em situação normal ou credor líquido, o card seria ruído e quebraria o equilíbrio da grade. Pergunta no card: "A Prefeitura deve mais do que tem?", `stat-value` com o percentual, `MedidorLimite` e link "Ver detalhes" para `/orcamento#divida`. Nos demais casos a home não mostra a dívida (ela segue em `/orcamento`).
- Um indicador por card; nunca dois vereditos no mesmo card.

## 3. Estados da dívida (linguagem comum, sem "dívida líquida" fora do detalhe)
- Abaixo do alerta: "X% do limite legal" (`brand`).
- Perto do limite (>90% do limite): "Perto do limite: X% do limite legal." (`warn`).
- Acima: "Acima do limite legal: X% do limite." (`warn`), `caption`: "Merece atenção; vale conferir o relatório no Siconfi".
- Credor líquido (sem barra, sem sinal de menos, sem "x% do limite"): `stat-value` "R$ 53 mi a mais do que devia" e `p`: "No fim do período, a Prefeitura tinha mais dinheiro e valores a receber do que dívidas." Sem repetir o número.
- Dado a conferir: mostra os valores oficiais, sem barra e sem "acima do limite", com `caption`: "Esses valores parecem inconsistentes com os períodos vizinhos. Vale conferir no Siconfi." Sem "erro" nem "irregular".
- Ausente: `caption` "A Prefeitura ainda não enviou o RGF com a dívida deste período." (só em `/orcamento`; some na home).

## 4. Linguagem e termos
- "Dívida da Prefeitura" fora do detalhe; "dívida consolidada líquida" só em "Ver detalhes". "Receita corrente líquida" por extenso, sem "RCL" solta.
- Lei citada (Resolução do Senado nº 40/2001 e LRF art. 59, art. 31) com link oficial; jurista-fiscal confirma o texto.
- Vocabulário da regra 24: "Ver detalhes", `eyebrow`, `caption`; nada de termo novo.
- "Como atualizamos": só cita a dívida quando o mart tiver linhas.
