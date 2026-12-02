"""Copia as tabelas raw nacionais do banco local para outro banco (produção), cidade a cidade, sem duplicar.

Origem: `DATABASE_URL`, que precisa ser localhost. Destino: só `DESTINATION_DATABASE_URL` (nunca argumento de linha
de comando: a senha ficaria no histórico). Sem `--executar` a ferramenta só lê (dry-run); a escrita exige `--executar`
e, fora do localhost, `--allow-remote` (uso exclusivo de quem executa a janela, Regra 15). A ferramenta nunca cria DDL:
`--print-ddl` imprime o que falta para revisão.

A unidade atômica é cidade x schema. Cidade que já tem linhas na tabela do destino não é tocada (`skip_existing`).

Uso: PYTHONPATH=. uv run --project elt python elt/scripts/copiar_raw.py (--portal <slug> ... | --todas)
         [--schema <raw_x> ...] [--limit N] [--executar | --verify | --print-ddl | --revert-from-log <arquivo>]
         [--allow-remote] [--allow-pooler] [--log <arquivo>]
"""

import argparse
import json
import logging
import os
import sys
import threading
import time
from collections.abc import Mapping
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path

import psycopg2
import yaml
from dotenv import load_dotenv
from elt.core.db_guard import (
    AdvisoryLockBusyError,
    NonLocalDatabaseError,
    acquire_advisory_lock,
    assert_local_database,
    looks_like_pooler,
    mask_secrets,
    same_database,
)
from psycopg2 import sql

logger = logging.getLogger(__name__)

ROOT = Path(__file__).resolve().parents[2]
PORTALS_DIR = ROOT / "elt" / "portals"
EMENDAS_ESTADUAIS_CONFIG = ROOT / "elt" / "fontes" / "emendas_estaduais.yml"
GRANT_READONLY_PATH = ROOT / "elt" / "migrations" / "grant_readonly.sql"
DEFAULT_LOG_DIR = Path("data/rodadas")
ADVISORY_LOCK_KEY = 2811_2026  # distinta da do migrar_slug_portal
DESTINATION_ENV = "DESTINATION_DATABASE_URL"

# Allow-list: só estes schemas são copiados. `raw_fiorilli` (provedor municipal) só migra slug; os legados
# `raw_<slug antigo>` ficam de fora. Schema `raw_*` novo precisa entrar numa das duas listas (teste de guarda).
COPYABLE_SCHEMAS = (
    "raw_siconfi",
    "raw_siope",
    "raw_siops",
    "raw_tcerj",
    "raw_obrasgov",
    "raw_emendas_federais",
    "raw_emendas_estaduais",
    "raw_farmacia_sus",
    "raw_saude_rede",
    "raw_inep_censo",
    "raw_coletas",
    "raw_comprasgov",
    "raw_pncp",
)
EXCLUDED_SCHEMAS = ("raw_fiorilli",)

KIND_SLUG = "slug"
KIND_IBGE = "cod_ibge"
KIND_CNPJ = "cnpj"
KIND_CONTROL = "controle"

# Tabelas de controle e referência (classe D): inserção `ON CONFLICT DO NOTHING`, jamais atualiza.
CONTROL_RULES = {
    "raw_comprasgov.arquivos": "arquivos_comprasgov",
    "raw_emendas_federais.arquivos_fonte": "todas",
    "raw_emendas_estaduais.arquivos_fonte": "fonte_da_uf",
    "raw_emendas_estaduais.emendas_detalhamento": "fonte_da_uf",
    "raw_emendas_estaduais.execucao_emendas": "fonte_da_uf",
    "raw_farmacia_sus.municipios_por_sistema": "ibge6",
}

ACTION_COPY = "copiar"
ACTION_SKIP = "skip_existing"
ACTION_EMPTY = "origem_vazia"
ACTION_LEGACY = "recusada_slug_legado"
ACTION_DIVERGENT = "divergente_nao_alterada"
ACTION_NO_KEY = "sem_chave_no_cadastro"

STATUS_COPIED = "copied"
STATUS_FAILED = "failed"
STATUS_REVERTED = "reverted"

CONTROL_CHUNK_ROWS = 1000
NUMERIC_TYPES = ("smallint", "integer", "bigint", "numeric", "real", "double precision")


class CopyError(RuntimeError):
    """Pré-condição ou conferência falhou."""


@dataclass(frozen=True)
class City:
    slug: str
    cod_ibge: str
    uf: str
    cnpj: str
    legacy_slugs: tuple[str, ...]

    @property
    def ibge6(self) -> str:
        return self.cod_ibge[:6]


@dataclass(frozen=True)
class TableSpec:
    schema: str
    name: str
    kind: str
    control_rule: str | None = None

    @property
    def qualified(self) -> str:
        return f"{self.schema}.{self.name}"

    @property
    def identifier(self) -> sql.Composed:
        return sql.SQL("{}.{}").format(sql.Identifier(self.schema), sql.Identifier(self.name))


@dataclass
class TablePlan:
    spec: TableSpec
    source_rows: int = 0
    destination_rows: int = 0
    action: str = ACTION_COPY
    estimated_bytes: int = 0


