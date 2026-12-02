SRC = elt

.PHONY: install-uv install type-check lint lint/ruff lint/fix format format/check check test verify pipeline pipeline/extract pipeline/load elt/extract elt/extract-csv elt/load elt/load-csv elt/siconfi elt/siconfi-rgf elt/siope elt/siops elt/emendas-estaduais elt/registrar-municipios elt/national-sources elt/atualizar-fontes elt/copiar-raw elt/relatorio-qualidade elt/saude-datasus elt/inep-censo elt/pncp elt/comprasgov r2/pull r2/push dbt/deps dbt/run dbt/seed dbt/test dbt/debug dbt/compile dbt/docs dev build lint/ts test/ts digest/send digest/dry-run bot/post bot/dry-run push/send push/dry-run db/init-roles db/test/build db/backup db/restore-raw docker/elt/build docker/elt/run

# SETUP TASKS

install-uv:
	@command -v uv >/dev/null 2>&1 || { echo "Installing uv..."; curl -LsSf https://astral.sh/uv/install.sh | sh; }

install: install-uv
	cd elt && uv sync --group dev

# CODE QUALITY TASKS

type-check:
	uv run --project elt mypy $(SRC) --ignore-missing-imports

lint: lint/ruff

lint/ruff:
	uv run --project elt ruff check $(SRC)

lint/fix:
	uv run --project elt ruff check --fix $(SRC)

format:
	uv run --project elt ruff format $(SRC)

format/check:
	uv run --project elt ruff format --check $(SRC)

check: lint format/check type-check

# TESTS

test:
	uv run --project elt pytest -v

# PORTÃO DE QUALIDADE UNIFICADO (PARIDADE LOCAL ↔ CI)
verify: check test db/test/build lint/ts test/ts build

# PIPELINE

pipeline/extract:
	PORTAL_SLUG=$(or $(PORTAL),$(error PORTAL is required. Usage: make $@ PORTAL=<slug>)) uv run --project elt python -c "from elt.core.pipeline import extract_only; extract_only(years=$(if $(YEARS),[$(YEARS)],None))"

pipeline/load:
	PORTAL_SLUG=$(or $(PORTAL),$(error PORTAL is required. Usage: make $@ PORTAL=<slug> [DIR=...])) uv run --project elt python -c "from elt.core.pipeline import load_from_dir; load_from_dir('$(DIR)')"

# ELT — extract/load separados por portal

elt/extract:
ifndef PORTAL
	$(error PORTAL is required. Usage: make elt/extract PORTAL=<slug> [YEARS="2024 2025"] [ONLY=DespesasGerais])
endif
	PYTHONPATH=. uv run --project elt python elt/extract/run.py --portal $(PORTAL) $(if $(YEARS),--years $(YEARS)) $(if $(ONLY),--only $(ONLY))

elt/load:
ifndef PORTAL
	$(error PORTAL is required. Usage: make elt/load PORTAL=<slug> [DIR=data/raw_runs/20250101_120000])
endif
	PYTHONPATH=. uv run --project elt python elt/load/run.py --portal $(PORTAL) $(if $(DIR),--dir $(DIR))

elt/extract-csv:
ifndef PORTAL
	$(error PORTAL is required. Usage: make elt/extract-csv PORTAL=<slug>)
endif
	PYTHONPATH=. uv run --project elt python elt/extract/fiorilli/receitas_downloader.py --portal $(PORTAL)

elt/load-csv:
ifndef PORTAL
	$(error PORTAL is required. Usage: make elt/load-csv PORTAL=<slug>)
endif
	PYTHONPATH=. uv run --project elt python elt/load/fiorilli/receitas_loader.py --portal $(PORTAL)

elt/siconfi:
ifndef PORTAL
	$(error PORTAL is required. Usage: make elt/siconfi PORTAL=<slug> [YEARS="2024 2025"])
endif
	PYTHONPATH=. uv run --project elt python elt/extract/siconfi_msc.py --with-db --portal $(PORTAL) $(if $(YEARS),--years $(YEARS))

elt/siconfi-rgf:
ifndef PORTAL
	$(error PORTAL is required. Usage: make elt/siconfi-rgf PORTAL=<slug> [YEARS="2024 2025"])
endif
	PYTHONPATH=. uv run --project elt python elt/extract/run.py --portal $(PORTAL) $(if $(YEARS),--years $(YEARS)) --only siconfi_rgf
	PYTHONPATH=. uv run --project elt python elt/load/run.py --portal $(PORTAL)

elt/siope:
ifndef PORTAL
	$(error PORTAL is required. Usage: make elt/siope PORTAL=<slug> [YEARS="2024 2025"])
endif
	PYTHONPATH=. uv run --project elt python elt/extract/run.py --portal $(PORTAL) $(if $(YEARS),--years $(YEARS)) --only siope
	PYTHONPATH=. uv run --project elt python elt/load/run.py --portal $(PORTAL)

elt/siops:
ifndef PORTAL
	$(error PORTAL is required. Usage: make elt/siops PORTAL=<slug> [YEARS="2024 2025"])
endif
	PYTHONPATH=. uv run --project elt python elt/extract/run.py --portal $(PORTAL) $(if $(YEARS),--years $(YEARS)) --only siops
	PYTHONPATH=. uv run --project elt python elt/load/run.py --portal $(PORTAL)

elt/inep-censo:
ifndef PORTAL
	$(error PORTAL is required. Usage: make elt/inep-censo PORTAL=<slug> [YEARS="2023 2024"] [DRY_RUN=1])
endif
	PYTHONPATH=. uv run --project elt python elt/extract/inep_censo.py --portal $(PORTAL) $(if $(YEARS),--years $(YEARS)) $(if $(DRY_RUN),--dry-run)

# Atualiza em fases as fontes nacionais (banco local). Ex.: make elt/atualizar-fontes DRY_RUN=1
elt/atualizar-fontes:
	PYTHONPATH=. uv run --project elt python elt/scripts/atualizar_fontes_nacionais.py $(if $(PORTAIS),--portal $(PORTAIS)) $(if $(FONTES),--fonte $(FONTES)) $(if $(WORKERS),--workers $(WORKERS)) $(if $(LOG),--log $(LOG)) $(if $(DRY_RUN),--dry-run)

# Copia o raw local para outro banco (DESTINATION_DATABASE_URL). Dry-run por padrão; escrever exige EXECUTAR=1.
# Cidades: PORTAIS="slug-uf ..." ou TODAS=1 (cadastro inteiro, explicito). Ex.: make elt/copiar-raw PORTAIS="slug-uf" [SCHEMAS="raw_siconfi"] [LIMIT=10] [EXECUTAR=1] [ALLOW_REMOTE=1]
elt/copiar-raw:
	PYTHONPATH=. uv run --project elt python elt/scripts/copiar_raw.py $(if $(PORTAIS),--portal $(PORTAIS),$(if $(TODAS),--todas,$(if $(or $(VERIFY),$(REVERT_LOG)),--todas,$(error PORTAIS ou TODAS=1 e obrigatorio: nada de copiar o cadastro inteiro por omissao)))) $(if $(SCHEMAS),--schema $(SCHEMAS)) $(if $(LIMIT),--limit $(LIMIT)) $(if $(EXECUTAR),--executar) $(if $(VERIFY),--verify) $(if $(PRINT_DDL),--print-ddl) $(if $(REVERT_LOG),--revert-from-log $(REVERT_LOG)) $(if $(ALLOW_REMOTE),--allow-remote) $(if $(COPY_LOG),--log $(COPY_LOG))

elt/emendas-estaduais:
	PYTHONPATH=. uv run --project elt python elt/extract/emendas_estaduais.py $(if $(FONTE),--fonte $(FONTE)) $(if $(DRY_RUN),--dry-run)

elt/pncp:
	PYTHONPATH=. uv run --project elt python elt/extract/pncp.py --with-db --cnpj $(or $(CNPJ),$(error CNPJ is required. Usage: make elt/pncp CNPJ=<cnpj da prefeitura> COD_IBGE=<codigo ibge> [MODO=incremental])) --cod-ibge $(or $(COD_IBGE),$(error COD_IBGE is required)) $(if $(MODO),--modo $(MODO))

elt/comprasgov:
	PYTHONPATH=. uv run --project elt python elt/extract/comprasgov.py $(if $(DESDE),--desde $(DESDE)) $(if $(ATE),--ate $(ATE)) $(if $(COD_IBGE),--cod-ibge $(COD_IBGE)) $(if $(DRY_RUN),--dry-run)

# Cadastro de municípios novos (tenant `nome-uf`, seed, yml e brasão). Sempre rode antes com DRY_RUN=1 e confira a tabela.
# Uso: make elt/registrar-municipios MESORREGIAO=<id> [COD_IBGE="<código> ..."] [POPULACAO_MAXIMA=<n>] [POPULACAO_MINIMA=<n>] [COMPLETAR_BRASOES=1] [DRY_RUN=1]
elt/registrar-municipios:
ifeq ($(MESORREGIAO)$(COD_IBGE),)
	$(error MESORREGIAO e/ou COD_IBGE e obrigatorio. Usage: make elt/registrar-municipios MESORREGIAO=<id> DRY_RUN=1)
endif
	PYTHONPATH=. uv run --project elt python elt/scripts/registrar_municipio.py $(if $(MESORREGIAO),--mesorregiao $(MESORREGIAO)) $(if $(COD_IBGE),--cod-ibge $(COD_IBGE)) $(if $(POPULACAO_MAXIMA),--populacao-maxima $(POPULACAO_MAXIMA)) $(if $(POPULACAO_MINIMA),--populacao-minima $(POPULACAO_MINIMA)) $(if $(COMPLETAR_BRASOES),--completar-brasoes) $(if $(DRY_RUN),--dry-run)

# Rodada de extract + load das fontes nacionais e estaduais dos tenants sem provedor municipal, por cidade e fonte.
# Retomável (pula o que terminou), registra início, fim, linhas e falhas em data/rodadas/fontes-nacionais.jsonl.
# Só roda com DATABASE_URL no localhost (Regra 15). PORTAIS="slug ..." escolhe as cidades; LIMIT=N faz um lote.
# Uso: make elt/national-sources [PORTAIS="a-zz b-zz"] [LIMIT=3] [FONTES="siops siope ..."] [YEARS="2024 2025"] [MONTHS="202510 202511"] [LOG=arquivo] [FORCE=1] [RETRY_PARTIAL=1] [DRY_RUN=1] [WORKERS=3] [INCREMENTAL=1]
# Relatório de qualidade da onda (só leitura, banco local): régua "fica no ar" e veredito por cidade.
# Uso: make elt/relatorio-qualidade ONDA=<nome> PORTAIS="a-zz b-zz" [CLASSIFICACOES=arquivo.csv] [EXCECOES=arquivo.csv] [SAIDA=arquivo.md]
elt/relatorio-qualidade:
ifeq ($(ONDA)$(PORTAIS),)
	$(error ONDA e PORTAIS sao obrigatorios. Usage: make elt/relatorio-qualidade ONDA=<nome> PORTAIS="a-zz b-zz")
endif
	PYTHONPATH=. uv run --project elt python elt/scripts/relatorio_qualidade_onda.py --onda "$(ONDA)" --portais $(PORTAIS) $(if $(CLASSIFICACOES),--classificacoes $(CLASSIFICACOES)) $(if $(EXCECOES),--excecoes $(EXCECOES)) $(if $(SAIDA),--saida $(SAIDA))

elt/national-sources:
	PYTHONPATH=. uv run --project elt python elt/scripts/run_national_sources.py $(if $(PORTAIS),--portal $(PORTAIS)) $(if $(LIMIT),--limit $(LIMIT)) $(if $(FONTES),--source $(FONTES)) $(if $(YEARS),--years $(YEARS)) $(if $(MONTHS),--months $(MONTHS)) $(if $(LOG),--log $(LOG)) $(if $(FORCE),--force) $(if $(RETRY_PARTIAL),--retry-partial) $(if $(DRY_RUN),--dry-run) $(if $(WORKERS),--workers $(WORKERS)) $(if $(INCREMENTAL),--incremental)

elt/farmacia-sus:
	@for portal in $(if $(PORTAL),$(PORTAL),$$(ls elt/portals/*.yml | xargs -n1 basename | sed 's/\.yml$$//')); do \
		echo "=== Farmácia SUS: $$portal ==="; \
		PYTHONPATH=. uv run --project elt python elt/extract/run.py --portal $$portal --only farmacia_sus && \
		PYTHONPATH=. uv run --project elt python elt/load/run.py --portal $$portal || exit 1; \
	done
	uv run --project elt python elt/scripts/run_dbt.py seed --full-refresh --select seed_farmacia_medicamentos_sentinela
	uv run --project elt python elt/scripts/run_dbt.py run --select path:models/staging/farmacia_sus fct_farmacia_estoque fct_farmacia_estoque_historico fct_farmacia_coletas_historico fct_farmacia_sentinela_disponibilidade fct_farmacia_municipios_por_sistema

# Municípios da UF do portal com estoque por sistema de origem (hórus x si_bnafar): 1 chamada por município.
# Alerta no log da carga quando o HORUS cai sem o SI_BNAFAR subir. Só no banco local (Regra 15).
elt/farmacia-sus-uf:
ifndef PORTAL
	$(error PORTAL is required. Usage: make elt/farmacia-sus-uf PORTAL=<slug>)
endif
	PYTHONPATH=. uv run --project elt python elt/extract/run.py --portal $(PORTAL) --only farmacia_sus_uf
	PYTHONPATH=. uv run --project elt python elt/load/run.py --portal $(PORTAL)
	uv run --project elt python elt/scripts/run_dbt.py run --select stg_farmacia_sus__municipios_por_sistema fct_farmacia_municipios_por_sistema

# Rede e produção de saúde (CNES, SIA e SIH) dos arquivos mensais por UF do DATASUS; população pela API.
# Uso: make elt/saude-datasus [PORTAL=slug] [COMPETENCIAS="202601 202602"] [YEARS="2025"] [DRY_RUN=1]
# Sem COMPETENCIAS nem YEARS busca as 4 últimas fechadas. Backfill (ano_inicial_historico em diante) é manual,
# em partes e só no banco local (Regra 15): o SIA do mês ocupa ~3,4 GB de disco temporário.
# Toda execução sem DRY_RUN grava no DATABASE_URL do ambiente e roda o dbt nele: confira que é o banco local (5544)
# antes de rodar, e nunca exporte esse DATABASE_URL junto de db/test/build, pnpm test ou make test/ts.
elt/saude-datasus:
	PYTHONPATH=. uv run --project elt python elt/extract/saude_datasus.py $(if $(PORTAL),--portal $(PORTAL)) $(if $(COMPETENCIAS),--competencias $(COMPETENCIAS)) $(if $(YEARS),--years $(YEARS)) $(if $(DRY_RUN),--dry-run)
	$(if $(DRY_RUN),,uv run --project elt python elt/scripts/run_dbt.py run --select path:models/staging/saude_rede fct_saude_rede_por_mil_moradores_metricas fct_saude_producao_sus_metricas)

# CLOUDFLARE R2 DATA LAKE SYNC

r2/pull:
	PYTHONPATH=. uv run --project elt python elt/scripts/sync_r2.py pull $(if $(PORTAL),--portal $(PORTAL)) $(if $(DRY_RUN),--dry-run)

r2/push:
	PYTHONPATH=. uv run --project elt python elt/scripts/sync_r2.py push $(if $(PORTAL),--portal $(PORTAL)) $(if $(DRY_RUN),--dry-run)

# CACHE REVALIDATION

cache/revalidate:
ifndef PORTAL
	$(error PORTAL is required. Usage: make cache/revalidate PORTAL=<slug> [WEBHOOK_URL=...])
endif
	@curl -s -f -X POST "$${WEBHOOK_URL:-http://localhost:3001/api/ingestion/webhook}" \
		-H "Authorization: Bearer $${INTERNAL_API_SECRET}" \
		-H "Content-Type: application/json" \
		-d '{"portalSlug":"$(PORTAL)","status":"success","skipNotification":true,"timestamp":"'$$(date -u +"%Y-%m-%dT%H:%M:%SZ")'"}' \
		&& echo "\nCache revalidado com sucesso para $(PORTAL)!" || (echo "\nFalha ao revalidar cache" && exit 1)

# DOCKER ELT

docker/elt/build:
	docker build -f elt/Dockerfile -t transparencia-elt:latest elt

docker/elt/run:
	docker run --rm --network host \
		-e DATABASE_URL="$${DATABASE_URL:-postgresql://postgres:postgres@localhost:5544/postgres}" \
		-e FLARESOLVERR_URL="$${FLARESOLVERR_URL:-http://localhost:8191/v1}" \
		-e WEBHOOK_URL="$${WEBHOOK_URL:-http://localhost:3001/api/ingestion/webhook}" \
		-e INTERNAL_API_SECRET="$${INTERNAL_API_SECRET:-}" \
		-e ALERT_WEBHOOK_URL="$${ALERT_WEBHOOK_URL:-}" \
		transparencia-elt:latest --portal $(or $(PORTAL),$(error PORTAL is required. Usage: make docker/elt/run PORTAL=<slug> [ARGS="--years 2025"])) $(ARGS)

# MIGRATIONS

db/init-roles:
	psql "$${DATABASE_URL:-postgresql://postgres:postgres@localhost:5544/postgres}" -f docker/init/01-init-roles.sql

# Backup dos dados raw do banco de desenvolvimento (contêiner transparencia_postgres). Recarregar
# o raw de todos os anos leva horas; restaurar o dump leva minutos. Guarda os 5 mais recentes.
db/backup:
	mkdir -p docker/backups
	docker exec transparencia_postgres pg_dump -U postgres -Fc -n 'raw*' postgres \
		> docker/backups/raw-$$(date +%Y%m%d-%H%M%S).dump
	ls -1t docker/backups/raw-*.dump | tail -n +6 | xargs rm -f
	ls -lh docker/backups

# Restaura um backup do raw por cima do atual. Uso: make db/restore-raw ARQUIVO=docker/backups/raw-....dump
db/restore-raw:
	test -n "$(ARQUIVO)"
	docker exec -i transparencia_postgres pg_restore -U postgres -d postgres --clean --if-exists < "$(ARQUIVO)"

migrate/grant:
	psql "$${DATABASE_URL:-postgresql://postgres:postgres@localhost:5544/postgres}" -f elt/migrations/grant_readonly.sql

# DBT TRANSFORM

dbt/deps:
	uv run --project elt python elt/scripts/run_dbt.py deps

dbt/seed:
	uv run --project elt python elt/scripts/run_dbt.py seed $(if $(FULL_REFRESH),--full-refresh) $(if $(SELECT),--select $(SELECT))

dbt/run:
	uv run --project elt python elt/scripts/run_dbt.py run $(if $(FULL_REFRESH),--full-refresh) $(if $(SELECT),--select $(SELECT))

dbt/test:
	uv run --project elt python elt/scripts/run_dbt.py test $(if $(SELECT),--select $(SELECT))

dbt/debug:
	uv run --project elt python elt/scripts/run_dbt.py debug

dbt/compile:
	uv run --project elt python elt/scripts/run_dbt.py compile

dbt/docs:
	uv run --project elt python elt/scripts/run_dbt.py docs generate && uv run --project elt python elt/scripts/run_dbt.py docs serve

# WEB APP (NEXT.JS)

dev:
	pnpm dev

build:
	pnpm build

lint/ts:
	pnpm lint

test/ts:
	pnpm test

digest/send:
	pnpm --filter web digest:send --portal $(or $(PORTAL),$(error PORTAL obrigatorio: informe o slug do municipio, ex.: make $@ PORTAL=<slug>)) $(if $(ANO),--ano $(ANO))

digest/dry-run:
	pnpm --filter web digest:dry-run --portal $(or $(PORTAL),$(error PORTAL obrigatorio: informe o slug do municipio, ex.: make $@ PORTAL=<slug>)) $(if $(ANO),--ano $(ANO))

bot/post:
	pnpm --filter web social:publish --channels $(if $(CHANNELS),$(CHANNELS),all) --type $(if $(TYPE),$(TYPE),fiscal_digest) --portal $(or $(PORTAL),$(error PORTAL obrigatorio: informe o slug do municipio, ex.: make $@ PORTAL=<slug>)) $(if $(ANO),--ano $(ANO)) $(if $(TEXT),--text "$(TEXT)") $(if $(VERSION),--version $(VERSION)) $(if $(SUMMARY),--summary "$(SUMMARY)") $(if $(DRY_RUN),--dry-run)

bot/dry-run:
	pnpm --filter web social:dry-run --channels $(if $(CHANNELS),$(CHANNELS),all) --type $(if $(TYPE),$(TYPE),fiscal_digest) --portal $(or $(PORTAL),$(error PORTAL obrigatorio: informe o slug do municipio, ex.: make $@ PORTAL=<slug>)) $(if $(ANO),--ano $(ANO)) $(if $(TEXT),--text "$(TEXT)") $(if $(VERSION),--version $(VERSION)) $(if $(SUMMARY),--summary "$(SUMMARY)")

push/send:
	pnpm --filter web push:send --portal $(or $(PORTAL),$(error PORTAL obrigatorio: informe o slug do municipio, ex.: make $@ PORTAL=<slug>)) $(if $(TITLE),--title "$(TITLE)") $(if $(BODY),--body "$(BODY)") $(if $(URL),--url "$(URL)") $(if $(TOPIC),--topic $(TOPIC))

push/dry-run:
	pnpm --filter web push:dry-run --portal $(or $(PORTAL),$(error PORTAL obrigatorio: informe o slug do municipio, ex.: make $@ PORTAL=<slug>)) $(if $(TITLE),--title "$(TITLE)") $(if $(BODY),--body "$(BODY)") $(if $(URL),--url "$(URL)") $(if $(TOPIC),--topic $(TOPIC))



# Banco de testes de packages/db: construído pelo dbt (seeds + marts como tabelas vazias)
# a partir dos _sources.yml. Local e CI usam exatamente este mesmo alvo; não há fixture
# versionado para manter. Dados transacionais de teste são semeados via seed.ts.
# Uso local: docker compose up -d postgres_test && make db/test/build && make test/ts
# Lê só TEST_DATABASE_URL (padrão localhost:5545), nunca DATABASE_URL: o script recusa outro host,
# outra porta ou banco com dados raw.
db/test/build:
	uv run --project elt python elt/scripts/build_test_db.py
