# Validação visual da Story 28.7 (Sally, 2026-11-23)

Régua: `DESIGN.md`, `EXPERIENCE.md`, `diretriz-design-28-9.md`, `diretriz-design-28-10.md`. Leitura de código (sem capturas): o que está abaixo é risco de layout e de texto, a confirmar com as páginas de Miracema, Laje do Muriaé, Italva, Aperibé e Bom Jesus.

## Alto
1. **Caixa com livres negativos quebra a barra** (`components/saldo-caixa-entidades-section.tsx:200-210`, `components/barra-composicao-saldo.tsx:31-35`). Com livres de -R$ 35 mi, vinculados de R$ 48 mi e total de R$ 13 mi, a conta dá livres -272% e vinculados 372%: largura negativa (ignorada) e legenda com percentuais sem sentido.
   - Quando livres < 0 ou vinculados > total: **sem barra proporcional** e sem percentuais. Frase em `p` normal: "Os recursos com destino obrigatório (R$ 48 mi) superam o dinheiro em caixa (R$ 13 mi). Por isso o que sobra de uso livre aparece negativo (-R$ 35 mi)." Os três valores em reais ficam visíveis. Nada de `warn` vermelho: é fato contábil possível, não acusação.
   - A Amelia ajusta o cálculo (`percentualLivresGeral` e `percentualVinculadosGeral`) para devolver `null` nesse caso; a UI só decide mostrar a barra quando os dois são válidos (0 a 100).
2. **Home sem dado de pessoal confiável: texto de duas coisas numa linha** (`lib/situacao-cidade.ts:453-454`). O card concatena os valores enviados e a nota num único `p`, e a nota longa fica no peso do texto principal. Separar: `linhaComplementar` = só a frase dos valores; a nota vai como `caption` logo abaixo (como as notas das 28.9 e 28.10). Evita bloco denso no lado direito do card.

## Médio
3. **Card "Gasto com pessoal" com "Dado a conferir"** (`lib/situacao-cidade.ts:520-535`, `components/situacao-cidade-section.tsx`).
   - Manchete em texto (não número) tem peso visual diferente do `stat-value` dos outros cards; usar a mesma classe da manchete, sem `brand`: tom neutro, sem verde nem vermelho (sem veredito).
   - Sem `complemento` ("da receita") e sem medidor, o lado direito fica com a linha e a nota: conferir que a coluna esquerda não fica com buraco (regra da 28.9: o card segue em duas colunas no `md`; se a coluna direita ficar só com texto, ela some e a esquerda ocupa a linha inteira, como nos cards sem detalhe).
   - A `notaOrigem` ("Número oficial do RGF…; não é calculado por nós") fica; ela confirma que o valor é do ente.
4. **`/pessoal` sem provedor no mesmo estado** (`pessoal-sem-provedor.tsx:~81-96`): manchete "Dado a conferir" em `stat-value-lg`, sem `text-brand-text` (cor de veredito); os valores em reais em `p` normal; nota em `caption`. Sem tendência, sem barra.
5. **`SecaoSemDadoNoAno`** (`components/secao-indisponivel.tsx:35-60`): hierarquia = `h1` da seção, `p` com a frase, depois os dois links na mesma linha ("Ver o último ano com dado ({ano})" e "Voltar à página da cidade"), links nus (regra de elemento nu). Sem botão, sem ícone novo.
6. **Saúde e educação no ano corrente com dado só do ano anterior.** Proposta: mesmo padrão de `/pessoal`: sem `?ano=`, abrir no ano mais recente com dado e redirecionar (o seletor de ano segue o ano aberto, regra `feedback-seletor-de-ano-fora-do-conteudo`); com `?ano=` explícito sem dado, `SecaoSemDadoNoAno`. Evita seção vazia. A Amelia estende `resolverAnoDaSecao` (`lib/ano-padrao-secao.ts`) a SIOPS e SIOPE.

## Baixo / acabamento
7. **Nomes longos.** "Bom Jesus do Itabapoana" no seletor da sidebar: `max-w-[200px]` com `truncate` (`global-sidebar.tsx:213-219`). Está certo para não quebrar a linha, mas o nome some. Colocar o nome completo em `title` e no `aria-label`; no `h1` e nos cards deixar quebrar (sem `truncate`).
8. **13 cidades na lista da home e da sidebar.** Ordem alfabética estável (já vem do cadastro, sem lista fixa, Regra 23). Busca só quando a lista passar de ~15 itens; o campo "Municípios Integrados" fica como está até lá. Quando a 28.12 trouxer 92 cidades, a lista vira busca com campo e agrupa por região (outra diretriz).
9. **Rótulos de série.** A célula "a conferir" (constante `celula` em `lib/dado-a-conferir.ts`) não tem uso hoje: não criar série com percentual só para usá-la.

## O que a Amelia ajusta agora
Itens 1, 2, 3 (tom da manchete), 4 e 6. Itens 5 e 7 se já não estiverem assim. Os itens 8 e 9 ficam anotados para a 28.12.

## Não verificado
Sem capturas de tela: o equilíbrio das duas colunas (item 3) e a quebra do nome longo (item 7) precisam ser vistos no navegador, em desktop e em mobile.
