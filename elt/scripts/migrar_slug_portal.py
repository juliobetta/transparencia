"""Troca o `portal_slug` de um tenant no banco, com paridade de contagem e soma por tabela e reversão.

O mapa `de -> para` vem de um arquivo (`--map`, CSV `de,para` ou JSON `{"de": "para"}`) ou do cadastro
(`--from-portais`: cada slug de `slugs_legados` dos yml que ainda tem linhas no banco vira `de`, e o `slug` do yml
vira `para`). Nenhum slug de cidade fica no código (Regra 23).

Descobre as tabelas por `information_schema` (toda tabela base com a coluna `portal_slug`), tira a foto por tabela
(linhas e soma exata de cada coluna numérica) e atualiza uma transação por schema: dentro dela confere que o slug
antigo zerou e que o novo tem a mesma foto; qualquer diferença desfaz o schema inteiro. Aborta antes de escrever se o
slug novo já tem linhas (colisão de chave). Reexecução depois de migrado é no-op. `--reverse` troca o sentido do mapa.

Schemas legados `raw_<slug antigo>` (órfãos, arquivados e removidos à parte) ficam fora por padrão; `--exclude-schema`
tira outros (produção: o `analytics` é reconstruído pelo dbt, não recebe UPDATE).

Colunas de texto que citam o slug antigo fora de `portal_slug` (chaves e ids escritos à mão) são só listadas; nada é
corrigido por este script (decisão da Open Question 3: achado novo vira pergunta nova).

Só roda no banco local (Regra 15): `--allow-remote` é a trava explícita, de uso exclusivo do responsável pela janela.

Antes de escrever, o pré-voo classifica todos os schemas contra a foto; divergência em qualquer um aborta sem escrever.
`--allow-growth-public` (rollback depois do deploy) aceita linhas novas em `public` (>= foto) e só reescreve o portal_slug.
O `--exclude-schema` fica gravado na foto; comandos seguintes repetem o mesmo ou omitem. A foto é gravada de forma atômica.

Uso: PYTHONPATH=. uv run --project elt python elt/scripts/migrar_slug_portal.py --from-portais --dry-run
     PYTHONPATH=. uv run --project elt python elt/scripts/migrar_slug_portal.py --from-portais --snapshot-out foto.json
     PYTHONPATH=. uv run --project elt python elt/scripts/migrar_slug_portal.py --from-snapshot foto.json --verify
     PYTHONPATH=. uv run --project elt python elt/scripts/migrar_slug_portal.py --from-snapshot foto.json   # retoma o que faltou
     PYTHONPATH=. uv run --project elt python elt/scripts/migrar_slug_portal.py --from-snapshot foto.json --reverse
"""

import argparse
import csv
import json
import logging
import os
import sys
from dataclasses import dataclass
from decimal import Decimal
from pathlib import Path
from urllib.parse import urlparse

import psycopg2
import yaml
from elt.scripts.run_national_sources import NonLocalDatabaseError, assert_local_database
from psycopg2 import sql

logger = logging.getLogger(__name__)

ROOT = Path(__file__).resolve().parents[2]
PORTALS_DIR = ROOT / "elt" / "portals"
SLUG_COLUMN = "portal_slug"
SYSTEM_SCHEMAS = ("pg_catalog", "information_schema", "pg_toast")
NUMERIC_TYPES = ("smallint", "integer", "bigint", "numeric", "real", "double precision")
TEXT_TYPES = ("text", "character varying", "character")
# Schema de apoio das conferências (fotos antes/depois): não é dado de tenant.
SUPPORT_SCHEMAS = ("paridade",)


class SlugMigrationError(RuntimeError):
    """Pré-condição ou conferência falhou: nada foi escrito (ou o schema foi desfeito)."""


@dataclass(frozen=True)
class TableRef:
    schema: str
    name: str

    @property
    def qualified(self) -> str:
        return f"{self.schema}.{self.name}"

    @property
    def identifier(self) -> sql.Composed:
        return sql.SQL("{}.{}").format(sql.Identifier(self.schema), sql.Identifier(self.name))


# --- mapa de -> para -------------------------------------------------------------------------------------------


