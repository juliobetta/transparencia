# Diretriz de design da Story 28.8 (Sally, 2026-11-20)

Referência de padrão: `porciuncula-prefeitura` (cidade com dados do portal). Régua: `DESIGN.md`, `EXPERIENCE.md`. Nada de componente novo quando o padrão existe; elemento nu e papéis (`eyebrow`, `caption`, `stat-value-lg`), sem copiar `text-xs uppercase` solto.

## 1. Hero com valores em destaque
- Molde: `apps/web/app/[portalSlug]/licitacoes/page.tsx:146-190` (grade `sm:grid-cols-2`; `p.eyebrow` com a pergunta, `p.stat-value-lg.text-brand-text`, `p.caption`; números com `fmtCompact` de `@transparencia/ui`).
- `/licitacoes` sem provedor, nesta ordem: "Quantas licitações a Prefeitura declarou em {ano}?" (contagem; caption: valor estimado antes das licitações, sem as de orçamento sigiloso) e "Quanto a Prefeitura declarou ter pago em contratos em {ano}?" (caption: soma do que a Prefeitura declarou ter pago). Sem "Contratos declarados". O total "sem os valores em conferência" vai num `IndicatorPanel` abaixo, com o selo.
- `/emendas`: "Quanto de emendas federais chegou à cidade?" (recebido; caption: pela Prefeitura e pelos fundos municipais, em N emendas) e "Quanto a União diz ter pago?" (caption: pago segundo a União; não se soma ao recebido). A frase de régua do A1 fica como `caption` abaixo.
- Exceção registrada: EXPERIENCE pede um `stat-value-lg` por página; Porciúncula já usa dois no hero de licitações e o Julio pediu o mesmo padrão.

## 2. Tabelas, sem scroll horizontal
`DenseTable` com no máximo 4 ou 5 colunas no desktop; o resto vai para a linha expansível (resumo de 3 a 4 campos + "Ver detalhes" que abre o modal). Mobile: `renderMobileRow`, `hideCsvOnMobile`; a página nunca rola na horizontal.
- Licitações: Processo (1ª coluna, botão que abre o modal) · Objeto (2 linhas) · Modalidade · Publicação · Valor estimado (à direita). "Situação do valor" e sigilosa vão para o detalhe.
- Contratos (molde `contratos-servicos-vigentes-section.tsx`): Fornecedor (nome com CNPJ abaixo, ou "Pessoa física") · Objeto (2 linhas) · Vigência (assinatura até vencimento; o TCE traz as duas datas em todos os contratos de 2026) · Valor do contrato (à direita). Contrato nº, modalidade, pago e o selo vão para o detalhe. Barra "x% do valor do contrato foi pago" só em contrato sem o selo (com selo pode passar de 100%).
- Emendas: Emenda (1ª coluna, botão) · Tipo · Recebido (à direita). "Ano da emenda" e "Pago segundo a União" vão para o detalhe.
- "Quem recebeu na Prefeitura": `table` nua, `th` em `eyebrow`, `td` com papel `numeric`, sem zebra, `tfoot` com o total.

## 3. Modal de licitação do TCE
- Molde: `ModalDialog` de `components/licitacoes-em-andamento-section.tsx:854+`: `title` "Processo {número}", `subtitle` com a unidade gestora, `badge` de situação (Homologada quando há data de homologação), bloco de metadados em `border-line bg-line2 rounded-md border p-3.5` (Órgão/unidade, Modalidade, Publicação, Exercício), "Objeto integral" em caixa própria, três cartões de valor (Estimado, Homologado, Economia). Sem itens licitados (o TCE não traz).
- Dado ausente: "—" com caption. Sigilosa: "Orçamento sigiloso" no cartão de valor.
- Extrair o bloco de metadados e os cartões de valor do modal existente para componentes compartilhados em vez de recriar CSS.

