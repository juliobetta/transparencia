---
title: 'Seletor de cidades organizado por estado e região'
type: 'feature'
created: '2026-12-01'
status: 'ready-for-dev'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/planning-artifacts/epics.md'
  - '{project-root}/DESIGN.md'
  - '{project-root}/EXPERIENCE.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** com 92 cidades cadastradas (e outros estados depois), a lista plana do sidebar, da topbar e da home `/` não é mais intuitiva para o cidadão achar a própria cidade.

**Approach:** um único componente de seleção, usado nos três lugares, que agrupa as cidades por estado e por região (mesorregião do IBGE) e tem busca por nome. UF, região e ordem vêm do cadastro por `getAllPortais()`; nada é fixo no código.

**Decisões do Julio (2026-12-01, mockup aprovado):** região = **mesorregião** do IBGE; nova coluna `regiao` no seed, preenchida pelo `registrar-municipios` e por carga única para as 92 cidades já cadastradas; chega em `getAllPortais()` como `regiao`. Mockup: https://claude.ai/artifact/UM8ceqhvNAQwjqXm32hy8F (referência visual e de comportamento).

## Boundaries & Constraints

- **Regra 23:** nenhuma sigla de UF, nome de região ou cidade no código; sem quantidade presumida; cadastro vazio mostra estado neutro (“Municípios Integrados”, ícone cívico neutro).
- **Regra 2:** agrupar e ordenar por UF e região é lógica de dados: fica em `@transparencia/db` (função pura sobre a lista de portais, exportada e testada). A UI só renderiza e filtra pelo texto digitado.
- **Regra 25/DESIGN.md:** elemento nu primeiro; botões pelo componente `Button` de `packages/ui`; sem sombra; controles `rounded-md`; alvo de toque mínimo de 44 px; tokens, sem `slate-*`/`gray-*`.
- **Regra 27:** a home pergunta “Qual é a sua cidade?”; textos em linguagem comum (editor-cidadão); nenhum jargão (“mesorregião” aparece como “região” para o cidadão).
- **Regra 9/10:** colunas e DTOs com nome claro (`regiao`, não `reg`); a UI traduz.
- **Fora do escopo:** mudar rotas, o corte de busca existente por cidade na home além do necessário, a story de “Cidade360”, pedido de cidade nova (reusa o `CityInterestBlock` existente).
- Pinned versions; sem dependência nova de UI (nada de biblioteca de combobox).
- Banco local; sem execução em produção (Regra 15). A carga única em produção é pendência de deploy, registrada no spec, só com autorização do Julio.

## Dados: coluna `regiao`

1. **Seed:** `elt/transform/seeds/seed_portais.csv` ganha `regiao` no fim de `SEED_COLUMNS` (`elt/scripts/registrar_municipio.py`), texto com o nome da mesorregião (ex.: o nome vindo do IBGE, com acento). Coluna vazia é válida (cidade sem região).
2. **`registrar-municipios`:** grava `regiao` em dois caminhos. Em lote por `--mesorregiao`, o nome vem do próprio retorno do IBGE; em `--cod-ibge` avulso, de `localidades/municipios/{id}` (`microrregiao.mesorregiao.nome`). Falha da API não pode gravar região errada: grava vazio e avisa no log. O `build_portal_yml` não muda se `regiao` não for lido de lá (confirmar).
3. **Carga única das 92 existentes:** script idempotente (modo do `registrar_municipio.py` ou script irmão, a critério da implementação) que, para cada linha do seed com `cod_ibge` e `regiao` vazia, consulta o IBGE e preenche; não sobrescreve valor já preenchido; `--dry-run` lista o que mudaria. Rodar localmente e commitar o seed atualizado. Resultado esperado no RJ: 6 regiões (30, 16, 14, 13, 10 e 9 cidades) somando 92.
4. **dbt:** `dim_portais` expõe `regiao` (contrato/schema atualizado, `regiao` pode ser nula); `seed_portais` com teste de que, quando preenchida, não tem espaços sobrando.
5. **`@transparencia/db`:** `PortalConfig` ganha `regiao?: string`, lido em `parseRowToPortalConfig`; `getAllPortais()` continua ordenado por nome, sem alterar a ordem existente.

## Componente único

`packages/ui`: `CitySelector` com três apresentações do mesmo núcleo (`variant`: `page` | `popover` | `sheet`). Sem estado de cidade próprio: recebe `portais`, `selectedSlug`, `onSelect` (ou links, na home).