def read_map_file(path: Path) -> dict[str, str]:
    """CSV com cabeçalho `de,para` ou JSON `{"de": "para"}`."""
    if path.suffix == ".json":
        return {str(de): str(para) for de, para in json.loads(path.read_text(encoding="utf-8")).items()}
    with path.open(encoding="utf-8", newline="") as handle:
        return {row["de"].strip(): row["para"].strip() for row in csv.DictReader(handle)}


def read_portal_aliases(portals_dir: Path = PORTALS_DIR) -> dict[str, list[str]]:
    """`slug` do yml -> `slugs_legados` (apelidos antigos) de cada portal."""
    configs = (yaml.safe_load(path.read_text(encoding="utf-8")) or {} for path in sorted(portals_dir.glob("*.yml")))
    return {config["slug"]: list(config.get("slugs_legados") or []) for config in configs if config.get("slug")}


def map_from_portals(slugs_present: set[str], portals_dir: Path = PORTALS_DIR) -> dict[str, str]:
    """Cada apelido legado que ainda tem linhas no banco vira `de`; o slug do yml vira `para`."""
    aliases = read_portal_aliases(portals_dir)
    return {legacy: slug for slug, legacies in aliases.items() for legacy in legacies if legacy in slugs_present}


def validate_map(mapping: dict[str, str]) -> None:
    if not mapping:
        raise SlugMigrationError("mapa vazio: nenhum slug antigo para migrar")
    if any(de == para for de, para in mapping.items()):
        raise SlugMigrationError("mapa com `de` igual a `para`")
    cycle = set(mapping) & set(mapping.values())
    if cycle:
        raise SlugMigrationError(f"mapa em cadeia ou ciclo (um slug é origem e destino): {sorted(cycle)}")


def reverse_map(mapping: dict[str, str]) -> dict[str, str]:
    reversed_map = {para: de for de, para in mapping.items()}
    if len(reversed_map) != len(mapping):
        raise SlugMigrationError("reversão ambígua: dois slugs antigos apontam para o mesmo novo")
    return reversed_map


# --- descoberta e foto -----------------------------------------------------------------------------------------


def discover_tables(conn, exclude_schemas: tuple[str, ...]) -> list[TableRef]:
    """Tabelas base com a coluna `portal_slug`, fora dos schemas excluídos."""
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT c.table_schema, c.table_name
            FROM information_schema.columns c
            JOIN information_schema.tables t
              ON t.table_schema = c.table_schema AND t.table_name = c.table_name AND t.table_type = 'BASE TABLE'
            WHERE c.column_name = %s AND c.table_schema <> ALL(%s)
            ORDER BY 1, 2
            """,
            (SLUG_COLUMN, list(SYSTEM_SCHEMAS + SUPPORT_SCHEMAS + exclude_schemas)),
        )
        return [TableRef(schema, name) for schema, name in cur.fetchall()]


def present_slugs(conn, tables: list[TableRef]) -> set[str]:
    """Todos os valores de `portal_slug` que existem nas tabelas (para o `--from-portais`)."""
    found: set[str] = set()
    with conn.cursor() as cur:
        for table in tables:
            cur.execute(
                sql.SQL("SELECT DISTINCT {} FROM {}").format(sql.Identifier(SLUG_COLUMN), table.identifier),
            )
            found.update(row[0] for row in cur.fetchall() if row[0] is not None)
    return found


def numeric_columns(conn, table: TableRef) -> list[str]:
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT column_name FROM information_schema.columns
            WHERE table_schema = %s AND table_name = %s AND data_type = ANY(%s)
            ORDER BY ordinal_position
            """,
            (table.schema, table.name, list(NUMERIC_TYPES)),
        )
        return [row[0] for row in cur.fetchall()]


def table_photo(conn, table: TableRef, slug: str) -> dict:
    """Linhas e soma exata (numeric) de cada coluna numérica do tenant; NaN e infinito não entram na soma."""
    columns = numeric_columns(conn, table)
    sums = [
        sql.SQL("SUM(CASE WHEN {col}::numeric = 'NaN' THEN NULL ELSE {col}::numeric END)::text").format(
            col=sql.Identifier(name)
        )
        for name in columns
    ]
    query = sql.SQL("SELECT COUNT(*){sums} FROM {table} WHERE {slug} = %s").format(
        sums=sql.SQL("").join(sql.SQL(", ") + expression for expression in sums),
        table=table.identifier,
        slug=sql.Identifier(SLUG_COLUMN),
    )
    with conn.cursor() as cur:
        cur.execute(query, (slug,))
        row = cur.fetchone()
    return {"rows": row[0], "sums": {name: _normalize_sum(value) for name, value in zip(columns, row[1:])}}