@dataclass
class UnitPlan:
    city: City
    schema: str
    tables: list[TablePlan] = field(default_factory=list)

    @property
    def unit_id(self) -> str:
        return f"{self.city.slug}|{self.schema}"


# --- conexões e travas (Regra 15) ----------------------------------------------------------------------------


def validate_connections(
    source_url: str | None,
    destination_url: str | None,
    *,
    allow_remote: bool,
    allow_pooler: bool,
    write: bool,
) -> None:
    """Recusa antes de qualquer conexão: origem não local, destino ausente/igual à origem/remoto sem trava/pooler."""
    assert_local_database(source_url, "DATABASE_URL")
    if not destination_url:
        raise CopyError(f"{DESTINATION_ENV} não definido: a ferramenta não roda sem o destino explícito")
    if same_database(source_url or "", destination_url):
        raise CopyError("destino igual à origem: recusado")
    if not allow_remote:
        try:
            assert_local_database(destination_url, DESTINATION_ENV)
        except NonLocalDatabaseError as err:
            raise CopyError(f"{err}. Destino remoto exige --allow-remote") from None
    if write and looks_like_pooler(destination_url) and not allow_pooler:
        raise CopyError(
            "destino parece um pooler em modo transação (porta 6543 ou host com 'pooler'): o lock de sessão não vale "
            "nele. Use a conexão direta ao Postgres (ou --allow-pooler, por sua conta)"
        )


# --- cadastro -----------------------------------------------------------------------------------------------


def load_cities(portals_dir: Path = PORTALS_DIR) -> dict[str, City]:
    configs = (yaml.safe_load(path.read_text(encoding="utf-8")) or {} for path in sorted(portals_dir.glob("*.yml")))
    return {
        config["slug"]: City(
            slug=config["slug"],
            cod_ibge=str(config.get("cod_ibge") or ""),
            uf=str(config.get("uf") or ""),
            cnpj="".join(ch for ch in str(config.get("cnpj_prefeitura") or "") if ch.isdigit()),
            legacy_slugs=tuple(config.get("slugs_legados") or ()),
        )
        for config in configs
        if config.get("slug")
    }


def legacy_schema_names(cities: dict[str, City]) -> set[str]:
    """`raw_<slug antigo>` de cada apelido legado do cadastro (schemas que nunca são copiados)."""
    return {
        f"raw_{legacy.replace('-', '_')}" for city in cities.values() for legacy in (*city.legacy_slugs, city.slug)
    } - set(COPYABLE_SCHEMAS)


def unclassified_raw_schemas(present: list[str], cities: dict[str, City]) -> list[str]:
    """Schemas `raw_*` que não estão na allow-list nem entre os excluídos (fiorilli e legados por slug)."""
    known = set(COPYABLE_SCHEMAS) | set(EXCLUDED_SCHEMAS) | legacy_schema_names(cities)
    return sorted(schema for schema in present if schema.startswith("raw_") and schema not in known)


def state_sources(uf: str, config_path: Path = EMENDAS_ESTADUAIS_CONFIG) -> list[str]:
    config = yaml.safe_load(config_path.read_text(encoding="utf-8")) or {}
    return [fonte["codigo_fonte"] for fonte in config.get("fontes") or [] if fonte.get("uf") == uf]


# --- descoberta e filtros ---------------------------------------------------------------------------------


def list_raw_schemas(conn) -> list[str]:
    with conn.cursor() as cur:
        cur.execute("SELECT nspname FROM pg_namespace WHERE nspname LIKE 'raw\\_%' ORDER BY 1")
        return [row[0] for row in cur.fetchall()]


