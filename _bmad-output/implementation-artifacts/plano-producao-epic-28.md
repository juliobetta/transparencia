# Plano de produção da Epic 28 (92 cidades do RJ, ComprasGov, seletor de cidades)

**Este documento não executa nada.** Tudo o que existe até aqui foi rodado só no banco local (portas 5544 e 5545). Cada passo em produção precisa de autorização explícita do Julio, passo a passo (Regra 15), e nunca com `DATABASE_URL_REMOTE` por conta do agente. Substitui, para o fechamento da epic, o `plano-producao-28-12.md` (que continua valendo para as medições e os riscos da 28.12).

Estado de partida: `feature/epic28` com as stories 28.1 a 28.19 mescladas, sem push. A integração para `dev` é por PR.

## 1. Antes de qualquer coisa (Julio, no ambiente local)

1. `make db/backup` e depois `make db/test/build`, `make test/ts` e `pnpm typecheck` (o `db/test/build` apaga o banco local).
2. `make check` e `make test` (Python) numa máquina sem outra suíte rodando.
3. Medir, e registrar o número aqui: `next build` com 92 portais (a máquina estava em swap quando tentamos), TTFB e queries da página mais pesada (Rio de Janeiro), tamanho do banco e do backup, `llms.txt` e `llms-full.txt` (o `llms.txt` tinha cerca de 95 KB antes das cidades grandes; regerado com as 92 cidades) e sitemap (1.017 URLs calculadas).
4. Conferir no navegador, em claro e escuro, desktop e celular: home, seletor de cidades (sidebar, topbar, home), `/farmacia` em cidade com muitas unidades (Niterói, Rio), RPPS de Campos, `/saude`, `/licitacoes` em cidade só com ComprasGov e uma com API completa, e a página 404 (`/test`, `/niteroi-rj/xyz`).
5. PR de `feature/epic28` para `dev`; o build da Vercel valida o portal. Só então seguir.

## 2. Mudanças de esquema que exigem ação em produção

| Item | O que muda | Ação |
|---|---|---|
| `seed_fontes_coleta` | coluna `prazo_regua_dias` (60 em SIOPS e SIOPE) | `dbt seed --full-refresh` desse seed |
| `seed_lacunas_conhecidas` | coluna `condicao_de_aplicacao` e lacunas novas (`rgf_ausente`, `tce_estadual_sem_registros`, `compras_somente_comprasgov`, `compras_pncp_e_comprasgov`) | `dbt seed --full-refresh` desse seed |
| `seed_portais` | coluna `regiao` (mesorregião) e 92 cidades | `dbt seed --full-refresh` e carga única da região nas cidades que já existem (idempotente, com `--dry-run`) |
| `raw_comprasgov` | schema novo com tabela de controle (`arquivos`) | criado pelo extrator na primeira carga; conferir permissões do usuário de carga |
| `fct_licitacoes_itens` | coluna `preco_inconsistente`; desconto fora de ±1000% vira nulo | `dbt run` normal (marts são tabelas reconstruídas) |
| `fct_pncp_cobertura_compras` | mart novo (`pncp_completo`, `somente_comprasgov`, `portal_proprio`) | `dbt run` normal |

Mesmo `seed` com coluna nova **não** funciona sem `--full-refresh`. Não rodar `--full-refresh` em seed que não mudou.

## 3. Ordem em produção (uma etapa por autorização)