def _normalize_sum(value: str | None) -> str | None:
    return None if value is None else format(Decimal(value).normalize(), "f")


def photo_all(conn, tables: list[TableRef], slug: str) -> dict[str, dict]:
    """Foto por tabela; só as tabelas que têm linhas do slug entram."""
    photos = {table.qualified: table_photo(conn, table, slug) for table in tables}
    return {name: photo for name, photo in photos.items() if photo["rows"] > 0}


def scan_text_mentions(conn, tables: list[TableRef], slug: str) -> list[dict]:
    """Colunas de texto (fora de `portal_slug`) que citam o slug antigo: só relato, nada é alterado."""
    findings: list[dict] = []
    with conn.cursor() as cur:
        for table in tables:
            cur.execute(
                """
                SELECT column_name FROM information_schema.columns
                WHERE table_schema = %s AND table_name = %s AND data_type = ANY(%s) AND column_name <> %s
                """,
                (table.schema, table.name, list(TEXT_TYPES), SLUG_COLUMN),
            )
            for (column,) in cur.fetchall():
                cur.execute(
                    sql.SQL("SELECT COUNT(*) FROM {} WHERE strpos({}::text, %s) > 0").format(
                        table.identifier, sql.Identifier(column)
                    ),
                    (slug,),
                )
                matches = cur.fetchone()[0]
                if matches:
                    findings.append({"table": table.qualified, "column": column, "rows": matches})
    return findings


def photo_diff(expected: dict[str, dict], actual: dict[str, dict]) -> list[str]:
    """Diferenças de contagem e de soma entre duas fotos (vazio = paridade)."""
    differences = [
        f"{name}: tabela ausente" if name not in actual else _table_diff(name, expected[name], actual[name])
        for name in expected
    ]
    differences += [f"{name}: tabela inesperada" for name in actual if name not in expected]
    return [difference for difference in differences if difference]


def _table_diff(name: str, expected: dict, actual: dict) -> str:
    if expected["rows"] != actual["rows"]:
        return f"{name}: linhas {expected['rows']} != {actual['rows']}"
    wrong = [col for col, total in expected["sums"].items() if actual["sums"].get(col) != total]
    return f"{name}: soma diferente em {', '.join(wrong)}" if wrong else ""


# --- migração --------------------------------------------------------------------------------------------------


def schema_exclusions(mapping: dict[str, str], extra: list[str]) -> tuple[str, ...]:
    """Schemas legados `raw_<slug>` (de qualquer lado do mapa, para valer também na reversão) ficam de fora (arquivados e removidos à parte)."""
    return tuple(extra) + tuple(f"raw_{slug}" for slug in (*mapping, *mapping.values()))


def summarize(problems: list[str], limit: int = 5) -> str:
    extra = f"; e mais {len(problems) - limit}" if len(problems) > limit else ""
    return "; ".join(problems[:limit]) + extra


def photos_by_schema(photos: dict[str, dict]) -> dict[str, dict[str, dict]]:
    grouped: dict[str, dict[str, dict]] = {}
    for name, photo in photos.items():
        grouped.setdefault(name.split(".", 1)[0], {})[name] = photo
    return grouped


def schemas_to_consider(
    tables: list[TableRef], photo: dict[str, dict], growth_schemas: frozenset[str]
) -> dict[str, dict[str, dict]]:
    """Schemas da foto mais os de crescimento (ex.: `public`) mesmo ausentes dela, quando existem no banco."""
    grouped = photos_by_schema(photo)
    present = {table.schema for table in tables}
    return {**{schema: {} for schema in growth_schemas if schema in present}, **grouped}


def rows_at_least(expected: dict[str, dict], actual: dict[str, dict]) -> list[str]:
    """Crescimento permitido: cada tabela da foto tem pelo menos as linhas de antes (as somas não são comparadas)."""
    return [
        f"{name}: linhas {actual.get(name, {}).get('rows', 0)} < {photo['rows']} da foto"
        for name, photo in expected.items()
        if actual.get(name, {}).get("rows", 0) < photo["rows"]
    ]


