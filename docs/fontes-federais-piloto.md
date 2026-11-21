# Fontes federais do piloto (portal sem provedor municipal)

Portal com `provider: ''` (ex.: `itaperuna-rj`) roda só as fontes nacionais, que dependem do código IBGE:
`extract/run.py` e `load/run.py` pulam o ramo municipal (sem seed de órgãos, sem schema `raw_<provedor>`).
`make elt/{siconfi,siconfi-rgf,siope,siops,farmacia-sus}` e `make elt/saude-datasus` funcionam sem mudança.
`core/pipeline.py` (pipeline municipal) recusa portal sem provedor com mensagem clara.

## Farmácia SUS

- Código IBGE de 7 dígitos vira 6 (`330220`) antes de consultar a API; os dois formatos chegam ao mesmo resultado.
- API sem registros de estoque vira coleta `sem_dado`: não é falha e não é apagão (o estoque anterior permanece no raw e continua
  visível: a cobertura reflete esse estoque, e só mostra `sem_dado_na_fonte` quando não há estoque anterior nem falha mais recente que a coleta vazia). Zero estoque não afirma descumprimento: o município pode
  usar outro sistema.
- **Hórus**: o sistema deixa de ser usado por volta de 15/12/2026 (substituído pelo e-SUS AF); vigiar a fonte.
- `make elt/farmacia-sus-uf PORTAL=<slug>`: coleta estadual (todas as páginas do estoque de cada município da UF)
  em `raw_farmacia_sus.municipios_por_sistema`, por código IBGE e sem criar portais. Cada município aparece
  com todos os seus `sigla_sistema_origem`. A fonte `farmacia_sus_uf` está no catálogo (`sob_demanda`, não
  monitorada); a falha é registrada em `registro_coletas` sem afetar a coleta da farmácia do portal, e o
  `load` termina com código de saída 1 (como em qualquer fonte com falha). O mart
  `fct_farmacia_municipios_por_sistema` e `getFarmaciaMunicipiosPorSistema` mostram quantos municípios da UF têm
  estoque por sistema. A carga registra `WARNING` (só log) quando os municípios em `HORUS` caem em pelo menos 3 sem `SI_BNAFAR` subir o
  mesmo tanto (queda dos dois também dispara). Erro de API aborta a coleta estadual inteira; só resposta vazia
  vira `sem_estoque`, e o aviso mostra a variação de `sem_estoque` para o leitor separar migração de resposta vazia.
  O arquivo estadual fica em `farmacia_sus_uf/`, fora da pasta da farmácia do portal, para a falha de uma não
  bloquear a outra.
- **Notas operacionais (sem ação nesta story):** `make elt/saude-datasus` com 12 competências pode ser morto
  por memória (código 137) e precisou rodar mês a mês; e a coleta estadual ainda não tem agendamento, só roda
  quando nomeada.

## SIOPS (conferência dos 3 indicadores)

Itaperuna, 2021–2025 (bimestre 6): 2.1, 3.1 e 3.2 batem entre TABNET e a consulta por ano, com uma exceção:
3.1 de 2025 (TABNET 72,38 contra consulta 71,29), indicador que não é o mínimo e só gera aviso. O 3.2
(mínimo de saúde, EC 29) bate em todos os anos (2025: 32,07%). 2026 vem só pela consulta, no bimestre 4
(parcial); o TABNET ainda não o publica.

Cobertura de saúde do piloto: o SIOPS sai `completa` (`periodos_candidatos` de `fct_coletas_por_fonte` não precisa
estender para o SIOPS, que usa só tolerância de coleta). A seção fica `parcial` por `saude_producao`, cuja
última coleta local foi um mês sem publicação (0 linhas, `sem_dado_na_fonte`); uma carga completa de
`saude-datasus` reverte isso.

## Emendas federais (zip da CGU)

- **Fonte:** zip aberto de emendas parlamentares do Portal da Transparência (CGU), um único arquivo nacional de cerca de 50 MB, coletado semanalmente (`emendas_federais`, grupo semanal).
- **Não trazemos o nome do parlamentar (decisão do Julio):** os CSV da CGU trazem o autor da emenda (principal e PorFavorecido: "Código do Autor da Emenda" e "Nome do Autor da Emenda"; plano de trabalho: "Autor da Emenda"), mas o nome de uma pessoa ao lado de dinheiro público não entra no portal. O extrator só carrega as colunas listadas em `elt/fontes/emendas_federais.yml`, e o autor não está nelas. `elt/tests/test_emendas_federais_sem_autor.py` e `packages/db/src/queries/__tests__/emendas-federais-sem-autor.spec.ts` falham se qualquer coluna, modelo ou DTO de emendas federais ganhar campo de autor, parlamentar, deputado, senador ou relator, se texto livre for montado por concatenação de colunas, ou se um modelo dbt voltar a ler as tabelas antigas (`emendas`, `pagamentos_favorecido`, `stg_emendas_federais__emendas`). A palavra genérica "emenda parlamentar" no texto livre da Prefeitura não é escondida: não identifica ninguém.
- **Cache do zip:** o extrator guarda o zip do dia em `data/cache/emendas_federais/emendas_AAAA-MM-DD.zip` (na raiz do repositório). Reexecutar no mesmo dia, ou extrair outro portal, reaproveita esse arquivo em vez de baixar de novo.
- **Forçar novo download no mesmo dia:** apague o arquivo do dia (`rm data/cache/emendas_federais/emendas_*.zip`) e rode a extração de novo. Zip em cache que não abre é descartado e baixado outra vez, uma única vez; se o zip baixado também for inválido, a falha é `formato_mudou` e nada é carregado.
- **Limpeza:** zips de dias anteriores e arquivos `.part` órfãos são apagados a cada execução.
- **Favorecido:** nome e CNPJ de favorecido pessoa jurídica (inclusive empresário individual) podem ser exibidos como a fonte pública os publica; pessoa física fica fora do raw.