1. **Backup** do banco de produção e teste de restauração em cópia (procedimento do provedor; `make db/backup` é local). Espaço em disco: tamanho esperado mais 30% de folga.
2. **Só leitura**: conferir o resíduo da MSC (`siconfi_msc_patrimonial` com `cod_ibge = 3303401` sob `natividade-rj`; no local eram 12.311 linhas, de um cadastro antigo). Qualquer limpeza é decisão do Julio, na janela, com backup e contagem esperada.
3. **Deploy do código** (merge da PR em `dev` e `main`, na ordem do release do projeto). O cron `0 23 * * 0` do ComprasGov e os demais só ligam com `INGESTION_SCHEDULE_ENABLED=true`; deixar desligado até o passo 7.
4. **Seeds** com `--full-refresh` dos três seeds da seção 2, na janela, e `dbt run` + `dbt test`.
5. **Carga de dados das cidades novas.** Não existe passo automático "do local para produção": a extração roda contra o banco alvo (exige `DATABASE_URL` de produção, com autorização) ou se restaura só as tabelas raw das cidades novas a partir do local. Decidir com o Julio qual caminho. Pastas das levas B a E das cidades grandes: recarregar com o código novo do loader (o loader antigo não registrava a coleta com sufixo de fonte).
6. **ComprasGov**: primeira carga completa (2021-08 a mês corrente; meses anteriores não existem na fonte), cerca de 3 GB de download, 20 a 30 min, retomável; `DRY_RUN=1` antes. Depois `dbt run`.
7. **Ligar os crons** (`INGESTION_SCHEDULE_ENABLED`): conferir o primeiro domingo; os demais grupos permanecem como estão.
8. **Relatório de qualidade** por onda com os 7 CSVs de classificação e as exceções (`excecoes-28-12.csv`) e decisão cidade a cidade (`publica`, `publica_por_excecao`, `carregada_nao_publicada`). O veredito depende da data de referência: gerar no mesmo dia do `dbt run`.
9. **Smoke test em produção** (só leitura): 3 cidades (uma pequena sem provedor, uma grande, uma com portal municipal), seletor, 404, sitemap e `llms.txt`.

## 4. Reversão

- Cidade que falha na régua não é apagada: fica carregada e fora do ar.
- Degradação do banco (disco ou tempo do `dbt run`): parar antes do próximo passo e restaurar o backup do passo 1.
- Seed com `--full-refresh` é reversível pelo backup; o ComprasGov isola dados em `raw_comprasgov`, e a carga é idempotente por mês.
- Não alterar `itaperuna-rj`, `porciuncula_prefeitura`, `natividade_prefeitura` nem os slugs migrados da 28.11 sem plano próprio.

## 5. Pendências conhecidas e riscos aceitos

- **`saude_datasus`**: FTP instável há dias (agora Julio diz que voltou). Recarregar leitos, profissionais, SIA e SIH das cidades sem dado (hoje 6 sem leitos; SIA e SIH com menos cidades, pode ser normal). Fora da régua, não bloqueia.
- **Farmácia**: sem dado em 8 cidades (Meriti, Magé, Belford Roxo, Nova Iguaçu, São Gonçalo, Cabo Frio, Duque de Caxias, Campos); conferir na fonte se publicam estoque; Rio com 3 linhas.
- **Frescor do PNCP por origem**: mistura API e ComprasGov; o ComprasGov pode esconder atraso da API numa cidade (risco aceito; uma fonte própria seria story à parte).
- **ComprasGov só traz compras do próprio sistema** (Petrópolis 12%, Meriti, Magé e Cabo Frio 0% medidos): a tela avisa. Consórcios (esfera N) e unidade subrogada ficam fora.
- **Prazos da régua**: `prazo_regua_dias = 60` para SIOPS e SIOPE é parâmetro metodológico, sem base legal verificada (LC 141/2012 art. 39 §3º delega ao Ministério da Saúde; prazo do SIOPE não verificado). Reavaliar a partir de 30/12/2026 (37 cidades de SIOPS e 54 de SIOPE vencem) e 01/03/2027. Sete cidades bloqueadas na régua para reavaliar nessa data: carapebus, carmo, mendes, macuco, quatis, laje-do-muriae, miracema.
- **Mesorregião** foi aposentada pelo IBGE em 2017 (risco aceito na 28.18); revisar se outros estados entrarem.
- **TCM-RJ**: o Rio está no TCM, não no TCE; a tela mostra lacuna neutra. Fonte do TCM é story futura.
- **Achados soltos**: Magé pessoal 2022 q3 com despesa negativa (−468,6 mi) sem marca `dado_a_conferir`; Quissamã caixa jun/2023; seção "Rodada por cidade e fonte" do relatório com contagens contaminadas da leva A (regerar).
- **Aviso no console da 404** ("script tag" do script anti-flash do tema): já existia; não bloqueia.
- **Sem revisor humano**: textos jurídicos e contábeis passaram por jurista-fiscal, contador-publico e editor-cidadão aplicados pelas regras; nenhum substitui advogado ou contador (CRC).

## 6. Depois de produção

Marcar `epic-28` como `done` no `sprint-status.yaml`, rodar a retrospectiva (opcional) e abrir as stories das pendências acima que o Julio quiser priorizar.