def schema_state(
    conn, tables: list[TableRef], de: str, para: str, expected: dict[str, dict], grow: bool = False, schema: str = ""
) -> tuple[str, list[str]]:
    """Estado de um schema contra a foto do slug antigo: `original`, `migrado` ou `divergente` (com os motivos).

    Com `grow` (só `public`: inscritos e feedback chegam depois da migração), vale `linhas >= foto` em vez de
    igualdade de linhas e soma, em todas as tabelas do schema; o lado oposto tem de estar vazio. O schema pode estar
    ausente da foto (a cidade não tinha linhas nele): `expected` vazio e `schema` explícito; sem linhas dos dois
    lados o estado é `vazio`.
    """
    by_name = {table.qualified: table for table in tables}
    missing = [name for name in expected if name not in by_name]
    if missing:
        return "divergente", [f"{name}: tabela ausente" for name in missing]
    schema = schema or next(iter(expected)).split(".", 1)[0]
    schema_tables = [t for t in tables if t.schema == schema] if grow else [by_name[name] for name in expected]
    old, new = photo_all(conn, schema_tables, de), photo_all(conn, schema_tables, para)
    old_diff = rows_at_least(expected, old) if grow else photo_diff(expected, old)
    new_diff = rows_at_least(expected, new) if grow else photo_diff(expected, new)
    if not expected and not old and not new:
        return "vazio", []
    if not old_diff and not new:
        return "original", []
    if not new_diff and not old:
        return "migrado", []
    # Só o lado que tem linhas explica a divergência; o lado vazio daria uma "tabela ausente" por tabela.
    problems = (old_diff if old else []) + (new_diff if new else [])
    side = de if old and old_diff else para
    return "divergente", [f"slug '{side}': {d}" for d in problems] or ["nenhum dos lados tem as linhas da foto"]


@dataclass(frozen=True)
class Move:
    de: str
    para: str
    schema: str
    tables: list[TableRef]
    expected: dict[str, dict]
    source_slug: str
    target_slug: str
    grow: bool


def plan_moves(
    conn,
    tables: list[TableRef],
    pairs: dict[str, str],
    photos: dict[str, dict[str, dict]],
    reverse: bool = False,
    growth_schemas: frozenset[str] = frozenset(),
) -> list[Move]:
    """Pré-voo: classifica TODOS os schemas de TODOS os pares antes de escrever; divergência em qualquer um aborta.

    Schema que já está no estado alvo é pulado (retomada); o que está no outro estado e bate com a foto vira um `Move`.
    """
    target = "original" if reverse else "migrado"
    by_name = {table.qualified: table for table in tables}
    moves: list[Move] = []
    blocked: list[str] = []
    for de, para in pairs.items():
        for schema, schema_expected in schemas_to_consider(tables, photos[de], growth_schemas).items():
            grow = schema in growth_schemas
            state, problems = schema_state(conn, tables, de, para, schema_expected, grow, schema)
            if state == "vazio":
                continue
            if state == "divergente":
                hint = " (crescimento esperado? use --allow-growth-public)" if schema == "public" and not grow else ""
                blocked.append(f"{de} -> {para}, schema {schema}{hint}: {summarize(problems)}")
            elif state != target:
                schema_tables = (
                    [t for t in tables if t.schema == schema] if grow else [by_name[n] for n in schema_expected]
                )
                source, destination = (para, de) if reverse else (de, para)
                if not schema_expected and not photo_all(conn, schema_tables, source):
                    continue
                moves.append(Move(de, para, schema, schema_tables, schema_expected, source, destination, grow))
    if blocked:
        raise SlugMigrationError("pré-voo, nada foi escrito. Divergem da foto: " + " | ".join(blocked))
    return moves


def apply_moves(conn, moves: list[Move]) -> dict[str, list[str]]:
    """Executa os movimentos, uma transação por schema. Devolve os schemas movidos por slug antigo."""
    moved: dict[str, list[str]] = {}
    for move in moves:
        _move_schema(conn, move)
        moved.setdefault(move.de, []).append(move.schema)
    return moved