**Núcleo (lógica pura em `@transparencia/db`):** `groupPortaisByUfAndRegiao(portais)` devolve UFs ordenadas (pt-BR) → grupos de região ordenados → cidades ordenadas. Regras: cidade sem `regiao` vai para o grupo “Outras cidades” da própria UF; região com **uma** cidade e UF com uma cidade não geram cabeçalho vazio (a cidade aparece direto, com a sigla da UF); o filtro de estados aparece sempre, inclusive com uma UF só (decisão do Julio em 2026-12-01, depois do mockup); lista vazia devolve estrutura vazia. A UF vem de `uf`; os nomes de grupo vêm de `regiao`. Busca normalizada sem acento e sem diferenciar maiúsculas (função também no pacote, testada).

**Comportamento (igual ao mockup):**
- Botões de estado sempre visíveis (também com uma UF só) (`aria-pressed`) no topo; abre na UF da cidade atual. Com busca ativa, procura em todas as UFs e mostra a sigla ao lado da cidade.
- `popover`/`sheet`: uma linha por região (botão com `aria-expanded` e contagem); só as cidades das regiões abertas entram no DOM; a região da cidade atual abre sozinha; com busca, tudo que combina fica aberto, com o trecho encontrado marcado e a região ao lado do nome.
- `page` (home): regiões sempre abertas na UF escolhida, como lista de links para a cidade.
- Estado vazio da busca: texto com a grafia digitada, botão “Ver todas as cidades” e o caminho para pedir a cidade.
- Cidade atual: marcada com o texto “Cidade atual” (não só cor ou negrito).
- Nomes longos quebram em duas linhas, nunca cortam (ex.: “São José do Vale do Rio Preto”).
- O seletor substitui o `<select>` nativo do sidebar/topbar (`packages/ui/src/components/sidebar.tsx`) e a lista da home (`apps/web/app/municipal-landing-client.tsx`); a regra atual de só mostrar busca a partir de 5 cidades continua (`<5` cidades: lista simples sem busca nem região).
- Celular: botão da topbar abre a folha abaixo da barra, com foco no campo de busca, botão “Fechar” de 44 px, rolagem só dentro da folha e rolagem da página travada atrás.

## Acessibilidade

Padrão de navegação por disclosure (não `combobox` com grupos): campo de busca com rótulo visível, botões de UF (`aria-pressed`), botão de região (`aria-expanded`, `aria-controls`, contagem no nome acessível), um botão por cidade. Teclado: seta para baixo no campo vai à primeira opção visível; setas sobem e descem; Home/End; Esc fecha o popover/folha e devolve o foco ao botão que abriu; Enter escolhe. Região `aria-live="polite"` anuncia “N cidades encontradas” (ou vazio). `popover` com `role="region"` e rótulo; `sheet` com `role="dialog"`, `aria-modal` e foco preso até fechar. Foco visível com o anel do DESIGN.md; contraste AA nos dois temas.

## Custo de renderização

Sem virtualização na v1. Fechado: uma linha por região. Aberto: só as cidades das regiões abertas. Agrupamento é um `reduce` único sobre a lista que já vem do servidor, memoizado por `portais`. **Critério para reavaliar (virtualizar ou paginar):** abrir uma região ou buscar com resultado acima de **150 cidades** no mesmo grupo travar a entrada de texto (medido no teste de desempenho abaixo: mais de 100 ms de atraso por tecla com a lista sintética de ~500 cidades em uma UF) ou o portal passar de ~2.000 cidades. Se o limite for atingido, abrir story de dívida técnica, não mexer na v1.

## Acceptance Criteria

