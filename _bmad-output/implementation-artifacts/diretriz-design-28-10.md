# Diretriz de design da Story 28.10 (Sally, 2026-11-22)

Régua: `DESIGN.md`, `EXPERIENCE.md`, `diretriz-design-28-9.md`. Elemento nu e papéis (`eyebrow`, `caption`, `stat-value`); sem `text-xs`/`uppercase`/`tracking` soltos, sem `slate-*`/`gray-*`, sem componente novo quando o padrão existe. Escopo: só **dívida consolidada líquida**; crédito e garantias ficam fora. Cada bloco abre com a pergunta do cidadão (Regra 27); o percentual é derivado e diz que é cálculo. Sem "descumpre", sem "irregular" (indício, não acusação).

## 1. Seção de dívida em `/pessoal`
- Pergunta: "A Prefeitura deve mais do que a lei permite?" (`h2`). Vai **depois** do limite de gasto com pessoal e antes das seções para especialista, na mesma `pessoal-sem-provedor.tsx` (hero em `:38-49`, régua em `:81`) e na `/pessoal` com portal logo abaixo do bloco do RGF.
- Régua: reaproveitar `MedidorLimite` (`apps/web/components/situacao-cidade-section.tsx:109-135`), com o par "Dívida: X% do limite / Limite legal: Y% da receita", traço no limite, `ThresholdMeter` (`:117`) e link da base legal como `caption` (`CLASSE_LINK_LEI`, `target="_blank"`, `rel="noopener noreferrer"`, regra web §20). Mover o componente para um arquivo próprio (hoje é interno do card) em vez de copiar.
- `caption` fixo: "O percentual é calculado por nós: dívida consolidada líquida dividida pelo limite em reais que a Prefeitura informou ao Tesouro. Fonte: Siconfi (RGF)." Período no texto vem do dado (quadrimestre ou semestre, sem ano fixo).
- "Ver detalhes" (`CollapsibleSection`, mesmo padrão de `MaisDetalhesSection`): composição em **tabela nua** (`table`, sem `DenseTable`, são 3 linhas): dívida consolidada, deduções (disponibilidades e valores a receber), dívida consolidada líquida; coluna "Período" para o RGF semestral ou quadrimestral. Percentual sobre a receita só aqui e só depois da conferência do contador-publico.
- Simplificado: mostra só a linha da dívida líquida e do limite; "Ver detalhes" não existe (sem composição, sem seção vazia).

## 2. Card da home com dois indicadores
- Hoje o card "Gasto com pessoal" usa a coluna direita para `MedidorLimite` (`situacao-cidade-section.tsx:~470`, 28.9). **Não** criar segundo card (o cidadão leria dois vereditos). Mesmo `SituacaoCard`, mesma pergunta-título do indicador de pessoal.
- Layout: coluna esquerda (resposta) fica com o gasto com pessoal; a coluna direita empilha dois blocos separados por `border-t border-line pt-3` (como `LinhaApoioMinimo`, `:74`): barra de pessoal e, abaixo, barra da dívida com `p.eyebrow` "Dívida da Prefeitura". No celular tudo empilha na ordem de leitura.
- Sem dívida (sem dado ou anexo ainda não publicado): o bloco da dívida **não aparece**, o de pessoal segue sozinho. Sem pessoal e com dívida: a barra da dívida sobe e o card segue em duas colunas. Nunca "dentro do limite" sem dado.
- Sem veredito único: não somar nem resumir os dois ("tudo certo"). Cada barra diz o seu.
- Tom da barra: `brand` até o limite de alerta; `warn` acima do limite de alerta ("Perto do limite") e acima do limite legal ("Acima do limite legal"); texto factual, sem "descumpre".

## 3. Estados da dívida (rótulos em linguagem comum)
- Abaixo do alerta: "X% do limite legal".
- Alerta: "Perto do limite: X% do limite legal." (`warn`).
- Acima: "Acima do limite legal: X% do limite." (`warn`), com `caption` "Merece atenção; vale conferir o relatório no Siconfi".
- Dívida líquida negativa (credor líquido): **sem barra e sem "x% do limite"**. Texto: "A Prefeitura tinha mais dinheiro e valores a receber do que dívidas." em `p` normal, com a linha de fonte; o detalhe mostra a tabela.
- Ausente: some no card; em `/pessoal`, `caption` "A Prefeitura ainda não enviou o RGF com a dívida deste período."

## 4. Linguagem e termos
- "Dívida da Prefeitura" no card; "dívida consolidada líquida" só em "Ver detalhes", explicada em uma frase: "dívida menos o dinheiro e os valores a receber que a Prefeitura tem".
- Sem sigla solta: "RCL" só com "receita corrente líquida" por extenso. Lei citada (Resolução do Senado e LRF) com link oficial; jurista-fiscal confirma o texto.
- Vocabulário da regra 24: "Ver detalhes", "Compartilhar", `eyebrow` e `caption` existentes; nada de "painel de risco" nem termo novo.
- "Como atualizamos": só cita a dívida quando o mart tiver linhas (sem descrição fixa).