def move_slug(
    conn,
    tables: list[TableRef],
    de: str,
    para: str,
    expected: dict[str, dict],
    reverse: bool = False,
    growth_schemas: frozenset[str] = frozenset(),
) -> list[str]:
    """Um par: planeja (pré-voo) e aplica. Devolve os schemas movidos."""
    moves = plan_moves(conn, tables, {de: para}, {de: expected}, reverse, growth_schemas)
    apply_moves(conn, moves)
    return [move.schema for move in moves]


def _move_schema(conn, move: Move) -> None:
    try:
        with conn.cursor() as cur:
            for table in move.tables:
                cur.execute(
                    sql.SQL("UPDATE {table} SET {slug} = %s WHERE {slug} = %s").format(
                        table=table.identifier, slug=sql.Identifier(SLUG_COLUMN)
                    ),
                    (move.target_slug, move.source_slug),
                )
        arrived = photo_all(conn, move.tables, move.target_slug)
        problems = rows_at_least(move.expected, arrived) if move.grow else photo_diff(move.expected, arrived)
        leftovers = photo_all(conn, move.tables, move.source_slug)
        problems += [f"{name}: ainda tem {photo['rows']} linhas do slug de origem" for name, photo in leftovers.items()]
        if problems:
            raise SlugMigrationError(f"schema {move.schema} desfeito: {summarize(problems)}")
        conn.commit()
        logger.info("schema %s movido: %s tabelas", move.schema, len(move.tables))
    except Exception:
        conn.rollback()
        raise


# --- foto em arquivo e verificação -----------------------------------------------------------------------------


@dataclass(frozen=True)
class Snapshot:
    mapping: dict[str, str]
    photos: dict[str, dict[str, dict]]
    exclude_schemas: tuple[str, ...]


def write_snapshot(
    path: Path, mapping: dict[str, str], photos: dict[str, dict[str, dict]], exclude_schemas: tuple[str, ...] = ()
) -> None:
    """Foto em arquivo, gravada de forma atômica: mapa, fotos e os schemas excluídos (valem nos comandos seguintes)."""
    content = {"map": mapping, "photos": photos, "exclude_schemas": sorted(exclude_schemas)}
    temporary = path.with_name(path.name + ".tmp")
    temporary.write_text(json.dumps(content, indent=2, sort_keys=True), encoding="utf-8")
    os.replace(temporary, path)


def read_snapshot(path: Path) -> Snapshot:
    content = json.loads(path.read_text(encoding="utf-8"))
    return Snapshot(content["map"], content["photos"], tuple(content.get("exclude_schemas", ())))


def verify_against_snapshot(
    conn,
    tables: list[TableRef],
    mapping: dict[str, str],
    snapshot: dict,
    growth_schemas: frozenset[str] = frozenset(),
) -> dict[str, str]:
    """Confere cada schema contra a foto. Devolve `migrado` ou `original` por par; erro se divergir ou estiver misto."""
    states: dict[str, str] = {}
    for de, para in mapping.items():
        if de not in snapshot:
            raise SlugMigrationError(f"foto sem o slug '{de}'")
        per_schema = {
            schema: schema_state(conn, tables, de, para, expected, schema in growth_schemas, schema)
            for schema, expected in schemas_to_consider(tables, snapshot[de], growth_schemas).items()
        }
        per_schema = {schema: result for schema, result in per_schema.items() if result[0] != "vazio"}
        diverging = {schema: problems for schema, (state, problems) in per_schema.items() if state == "divergente"}
        if diverging:
            detail = "; ".join(f"{schema}: {summarize(problems)}" for schema, problems in diverging.items())
            raise SlugMigrationError(f"{de} -> {para}: diverge da foto em {detail}")
        kinds = {schema: state for schema, (state, _) in per_schema.items()}
        if len(set(kinds.values())) != 1:
            partial = sorted(schema for schema, state in kinds.items() if state == "migrado")
            raise SlugMigrationError(
                f"{de} -> {para}: estado misto (migrados: {partial}); retome com --from-snapshot ou reverta com "
                "--from-snapshot --reverse"
            )
        states[de] = next(iter(kinds.values()), "original")
    return states


# --- linha de comando ------------------------------------------------------------------------------------------

# Trava de sessão: duas execuções de escrita ao mesmo tempo no mesmo banco se atropelariam.
ADVISORY_LOCK_KEY = 2811_2025
GROWTH_SCHEMA = "public"