## 4. "Ver detalhes" que abre texto
- Molde: `<details className="group">` de `licitacoes/page.tsx:222-230` (`ChevronDown` com `group-open:rotate-180`, rótulo "Ver detalhes" em `font-semibold text-ink`).
- Trocar o miolo de `components/detalhes-recolhiveis.tsx` por esse padrão, mantendo a API (um lugar só). O "Ver detalhes" que abre modal continua link sublinhado (regra do `expandable-row`).

## 5. Home
- "O que este portal cobre": estrutura de `components/mais-detalhes-section.tsx`, em UMA coluna (`grid-cols-1`, sem `md:grid-cols-3`): rótulo em semibold, nível como `caption`, `ChevronRight`. Linha sem dado: `div` em vez de `Link`, sem seta, texto em `mute`.
- Card de Saúde sem farmácia: barra do mínimo (Aplicado / Exigido por lei, a mesma de `/saude`) e fonte só SIOPS (sem BNAFAR/Hórus).
- Painel de Educação: posição no estado ("1º entre os municípios do estado") como `Indicator`, reaproveitando a classificação estadual do card IDEB.
- Emendas para todas as cidades: `CollapsibleSection` no fim da home, com resumo numérico no `summary` ("R$ X mi recebidos · N emendas") e a mesma tabela de emendas no corpo. `/emendas` segue como página inteira só no modo sem provedor, com redirecionamento para a home nas demais cidades.

## 6. `/saude` e `/educacao` sem dados do portal municipal
- Hero da saúde: sem "De onde vem o dinheiro" e "Tem o meu remédio..."; ponha "Quantos leitos e profissionais o SUS tem hoje?" na coluna ao lado do mínimo e suma a segunda linha (sem buraco).
- Seção sem dado do portal municipal: omitir inteira (título e caption), não mostrar "Sem lançamentos...". Vale para "Quanto do que o Fundo reservou...", "O que entrou", "Como mudou ao longo dos anos" e, na Educação, "Quanto do que a Prefeitura reservou... já foi pago?".
- "De onde vêm estes dados": só as fontes que alimentam a tela (SIOPS, CNES, Ministério da Saúde), sem "portal da Prefeitura".
- "Para fiscalizar": linha com o que temos: emendas federais da função Saúde/Educação (a fonte traz a função por emenda) e licitações do TCE da área.
- Dado: as licitações do TCE têm o nome da unidade gestora (ex.: "FUNDO MUN SAUDE ITAPERUNA", 11 licitações em 2026), então dá para filtrar por unidade. Os contratos do TCE só trazem o código "24" e só 21 de 109 têm número de processo: contratos por área ficam de fora (decisão b da Mary). Classificação unidade → área por seed/mapeamento, sem literais de tenant (Regra 23).

## 7. Radar Cívico sem dados do portal municipal
- `radar/view-model.ts:66` e `:123` usam "Contas e Indicadores em Plena Conformidade Histórica". Para portal sem provedor: `AlertBox type="info"`, título "Ainda não analisamos esta cidade", corpo "O Radar usa dados da própria Prefeitura, que ainda não estão neste site. Por isso não dá para dizer se há ou não alertas.", com links para Saúde, Educação e Licitações. Nunca `success`. `editor-cidadao` revisa.

## Decisões já tomadas (Julio, 2026-11-20)
Emendas: card/CollapsibleSection na home para todas as cidades; `/emendas` só sem provedor, redirecionando para a home nas demais. Contratos por área: não (só licitações e emendas por função). Filtro por ano em `/emendas` entra agora (ano do pagamento; o mart tem `mes_pagamento`). Tudo numa story só (28.8).

## Ordem sugerida
1. Compartilhados: accordion do `DetalhesRecolhiveis`, metadados e cartões de valor do modal, hero de dois valores. 2. `/licitacoes` e `/emendas`. 3. Home e Radar. 4. `/saude` e `/educacao`.