def table_columns(conn, schema: str, table: str) -> list[tuple[str, str]]:
    """(coluna, tipo formatado) na ordem física; vazio se a tabela não existe."""
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT a.attname, format_type(a.atttypid, a.atttypmod)
            FROM pg_attribute a
            JOIN pg_class c ON c.oid = a.attrelid
            JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE n.nspname = %s AND c.relname = %s AND c.relkind IN ('r', 'p') AND a.attnum > 0
              AND NOT a.attisdropped
            ORDER BY a.attnum
            """,
            (schema, table),
        )
        return [(row[0], row[1]) for row in cur.fetchall()]


def list_tables(conn, schema: str) -> list[str]:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace "
            "WHERE n.nspname = %s AND c.relkind IN ('r', 'p') ORDER BY 1",
            (schema,),
        )
        return [row[0] for row in cur.fetchall()]


def classify_table(schema: str, table: str, columns: set[str]) -> TableSpec:
    """Classe pela chave de cidade que a tabela tem: slug, `cod_ibge`, CNPJ; ou regra explícita de controle."""
    if (rule := CONTROL_RULES.get(f"{schema}.{table}")) is not None:
        return TableSpec(schema, table, KIND_CONTROL, rule)
    if "portal_slug" in columns:
        return TableSpec(schema, table, KIND_SLUG)
    if "cod_ibge" in columns:
        return TableSpec(schema, table, KIND_IBGE)
    if "cnpj_orgao" in columns:
        return TableSpec(schema, table, KIND_CNPJ)
    raise CopyError(f"{schema}.{table}: sem chave de cidade e sem regra de controle; classifique a tabela")


def discover_specs(conn, schemas: list[str]) -> list[TableSpec]:
    return [
        classify_table(schema, table, {name for name, _ in table_columns(conn, schema, table)})
        for schema in schemas
        for table in list_tables(conn, schema)
    ]


def city_filter(spec: TableSpec, city: City) -> sql.Composable | None:
    """Predicado SQL da cidade na tabela; `None` quando o cadastro não tem a chave (a tabela é pulada)."""
    match spec.kind:
        case "slug":
            return sql.SQL("portal_slug = {}").format(sql.Literal(city.slug))
        case "cod_ibge":
            return sql.SQL("cod_ibge = {}").format(sql.Literal(city.cod_ibge)) if city.cod_ibge else None
        case "cnpj":
            return (
                sql.SQL("regexp_replace(cnpj_orgao, '\\D', '', 'g') = {}").format(sql.Literal(city.cnpj))
                if city.cnpj
                else None
            )
    match spec.control_rule:
        case "todas" | "arquivos_comprasgov":
            return sql.SQL("TRUE")
        case "ibge6":
            return sql.SQL("codigo_ibge6 = {}").format(sql.Literal(city.ibge6)) if city.cod_ibge else None
        case _:
            fontes = state_sources(city.uf)
            return sql.SQL("codigo_fonte = ANY({})").format(sql.Literal(fontes)) if fontes else None


def count_rows(conn, spec: TableSpec, where: sql.Composable) -> int:
    with conn.cursor() as cur:
        cur.execute(sql.SQL("SELECT COUNT(*) FROM {} WHERE {}").format(spec.identifier, where))
        return cur.fetchone()[0]


def estimate_bytes(conn, spec: TableSpec, rows: int) -> int:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT pg_table_size(%s::regclass), GREATEST(reltuples, 1)::bigint FROM pg_class WHERE oid = %s::regclass",
            (spec.qualified, spec.qualified),
        )
        size, total = cur.fetchone()
        return int(size * min(rows / total, 1.0))


# --- planejamento ---------------------------------------------------------------------------------------


def comprasgov_filter_signature(cities: list[City]) -> str:
    from elt.extract.comprasgov import filter_signature

    return filter_signature({city.cod_ibge for city in cities if city.cod_ibge})


def control_warning(source, signature: str) -> str | None:
    """Aviso quando as cidades escolhidas não formam o conjunto do `filtro` dos arquivos do ComprasGov.

    Sem essa igualdade o controle (`raw_comprasgov.arquivos`) não é copiado, e a produção rebaixaria os meses.
    """
    with source.cursor() as cur:
        cur.execute("SELECT COUNT(*) FILTER (WHERE filtro = %s), COUNT(*) FROM raw_comprasgov.arquivos", (signature,))
        matching, total = cur.fetchone()
    if total == 0 or matching == total:
        return None
    return (
        f"AVISO: {total - matching} de {total} linhas de raw_comprasgov.arquivos não serão copiadas (o conjunto de "
        "cidades difere do filtro da carga). Para levar o controle, rode o schema raw_comprasgov com --todas numa "
        "execução só; sem ele a produção pode baixar os ~3 GB de novo."
    )


CountMap = dict[str, dict[str, int]]  # tabela qualificada -> chave de cidade -> linhas


def group_expression(spec: TableSpec) -> sql.Composable:
    """Expressão que identifica a cidade de cada linha (a mesma chave que `city_filter` compara)."""
    match spec.kind:
        case "slug":
            return sql.SQL("portal_slug::text")
        case "cod_ibge":
            return sql.SQL("cod_ibge::text")
        case "cnpj":
            return sql.SQL("regexp_replace(cnpj_orgao, '\\D', '', 'g')")
    match spec.control_rule:
        case "ibge6":
            return sql.SQL("codigo_ibge6::text")
        case "fonte_da_uf":
            return sql.SQL("codigo_fonte::text")
        case _:
            return sql.SQL("'*'")


def table_counts(conn, spec: TableSpec) -> dict[str, int]:
    """Linhas por chave de cidade em uma única varredura da tabela (em vez de uma contagem por cidade)."""
    expression = group_expression(spec)
    with conn.cursor() as cur:
        cur.execute(sql.SQL("SELECT {k}, COUNT(*) FROM {t} GROUP BY 1").format(k=expression, t=spec.identifier))
        return {str(key): rows for key, rows in cur.fetchall()}


def count_map(conn, specs: list[TableSpec]) -> CountMap:
    return {spec.qualified: table_counts(conn, spec) for spec in specs}


def city_rows(counts: dict[str, int], spec: TableSpec, city: City) -> int | None:
    """Linhas da cidade no mapa de contagens; `None` quando o cadastro não tem a chave (a tabela é pulada)."""
    match spec.kind:
        case "slug":
            return counts.get(city.slug, 0)
        case "cod_ibge":
            return counts.get(city.cod_ibge, 0) if city.cod_ibge else None
        case "cnpj":
            return counts.get(city.cnpj, 0) if city.cnpj else None
    match spec.control_rule:
        case "ibge6":
            return counts.get(city.ibge6, 0) if city.cod_ibge else None
        case "fonte_da_uf":
            fontes = state_sources(city.uf)
            return sum(counts.get(fonte, 0) for fonte in fontes) if fontes else None
        case _:
            return counts.get("*", 0)


def city_key(spec: TableSpec, city: City) -> str:
    """Chave da cidade nos mapas de contagem de tabelas de dado (a mesma de `group_expression`)."""
    return {KIND_SLUG: city.slug, KIND_IBGE: city.cod_ibge, KIND_CNPJ: city.cnpj}[spec.kind]


def plan_table(
    source, spec: TableSpec, city: City, source_counts: dict[str, int], destination_counts: dict[str, int]
) -> TablePlan:
    source_rows = city_rows(source_counts, spec, city)
    destination_rows = city_rows(destination_counts, spec, city)
    if source_rows is None or destination_rows is None:
        return TablePlan(spec, action=ACTION_NO_KEY)
    plan = TablePlan(spec, source_rows, destination_rows)
    if spec.kind == KIND_CONTROL:
        # Destino que já tem todas as linhas do filtro não precisa receber o fluxo de novo (cada cidade da UF repetiria).
        plan.action = (
            ACTION_EMPTY if not source_rows else ACTION_SKIP if destination_rows >= source_rows else ACTION_COPY
        )
    elif not source_rows:
        plan.action = ACTION_EMPTY
    elif destination_rows:
        plan.action = ACTION_SKIP if destination_rows == source_rows else ACTION_DIVERGENT
    plan.estimated_bytes = estimate_bytes(source, spec, source_rows) if plan.action == ACTION_COPY else 0
    return plan


def legacy_rows_in_destination(destination_counts: CountMap, specs: list[TableSpec], city: City) -> int:
    """Linhas da cidade sob slug antigo no destino (migração de slug ainda não aplicada ali)."""
    return sum(
        destination_counts[spec.qualified].get(legacy, 0)
        for spec in specs
        if spec.kind == KIND_SLUG
        for legacy in city.legacy_slugs
    )


def plan_unit(
    source,
    specs: list[TableSpec],
    city: City,
    schema: str,
    source_counts: CountMap,
    destination_counts: CountMap,
) -> UnitPlan:
    unit = UnitPlan(city, schema)
    schema_specs = [spec for spec in specs if spec.schema == schema]
    if legacy_rows_in_destination(destination_counts, specs, city):
        unit.tables = [TablePlan(spec, action=ACTION_LEGACY) for spec in schema_specs]
        return unit
    plans = [
        plan_table(source, spec, city, source_counts[spec.qualified], destination_counts[spec.qualified])
        for spec in schema_specs
    ]
    copies_data = any(p.action == ACTION_COPY for p in plans if p.spec.kind != KIND_CONTROL)
    has_data = any(p.spec.kind != KIND_CONTROL for p in plans)
    # Controle só acompanha dado copiado; schema só de controle (emendas estaduais) copia sempre, sem sobrescrever.
    unit.tables = [
        TablePlan(p.spec, p.source_rows, p.destination_rows, ACTION_SKIP, 0)
        if p.spec.kind == KIND_CONTROL and p.action == ACTION_COPY and has_data and not copies_data
        else p
        for p in plans
    ]
    return unit


# --- pré-voo de esquema ---------------------------------------------------------------------------------


def preflight(source, destination, specs: list[TableSpec], cities: dict[str, City]) -> list[str]:
    """Divergências de esquema origem x destino (schema/tabela ausente, coluna ou tipo diferente)."""
    schemas_present = list_raw_schemas(source)
    problems = [
        f"schema {name} não classificado (allow-list, excluídos ou legado)"
        for name in unclassified_raw_schemas(schemas_present, cities)
    ]
    destination_schemas = set(list_raw_schemas(destination))
    for spec in specs:
        if spec.schema not in destination_schemas:
            problems.append(f"{spec.qualified}: schema ausente no destino")
            continue
        source_columns = table_columns(source, spec.schema, spec.name)
        destination_columns = table_columns(destination, spec.schema, spec.name)
        if not destination_columns:
            problems.append(f"{spec.qualified}: tabela ausente no destino")
        elif source_columns != destination_columns:
            problems.append(
                f"{spec.qualified}: colunas ou tipos diferentes (origem {source_columns} x destino {destination_columns})"
            )
        elif spec.kind == KIND_CONTROL and not has_unique_key(destination, spec):
            problems.append(f"{spec.qualified}: sem PK ou índice único no destino (exigido por ON CONFLICT DO NOTHING)")
    return problems


def has_unique_key(conn, spec: TableSpec) -> bool:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT EXISTS (SELECT 1 FROM pg_index WHERE indrelid = %s::regclass AND indisunique AND indisvalid)",
            (spec.qualified,),
        )
        return cur.fetchone()[0]


def print_ddl(source, destination, specs: list[TableSpec]) -> str:
    """DDL das tabelas que faltam no destino, a partir da origem, mais os GRANT de leitura. Só imprime."""
    destination_schemas = set(list_raw_schemas(destination))
    lines: list[str] = []
    for schema in sorted({spec.schema for spec in specs}):
        if schema not in destination_schemas:
            lines.append(f'CREATE SCHEMA IF NOT EXISTS "{schema}";')
    for spec in specs:
        if table_columns(destination, spec.schema, spec.name) if spec.schema in destination_schemas else []:
            continue
        with source.cursor() as cur:
            cur.execute(
                """
                SELECT a.attname, format_type(a.atttypid, a.atttypmod), a.attnotnull
                FROM pg_attribute a WHERE a.attrelid = %s::regclass AND a.attnum > 0 AND NOT a.attisdropped
                ORDER BY a.attnum
                """,
                (spec.qualified,),
            )
            columns = cur.fetchall()
            cur.execute(
                "SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid = %s::regclass AND contype = 'p'",
                (spec.qualified,),
            )
            primary = [f"PRIMARY KEY{row[0].removeprefix('PRIMARY KEY')}" for row in cur.fetchall()]
            cur.execute(
                "SELECT indexdef FROM pg_indexes WHERE schemaname = %s AND tablename = %s "
                "AND indexname NOT IN (SELECT conname FROM pg_constraint WHERE conrelid = %s::regclass)",
                (spec.schema, spec.name, spec.qualified),
            )
            indexes = [row[0] + ";" for row in cur.fetchall()]
        body = ",\n  ".join(
            [f'"{name}" {data_type}{" NOT NULL" if not_null else ""}' for name, data_type, not_null in columns]
            + primary
        )
        lines.append(f'CREATE TABLE "{spec.schema}"."{spec.name}" (\n  {body}\n);')
        lines.extend(indexes)
    if GRANT_READONLY_PATH.exists():
        lines.append(f"-- aplicar também (role de leitura): {GRANT_READONLY_PATH.relative_to(ROOT)}")
    return "\n".join(lines)


# --- cópia ------------------------------------------------------------------------------------------------


class _CountingWriter:
    def __init__(self, handle):
        self.handle = handle
        self.written = 0

    def write(self, data: bytes) -> int:
        self.written += len(data)
        return self.handle.write(data)


def stream_copy(source, destination_cursor, select: sql.Composable, target: sql.Composable) -> int:
    """`COPY (SELECT ...) TO STDOUT` da origem ligado a `COPY ... FROM STDIN` do destino, em fluxo (binário)."""
    read_fd, write_fd = os.pipe()
    reader, writer = os.fdopen(read_fd, "rb"), os.fdopen(write_fd, "wb")
    counter = _CountingWriter(writer)
    errors: list[BaseException] = []

    def produce() -> None:
        try:
            with source.cursor() as cur:
                cur.copy_expert(
                    sql.SQL("COPY ({}) TO STDOUT WITH (FORMAT binary)").format(select).as_string(source), counter
                )
        except BaseException as err:  # noqa: BLE001 - reencaminhado à thread principal
            errors.append(err)
        finally:
            writer.close()

    thread = threading.Thread(target=produce, daemon=True)
    thread.start()
    try:
        destination_cursor.copy_expert(
            sql.SQL("COPY {} FROM STDIN WITH (FORMAT binary)").format(target).as_string(destination_cursor.connection),
            reader,
        )
    finally:
        reader.close()
        thread.join()
    if errors:
        raise errors[0]
    return counter.written


def copy_table(source, destination, plan: TablePlan, city: City, signature: str | None) -> tuple[int, int]:
    """Copia a tabela da cidade dentro da transação do destino; devolve (linhas inseridas, bytes transmitidos)."""
    spec = plan.spec
    where = city_filter(spec, city)
    columns = [name for name, _ in table_columns(source, spec.schema, spec.name)]
    column_list = sql.SQL(", ").join(sql.Identifier(name) for name in columns)
    select = sql.SQL("SELECT {} FROM {} WHERE {}").format(column_list, spec.identifier, where)
    with destination.cursor() as cur:
        if spec.kind != KIND_CONTROL:
            written = stream_copy(source, cur, select, sql.SQL("{} ({})").format(spec.identifier, column_list))
            return plan.source_rows, written
        # Tabela pequena de controle: vai como JSON e entra por `jsonb_populate_recordset` + `ON CONFLICT DO NOTHING`
        # (sem tabela temporária: nada de DDL, nem de sessão, no destino).
        extra = (
            sql.SQL(" AND filtro = {}").format(sql.Literal(signature))
            if spec.control_rule == "arquivos_comprasgov"
            else sql.SQL("")
        )
        with source.cursor() as source_cursor:
            source_cursor.execute(
                sql.SQL("SELECT to_jsonb(t)::text FROM {} t WHERE {}{}").format(spec.identifier, where, extra)
            )
            # Texto JSON como veio do Postgres: passar por json.loads/float perderia dígitos de NUMERIC.
            rows = [row[0] for row in source_cursor.fetchall()]
        inserted = 0
        for start in range(0, len(rows), CONTROL_CHUNK_ROWS):
            cur.execute(
                sql.SQL(
                    "INSERT INTO {t} SELECT * FROM jsonb_populate_recordset(NULL::{t}, %s::jsonb) ON CONFLICT DO NOTHING"
                ).format(t=spec.identifier),
                ("[" + ",".join(rows[start : start + CONTROL_CHUNK_ROWS]) + "]",),
            )
            inserted += cur.rowcount
        return inserted, sum(len(row) for row in rows)


def describe_connection(conn) -> str:
    """`host:porta/banco` da conexão, sem usuário nem senha: a impressão do destino gravada no log."""
    parameters = conn.get_dsn_parameters()
    return f"{parameters.get('host', '')}:{parameters.get('port', '')}/{parameters.get('dbname', '')}"


def append_log(log_path: Path, entry: dict) -> None:
    log_path.parent.mkdir(parents=True, exist_ok=True)
    with log_path.open("a", encoding="utf-8") as handle:
        handle.write(json.dumps(entry, ensure_ascii=False) + "\n")


def execute_unit(source, destination, unit: UnitPlan, signature: str | None, log_path: Path) -> dict:
    """Uma transação no destino para todas as tabelas `copiar` da unidade; falha desfaz só esta unidade."""
    started = datetime.now(timezone.utc)
    clock = time.monotonic()
    entry: dict = {
        "unit": unit.unit_id,
        "portal_slug": unit.city.slug,
        "schema": unit.schema,
        "started_at": started.isoformat(),
        "destino": describe_connection(destination),
        "tables": [],
    }
    try:
        with destination.cursor() as cur:
            cur.execute("SET LOCAL lock_timeout = '5s'")
        for plan in unit.tables:
            table_entry = {
                "table": plan.spec.name,
                "kind": plan.spec.kind,
                "action": plan.action,
                "origem": plan.source_rows,
                "antes": plan.destination_rows,
                "depois": plan.destination_rows,
                "bytes": 0,
            }
            if plan.action == ACTION_COPY:
                inserted, written = copy_table(source, destination, plan, unit.city, signature)
                where = city_filter(plan.spec, unit.city)
                table_entry |= {
                    "inseridas": inserted,
                    "depois": count_rows(destination, plan.spec, where),
                    "bytes": written,
                    # Foto (contagem e somas) logo após a escrita: a reversão só apaga se o destino ainda a repetir.
                    "foto": photo(destination, plan.spec, where),
                }
            entry["tables"].append(table_entry)
        destination.commit()
        entry["status"] = STATUS_COPIED
    except Exception as err:  # unidade desfeita; as demais continuam
        destination.rollback()
        entry["status"] = STATUS_FAILED
        entry["error"] = mask_secrets(f"{type(err).__name__}: {err}")
    finally:
        source.rollback()
    entry["duration_seconds"] = round(time.monotonic() - clock, 2)
    append_log(log_path, entry)
    return entry


# --- conferência e reversão -------------------------------------------------------------------------------


def numeric_columns(conn, spec: TableSpec) -> list[str]:
    return [name for name, data_type in table_columns(conn, spec.schema, spec.name) if data_type in NUMERIC_TYPES]


def photo(conn, spec: TableSpec, where: sql.Composable) -> list:
    """Contagem e soma exata de cada coluna numérica das linhas da cidade."""
    sums = [
        sql.SQL("SUM(CASE WHEN {c}::numeric = 'NaN' THEN NULL ELSE {c}::numeric END)::text").format(
            c=sql.Identifier(name)
        )
        for name in numeric_columns(conn, spec)
    ]
    query = sql.SQL("SELECT {} FROM {} WHERE {}").format(
        sql.SQL(", ").join([sql.SQL("COUNT(*)::text"), *sums]), spec.identifier, where
    )
    with conn.cursor() as cur:
        cur.execute(query)
        return list(cur.fetchone())


def latest_entries(log_path: Path) -> dict[str, dict]:
    """Última entrada de cada unidade no log (o status mais recente vale)."""
    entries = [json.loads(line) for line in log_path.read_text(encoding="utf-8").splitlines() if line.strip()]
    return {entry["unit"]: entry for entry in entries}


def spec_of(entry: dict, table_entry: dict) -> TableSpec:
    rule = CONTROL_RULES.get(f"{entry['schema']}.{table_entry['table']}")
    return TableSpec(entry["schema"], table_entry["table"], table_entry["kind"], rule)


def verify_log(source, destination, log_path: Path, cities: dict[str, City]) -> list[str]:
    """Contagem e soma origem x destino das tabelas que o log marca como copiadas. Lista as diferenças."""
    problems: list[str] = []
    for entry in latest_entries(log_path).values():
        if entry["status"] != STATUS_COPIED:
            continue
        city = cities[entry["portal_slug"]]
        for table_entry in entry["tables"]:
            if table_entry["action"] != ACTION_COPY:
                continue
            spec = spec_of(entry, table_entry)
            where = city_filter(spec, city)
            if spec.kind == KIND_CONTROL:
                if count_rows(destination, spec, where) < table_entry.get("inseridas", 0):
                    problems.append(f"{entry['unit']} {spec.name}: controle com menos linhas que as inseridas")
                continue
            expected, actual = photo(source, spec, where), photo(destination, spec, where)
            if expected != actual:
                problems.append(f"{entry['unit']} {spec.name}: origem {expected} x destino {actual}")
    return problems


def revert_log(destination, log_path: Path, cities: dict[str, City]) -> tuple[list[str], list[str]]:
    """Apaga do destino só as unidades `copied` do mesmo destino cuja foto (contagem e somas) ainda confere.

    Devolve (revertidas, recusadas).
    """
    reverted: list[str] = []
    refused: list[str] = []
    fingerprint = describe_connection(destination)
    for entry in latest_entries(log_path).values():
        if entry["status"] != STATUS_COPIED:
            continue
        city = cities[entry["portal_slug"]]
        # Controle compartilhado entre cidades (DO NOTHING): só a unidade que inseriu as linhas as reverte.
        copied = [
            t
            for t in entry["tables"]
            if t["action"] == ACTION_COPY and (t["kind"] != KIND_CONTROL or t.get("inseridas", 0) > 0)
        ]
        if entry.get("destino") != fingerprint:
            refused.append(f"{entry['unit']}: o log é do destino {entry.get('destino')}, este é {fingerprint}")
            continue
        stale = [
            t["table"]
            for t in copied
            if t.get("foto") is None
            or photo(destination, spec_of(entry, t), city_filter(spec_of(entry, t), city)) != t["foto"]
        ]
        preexisting = [t["table"] for t in copied if t["kind"] == KIND_CONTROL and t["antes"] > 0]
        if stale or preexisting:
            refused.append(
                f"{entry['unit']}: destino diferente da foto do log ({stale}) ou controle com linhas anteriores "
                f"({preexisting})"
            )
            destination.rollback()
            continue
        try:
            with destination.cursor() as cur:
                cur.execute("SET LOCAL lock_timeout = '5s'")
                for table_entry in reversed(copied):
                    spec = spec_of(entry, table_entry)
                    cur.execute(sql.SQL("DELETE FROM {} WHERE {}").format(spec.identifier, city_filter(spec, city)))
                    expected_rows = int(table_entry["foto"][0])
                    if cur.rowcount != expected_rows:
                        raise CopyError(
                            f"{spec.qualified}: apagou {cur.rowcount} linhas, a foto do log tem {expected_rows}"
                        )
            destination.commit()
        except Exception as err:
            destination.rollback()
            refused.append(mask_secrets(f"{entry['unit']}: {type(err).__name__}: {err}"))
            continue
        reverted.append(entry["unit"])
        append_log(log_path, {**entry, "status": STATUS_REVERTED})
    return reverted, refused


# --- relatório e CLI ----------------------------------------------------------------------------------------


def format_plan(units: list[UnitPlan]) -> str:
    headers = ("portal_slug", "tabela", "origem", "destino", "acao", "bytes_estimados")
    rows = [
        (u.city.slug, p.spec.qualified, str(p.source_rows), str(p.destination_rows), p.action, str(p.estimated_bytes))
        for u in units
        for p in u.tables
    ]
    widths = [max(len(h), *(len(r[i]) for r in rows)) if rows else len(h) for i, h in enumerate(headers)]
    table = "\n".join("  ".join(c.ljust(widths[i]) for i, c in enumerate(r)).rstrip() for r in [headers, *rows])
    totals = {
        schema: sum(p.estimated_bytes for u in units if u.schema == schema for p in u.tables)
        for schema in dict.fromkeys(u.schema for u in units)
    }
    return table + "\n\nbytes estimados por schema: " + json.dumps(totals)


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--portal", nargs="+", help="slugs das cidades")
    parser.add_argument("--todas", action="store_true", help="todas as cidades do cadastro")
    parser.add_argument("--schema", nargs="+", choices=COPYABLE_SCHEMAS, help="só estes schemas (lote)")
    parser.add_argument("--limit", type=int, help="só as N primeiras cidades (lote)")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--executar", action="store_true", help="escreve no destino (sem isso, só lê)")
    mode.add_argument("--verify", action="store_true", help="confere o log (--log): contagem e soma origem x destino")
    mode.add_argument("--print-ddl", action="store_true", help="imprime o DDL que falta no destino; não executa")
    mode.add_argument("--revert-from-log", type=Path, help="apaga do destino as unidades `copied` do log")
    parser.add_argument("--log", type=Path, help="JSONL de cópia (padrão: data/rodadas/copia-raw-AAAAMMDD.jsonl)")
    parser.add_argument("--allow-remote", action="store_true", help="aceita destino fora do localhost (Regra 15)")
    parser.add_argument("--allow-pooler", action="store_true", help="aceita pooler em modo transação (sem trava)")
    return parser


def select_cities(args, cities: dict[str, City]) -> list[City]:
    if not (args.portal or args.todas):
        raise CopyError("informe --portal <slug> ... ou --todas")
    if unknown := [slug for slug in args.portal or [] if slug not in cities]:
        raise CopyError(f"cidades fora do cadastro: {', '.join(unknown)}")
    chosen = [cities[slug] for slug in (args.portal or sorted(cities))]
    return chosen[: args.limit] if args.limit else chosen


def run(args, environ: Mapping[str, str] | None = None) -> int:
    variables: Mapping[str, str] = os.environ if environ is None else environ
    source_url, destination_url = variables.get("DATABASE_URL"), variables.get(DESTINATION_ENV)
    write = bool(args.executar or args.revert_from_log)
    validate_connections(
        source_url, destination_url, allow_remote=args.allow_remote, allow_pooler=args.allow_pooler, write=write
    )
    cities = load_cities()
    if args.verify and not args.log:
        raise CopyError("--verify exige --log <arquivo> (o log da cópia a conferir)")
    for existing_log in (args.log if args.verify else None, args.revert_from_log):
        if existing_log is not None and not existing_log.is_file():
            raise CopyError(f"log não encontrado: {existing_log}")
    log_path = args.log or DEFAULT_LOG_DIR / f"copia-raw-{datetime.now():%Y%m%d}.jsonl"
    source, destination = psycopg2.connect(source_url), psycopg2.connect(destination_url)
    try:
        source.set_session(readonly=True, isolation_level="REPEATABLE READ")
        if not write:
            destination.set_session(readonly=True)
        else:
            acquire_advisory_lock(
                destination, ADVISORY_LOCK_KEY, "outra execução de escrita está em andamento no destino"
            )
            with destination.cursor() as cur:
                cur.execute("SET statement_timeout = 0")
            destination.commit()
        if args.revert_from_log:
            reverted, refused = revert_log(destination, args.revert_from_log, cities)
            print(f"revertidas: {reverted}")
            print("recusadas:\n" + "\n".join(refused) if refused else "recusadas: nenhuma")
            return 1 if refused else 0
        if args.verify:
            problems = verify_log(source, destination, log_path, cities)
            print("\n".join(problems) if problems else "conferido: origem e destino batem")
            return 1 if problems else 0
        selected = select_cities(args, cities)
        schemas = list(args.schema or COPYABLE_SCHEMAS)
        specs = discover_specs(source, schemas)
        if args.print_ddl:
            print(print_ddl(source, destination, specs))
            return 0
        if problems := preflight(source, destination, specs, cities):
            print(mask_secrets("pré-voo falhou, nada escrito:\n" + "\n".join(problems)), file=sys.stderr)
            return 3
        signature = comprasgov_filter_signature(selected)
        if "raw_comprasgov" in schemas and (warning := control_warning(source, signature)):
            print(warning, file=sys.stderr)
        source_counts, destination_counts = count_map(source, specs), count_map(destination, specs)
        units = [
            plan_unit(source, specs, city, schema, source_counts, destination_counts)
            for city in selected
            for schema in schemas
        ]
        source.rollback()
        destination.rollback()
        print(format_plan(units))
        if not args.executar:
            print("[dry-run: nada escrito; use --executar]")
            return 0

        # Replaneja cada unidade na hora de escrever: o controle compartilhado que a unidade anterior já levou vira skip
        # (só as tabelas de controle do schema são recontadas; as de dado são por cidade e não mudam).
        def replan(unit: UnitPlan) -> UnitPlan:
            schema_specs = [s for s in specs if s.schema == unit.schema]
            controls = [s for s in schema_specs if s.kind == KIND_CONTROL]
            fresh_counts = {**destination_counts, **count_map(destination, controls)}
            for spec in schema_specs:
                if spec.kind != KIND_CONTROL and (where := city_filter(spec, unit.city)) is not None:
                    # Dado da cidade recontado por filtro (indexado), não por varredura da tabela inteira.
                    fresh_counts[spec.qualified] = {
                        **fresh_counts[spec.qualified],
                        city_key(spec, unit.city): count_rows(destination, spec, where),
                    }
            destination.rollback()
            return plan_unit(source, specs, unit.city, unit.schema, source_counts, fresh_counts)

        entries: list[dict] = []
        for unit in units:
            if not any(p.action == ACTION_COPY for p in unit.tables):
                continue
            fresh = replan(unit)
            if any(p.action == ACTION_COPY for p in fresh.tables):
                entries.append(execute_unit(source, destination, fresh, signature, log_path))
        failed = [e["unit"] for e in entries if e["status"] == STATUS_FAILED]
        print(f"unidades copiadas: {len(entries) - len(failed)}; falhas: {failed or 'nenhuma'}; log: {log_path}")
        return 1 if failed else 0
    finally:
        source.close()
        destination.close()


def main(argv: list[str] | None = None) -> int:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    load_dotenv()
    try:
        return run(build_parser().parse_args(argv))
    except (CopyError, NonLocalDatabaseError, AdvisoryLockBusyError) as err:
        print(mask_secrets(f"erro: {err}"), file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