def format_overview(conn, tables: list[TableRef], mapping: dict[str, str]) -> str:
    lines = ["slug_antigo -> slug_novo | schema | tabelas_com_linhas | linhas_antigo | linhas_novo"]
    for de, para in mapping.items():
        old, new = photo_all(conn, tables, de), photo_all(conn, tables, para)
        for schema in sorted({name.split(".")[0] for name in old} | {name.split(".")[0] for name in new}):
            rows_old = [photo["rows"] for name, photo in old.items() if name.startswith(f"{schema}.")]
            rows_new = [photo["rows"] for name, photo in new.items() if name.startswith(f"{schema}.")]
            lines.append(f"{de} -> {para} | {schema} | {len(rows_old)} | {sum(rows_old)} | {sum(rows_new)}")
    return "\n".join(lines)


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--map", type=Path, help="arquivo `de,para` (CSV) ou JSON {de: para}")
    source.add_argument("--from-portais", action="store_true", help="deriva o mapa de `slugs_legados` dos yml")
    source.add_argument(
        "--from-snapshot", type=Path, help="mapa e foto gravados por --snapshot-out (verifica, retoma e reverte)"
    )
    parser.add_argument("--reverse", action="store_true", help="troca o sentido do mapa (volta ao slug antigo)")
    parser.add_argument("--dry-run", action="store_true", help="só relata contagens por schema e menções no texto")
    parser.add_argument(
        "--verify", action="store_true", help="confere o estado atual contra a foto de `--from-snapshot`"
    )
    parser.add_argument("--snapshot-out", type=Path, help="grava a foto do slug antigo antes de migrar")
    parser.add_argument(
        "--exclude-schema",
        action="append",
        default=[],
        help="schema fora da migração (repetível); fica gravado na foto e vale nos comandos seguintes",
    )
    parser.add_argument(
        "--allow-growth-public",
        action="store_true",
        help="rollback depois do deploy: `public` pode ter linhas novas com o slug novo; só o portal_slug é reescrito",
    )
    parser.add_argument(
        "--allow-pooler", action="store_true", help="aceita pooler em modo transação nas escritas (sem trava de sessão)"
    )
    parser.add_argument("--no-scan-text", action="store_true", help="não varre colunas de texto no dry-run")
    parser.add_argument("--allow-remote", action="store_true", help="aceita banco que não é localhost (Regra 15)")
    return parser


def resolve_mapping(args, conn, snapshot: Snapshot | None, exclude_schemas: list[str]) -> dict[str, str]:
    if snapshot:
        mapping = snapshot.mapping
    elif args.map:
        mapping = read_map_file(args.map)
    else:
        tables = discover_tables(conn, tuple(exclude_schemas))
        mapping = map_from_portals(present_slugs(conn, tables))
    return reverse_map(mapping) if args.reverse and not snapshot else mapping


def effective_exclusions(args, snapshot: Snapshot | None) -> list[str]:
    """Com foto, os schemas excluídos são os da foto; passar outros no comando é incoerência e erra."""
    if not snapshot:
        return list(args.exclude_schema)
    if args.exclude_schema and set(args.exclude_schema) != set(snapshot.exclude_schemas):
        raise SlugMigrationError(
            f"--exclude-schema {sorted(args.exclude_schema)} difere do da foto {sorted(snapshot.exclude_schemas)}"
        )
    return list(snapshot.exclude_schemas)


POOLER_PORTS = (6543,)


def looks_like_pooler(database_url: str | None) -> bool:
    """Pooler em modo transação (porta 6543 ou host com `pooler`): o advisory lock de sessão não vale nele."""
    parsed = urlparse(database_url or "")
    return parsed.port in POOLER_PORTS or "pooler" in (parsed.hostname or "").lower()


def acquire_lock(conn) -> None:
    with conn.cursor() as cur:
        cur.execute("SELECT pg_try_advisory_lock(%s)", (ADVISORY_LOCK_KEY,))
        if not cur.fetchone()[0]:
            raise SlugMigrationError("outra execução de escrita deste script está em andamento neste banco")
    conn.commit()