1. **Given** o cadastro com as 92 cidades do RJ, **When** a home abre, **Then** pergunta “Qual é a sua cidade?”, mostra o filtro de estados (um botão, RJ, com a contagem) e 6 grupos de região com a contagem de cidades, sem cabeçalho de UF.
2. **Given** cidades de mais de uma UF, **When** o seletor abre, **Then** há um botão por UF, abre na UF da cidade atual, e escolher outra UF troca os grupos.
3. **Given** uma UF com uma só cidade, **Then** a cidade aparece com a sigla da UF, sem cabeçalho de região vazio.
4. **Given** cidade sem `regiao`, **Then** ela aparece em “Outras cidades” da UF, nunca com cabeçalho vazio ou “undefined”.
5. **Given** cadastro vazio, **Then** a home e os seletores mostram “Municípios Integrados” e o ícone cívico neutro, sem cidade específica.
6. **Given** busca por “sao joao”, **Then** acha “São João da Barra” e “São João de Meriti” (dados do cadastro), com a região de cada uma ao lado; busca sem resultado mostra o estado vazio com “Ver todas as cidades”.
7. **Given** o sidebar, a topbar desktop e a topbar celular, **Then** os três usam o mesmo componente e a mesma regra de agrupamento (um teste de paridade com a mesma lista de portais nos três).
8. **Given** teclado só, **Then** é possível abrir, buscar, navegar, escolher e fechar sem mouse; o foco volta ao botão de abertura ao fechar com Esc.
9. **Given** leitor de tela, **Then** a contagem de resultados é anunciada, a cidade atual é identificada em texto e cada região informa expandida/recolhida.
10. **Given** a lista sintética de ~490 cidades, **Then** a primeira renderização fechada desenha uma linha por região e a digitação na busca não excede o limite da seção de custo.
11. **Given** as 92 cidades do seed, **Then** todas têm `regiao` preenchida após a carga única, a soma dos grupos do RJ é 92, e rodar a carga de novo não altera nenhuma linha.
12. **Given** `registrar-municipios` para um município novo, **Then** a linha do seed já nasce com `regiao`.
13. **Given** a revisão multi-tenant (Regra 23), **Then** o diff não contém sigla de UF, nome de região ou nome de cidade em código de produção (testes usam dados sintéticos).

</frozen-after-approval>

## Testes

- **`@transparencia/db` (vitest, paridade):** `groupPortaisByUfAndRegiao` com: lista vazia; 1 UF e 92 cidades sintéticas em 6 regiões; 2 UFs; UF com 1 cidade; região com 1 cidade; cidade sem região; ordenação pt-BR com acento; nomes sintéticos com “de”, “da”, apóstrofo e longos (> 40 caracteres). Função de busca sem acento. Todos os nomes de UF e região dos testes são inventados (ex.: “UF-A”, “Região 1”) para provar a Regra 23.
- **`packages/ui` / `apps/web` (testing-library):** os cenários dos ACs 1 a 9 renderizando `CitySelector` nas três variantes; teclado (setas, Home, End, Esc, foco de retorno); `aria-live`; ausência de `<select>` nativo; teste de guarda de tokens (sem `slate-*`/`gray-*`).
- **Desempenho:** teste com ~500 cidades sintéticas em uma UF: tempo de agrupar e de filtrar abaixo do limite, e contagem de nós no DOM com tudo fechado igual ao número de regiões.
- **ELT (pytest):** `registrar_municipio` grava `regiao` em lote e avulso (IBGE simulado); falha da API grava vazio e avisa; carga única preenche só vazios e é idempotente; `--dry-run` não escreve.
- **dbt:** `dim_portais` expõe `regiao`; teste do seed.
- Após a implementação: `make test`, `make check`, `make test/ts`, `pnpm typecheck`.

## Pendências e riscos

- **Produção:** `dim_portais` em produção precisa receber o seed novo depois do merge; só com autorização do Julio (Regra 15). O `dbt seed` simples **falha** onde a tabela já existe (`column "regiao" of relation "seed_portais" does not exist`, visto no banco local): rodar o seed com **full refresh** (`make dbt/seed SELECT=seed_portais FULL_REFRESH=1`) e depois `make dbt/run SELECT=dim_portais`. Sem isso o seed fica como está, `dim_portais` não ganha `regiao` e o seletor põe todas as cidades em “Outras cidades”.
- **Mesorregião aposentada pelo IBGE (2017):** a API ainda a serve; se sair do ar, a coluna já preenchida segue valendo e só o cadastro de cidade nova precisa de outra fonte. Risco aceito pelo Julio ao escolher a mesorregião.
- Nomes de mesorregião do IBGE são técnicos (“Metropolitana do Rio de Janeiro”); na UI aparecem como estão, sem o rótulo “mesorregião”.

## Revisões (planning)

- **Mary (análise):** a decisão de região tem lastro nos dados medidos (RJ: 6 regiões de 9 a 30 cidades, soma 92; intermediária daria 5 grupos de 12 a 26 com nomes de polo). A coluna é a menor mudança que atende o pedido e não cria dependência de rede em tempo de renderização. Ponto de atenção: cidades sem região (cadastro novo com falha do IBGE) precisam de destino definido, coberto no AC 4.
- **Editor-cidadão (texto):** pergunta “Qual é a sua cidade?” aprovada; “Cidade atual”, “Ver todas as cidades” e “N cidades encontradas” são linguagem comum; “Outras cidades” no lugar de “Sem região”; a palavra “mesorregião” não aparece para o cidadão; estado vazio diz o que fazer (conferir a grafia ou pedir a cidade), sem culpar quem digitou.
- **Jurista-fiscal:** não se aplica (sem texto legal ou indicador fiscal).