def run(args) -> int:
    if args.reverse and args.from_portais:
        raise SlugMigrationError(
            "--reverse exige --from-snapshot ou --map: o cadastro já não sabe qual apelido foi migrado"
        )
    snapshot = read_snapshot(args.from_snapshot) if args.from_snapshot else None
    exclude_schemas = effective_exclusions(args, snapshot)
    database_url = os.environ.get("DATABASE_URL")
    if not args.allow_remote:
        assert_local_database(database_url)
    if not (args.dry_run or args.verify) and looks_like_pooler(database_url) and not args.allow_pooler:
        raise SlugMigrationError(
            "DATABASE_URL parece apontar para um pooler (porta 6543 ou host com 'pooler'): o lock de sessão não vale "
            "em modo transação. Use a conexão direta ao Postgres na janela (ou --allow-pooler, por sua conta)"
        )
    conn = psycopg2.connect(database_url)
    try:
        read_only = args.dry_run or args.verify
        if read_only:
            conn.set_session(readonly=True)
        else:
            acquire_lock(conn)
        mapping = resolve_mapping(args, conn, snapshot, exclude_schemas)
        if not mapping:
            print("nada a migrar: nenhum slug antigo com linhas no banco (já migrado)")
            return 0
        validate_map(mapping)
        tables = discover_tables(conn, schema_exclusions(mapping, exclude_schemas))
        return _execute(args, conn, tables, mapping, snapshot, tuple(exclude_schemas))
    finally:
        conn.close()


RECOVERY_HINT = (
    "Estado possivelmente misto: retome com --from-snapshot <foto> ou reverta com --from-snapshot <foto> --reverse."
)


def _execute(args, conn, tables: list[TableRef], mapping: dict[str, str], snapshot, exclude_schemas) -> int:
    growth = frozenset({GROWTH_SCHEMA}) if args.allow_growth_public else frozenset()
    if args.verify:
        if not snapshot:
            raise SlugMigrationError("--verify exige --from-snapshot")
        states = verify_against_snapshot(conn, tables, snapshot.mapping, snapshot.photos, growth)
        print("verificado:", ", ".join(f"{de}={state}" for de, state in states.items()))
        return 0
    if args.dry_run:
        print(format_overview(conn, tables, mapping))
        if not args.no_scan_text:
            for de in mapping:
                for finding in scan_text_mentions(conn, tables, de):
                    print(f"menção ao slug '{de}' em texto: {finding}")
        return 0
    pairs, photos, reverse = _plan(args, conn, tables, mapping, snapshot, exclude_schemas)
    moves = plan_moves(conn, tables, pairs, photos, reverse, growth)
    try:
        moved = apply_moves(conn, moves)
    except (SlugMigrationError, psycopg2.Error) as error:
        print(f"INTERROMPIDO: {error}. {RECOVERY_HINT}", file=sys.stderr)
        return 1
    for de, para in pairs.items():
        print(f"{de} -> {para}: {'revertido' if reverse else 'migrado'} (schemas movidos agora: {moved.get(de, [])})")
    return 0


def _plan(args, conn, tables: list[TableRef], mapping: dict[str, str], snapshot, exclude_schemas):
    """Foto e pares da execução. A foto é gravada ANTES do primeiro UPDATE; com `--from-snapshot` ela já existe."""
    if snapshot:
        return snapshot.mapping, snapshot.photos, args.reverse
    if not args.snapshot_out:
        raise SlugMigrationError("a migração exige --snapshot-out: a foto é a rede de segurança da reversão")
    if args.snapshot_out.exists():
        raise SlugMigrationError(f"{args.snapshot_out} já existe: use --from-snapshot para retomar ou reverter")
    photos = {de: photo_all(conn, tables, de) for de in mapping}
    for para in mapping.values():
        collisions = photo_all(conn, tables, para)
        if collisions:
            raise SlugMigrationError(
                f"slug novo '{para}' já tem linhas em {sorted(collisions)}: abortado antes de escrever"
            )
    conn.commit()
    write_snapshot(args.snapshot_out, mapping, photos, exclude_schemas)
    return mapping, photos, False


def main() -> int:
    return main_with(sys.argv[1:])


def main_with(argv: list[str]) -> int:
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    try:
        return run(build_parser().parse_args(argv))
    except (SlugMigrationError, NonLocalDatabaseError, psycopg2.Error) as error:
        print(f"ERRO: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
