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


def without_schemas(photos: dict[str, dict[str, dict]], excluded: list[str]) -> dict[str, dict[str, dict]]:
    """Foto sem as tabelas dos schemas excluídos (`--exclude-schema`): a foto pode ter sido tirada com eles."""
    return {
        slug: {name: photo for name, photo in tables.items() if name.split(".", 1)[0] not in excluded}
        for slug, tables in photos.items()
    }


def photos_by_schema(photos: dict[str, dict]) -> dict[str, dict[str, dict]]:
    grouped: dict[str, dict[str, dict]] = {}
    for name, photo in photos.items():
        grouped.setdefault(name.split(".", 1)[0], {})[name] = photo
    return grouped


def schema_state(conn, tables: list[TableRef], de: str, para: str, expected: dict[str, dict]) -> tuple[str, list[str]]:
    """Estado de um schema contra a foto do slug antigo: `original`, `migrado` ou `divergente` (com os motivos)."""
    by_name = {table.qualified: table for table in tables}
    missing = [name for name in expected if name not in by_name]
    if missing:
        return "divergente", [f"{name}: tabela ausente" for name in missing]
    schema_tables = [by_name[name] for name in expected]
    old, new = photo_all(conn, schema_tables, de), photo_all(conn, schema_tables, para)
    old_diff, new_diff = photo_diff(expected, old), photo_diff(expected, new)
    if not old_diff and not new:
        return "original", []
    if not new_diff and not old:
        return "migrado", []
    # Só o lado que tem linhas explica a divergência; o lado vazio daria uma "tabela ausente" por tabela.
    problems = (old_diff if old else []) + (new_diff if new else [])
    return "divergente", [f"slug '{de if old_diff and old else para}': {d}" for d in problems] or [
        "nenhum dos lados tem as linhas da foto"
    ]


def move_slug(
    conn, tables: list[TableRef], de: str, para: str, expected: dict[str, dict], reverse: bool = False
) -> list[str]:
    """Leva o slug ao estado alvo (`migrado`, ou `original` se `reverse`), um schema por vez, retomável.

    `expected` é a foto do slug antigo. Schema que já está no alvo é pulado (retomada); schema fora do alvo e
    igual à foto é movido numa transação própria; schema que não bate com a foto em nenhum dos lados aborta.
    """
    target = "original" if reverse else "migrado"
    source_slug, target_slug = (para, de) if reverse else (de, para)
    by_name = {table.qualified: table for table in tables}
    moved: list[str] = []
    for schema, schema_expected in photos_by_schema(expected).items():
        state, problems = schema_state(conn, tables, de, para, schema_expected)
        if state == "divergente":
            raise SlugMigrationError(f"schema {schema} diverge da foto, nada foi escrito nele: {summarize(problems)}")
        if state == target:
            continue
        schema_tables = [by_name[name] for name in schema_expected]
        _move_schema(conn, schema, schema_tables, source_slug, target_slug, schema_expected)
        moved.append(schema)
    return moved


def _move_schema(
    conn, schema: str, tables: list[TableRef], source_slug: str, target_slug: str, expected: dict[str, dict]
) -> None:
    try:
        with conn.cursor() as cur:
            for table in tables:
                cur.execute(
                    sql.SQL("UPDATE {table} SET {slug} = %s WHERE {slug} = %s").format(
                        table=table.identifier, slug=sql.Identifier(SLUG_COLUMN)
                    ),
                    (target_slug, source_slug),
                )
        problems = photo_diff(expected, photo_all(conn, tables, target_slug))
        leftovers = photo_all(conn, tables, source_slug)
        problems += [f"{name}: ainda tem {photo['rows']} linhas do slug de origem" for name, photo in leftovers.items()]
        if problems:
            raise SlugMigrationError(f"schema {schema} desfeito: {summarize(problems)}")
        conn.commit()
        logger.info("schema %s movido: %s tabelas", schema, len(tables))
    except Exception:
        conn.rollback()
        raise


# --- foto em arquivo e verificação -----------------------------------------------------------------------------


def write_snapshot(path: Path, mapping: dict[str, str], photos: dict[str, dict[str, dict]]) -> None:
    """Foto em arquivo: o mapa `de -> para` vai junto, para verificar e reverter sem depender do banco."""
    path.write_text(json.dumps({"map": mapping, "photos": photos}, indent=2, sort_keys=True), encoding="utf-8")


def read_snapshot(path: Path) -> tuple[dict[str, str], dict[str, dict[str, dict]]]:
    content = json.loads(path.read_text(encoding="utf-8"))
    return content["map"], content["photos"]


def verify_against_snapshot(conn, tables: list[TableRef], mapping: dict[str, str], snapshot: dict) -> dict[str, str]:
    """Confere cada schema contra a foto. Devolve `migrado` ou `original` por par; erro se divergir ou estiver misto."""
    states: dict[str, str] = {}
    for de, para in mapping.items():
        if de not in snapshot:
            raise SlugMigrationError(f"foto sem o slug '{de}'")
        per_schema = {
            schema: schema_state(conn, tables, de, para, expected)
            for schema, expected in photos_by_schema(snapshot[de]).items()
        }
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
        "--from-snapshot", type=Path, help="mapa e foto gravados por --snapshot-out (verifica e reverte)"
    )
    parser.add_argument("--reverse", action="store_true", help="troca o sentido do mapa (volta ao slug antigo)")
    parser.add_argument("--dry-run", action="store_true", help="só relata contagens por schema e menções no texto")
    parser.add_argument(
        "--verify", action="store_true", help="confere o estado atual contra a foto de `--from-snapshot`"
    )
    parser.add_argument("--snapshot-out", type=Path, help="grava a foto do slug antigo antes de migrar")
    parser.add_argument("--exclude-schema", action="append", default=[], help="schema fora da migração (repetível)")
    parser.add_argument("--no-scan-text", action="store_true", help="não varre colunas de texto no dry-run")
    parser.add_argument("--allow-remote", action="store_true", help="aceita banco que não é localhost (Regra 15)")
    return parser


def resolve_mapping(args, conn) -> dict[str, str]:
    if args.from_snapshot:
        mapping = read_snapshot(args.from_snapshot)[0]
    elif args.map:
        mapping = read_map_file(args.map)
    else:
        tables = discover_tables(conn, tuple(args.exclude_schema))
        mapping = map_from_portals(present_slugs(conn, tables))
    return reverse_map(mapping) if args.reverse else mapping


def run(args) -> int:
    if args.reverse and args.from_portais:
        raise SlugMigrationError(
            "--reverse exige --from-snapshot ou --map: o cadastro já não sabe qual apelido foi migrado"
        )
    database_url = os.environ.get("DATABASE_URL")
    if not args.allow_remote:
        assert_local_database(database_url)
    conn = psycopg2.connect(database_url)
    try:
        if args.dry_run or args.verify:
            conn.set_session(readonly=True)
        mapping = resolve_mapping(args, conn)
        if not mapping:
            print("nada a migrar: nenhum slug antigo com linhas no banco (já migrado)")
            return 0
        validate_map(mapping)
        tables = discover_tables(conn, schema_exclusions(mapping, args.exclude_schema))
        return _execute(args, conn, tables, mapping)
    finally:
        conn.close()


def _execute(args, conn, tables: list[TableRef], mapping: dict[str, str]) -> int:
    if args.verify:
        if not args.from_snapshot:
            raise SlugMigrationError("--verify exige --from-snapshot")
        saved_map, photos = read_snapshot(args.from_snapshot)
        states = verify_against_snapshot(conn, tables, saved_map, without_schemas(photos, args.exclude_schema))
        print("verificado:", ", ".join(f"{de}={state}" for de, state in states.items()))
        return 0
    if args.dry_run:
        print(format_overview(conn, tables, mapping))
        if not args.no_scan_text:
            for de in mapping:
                for finding in scan_text_mentions(conn, tables, de):
                    print(f"menção ao slug '{de}' em texto: {finding}")
        return 0
    pairs, expected, reverse = _plan(args, conn, tables, mapping)
    failed = False
    for de, para in pairs.items():
        try:
            moved = move_slug(conn, tables, de, para, expected[de], reverse)
        except SlugMigrationError as error:
            print(f"{de} -> {para}: INTERROMPIDO ({error}). {RECOVERY_HINT}", file=sys.stderr)
            failed = True
            break
        print(f"{de} -> {para}: {'revertido' if reverse else 'migrado'} (schemas movidos agora: {moved or 'nenhum'})")
    return 1 if failed else 0


RECOVERY_HINT = (
    "Estado possivelmente misto: retome com --from-snapshot <foto> ou reverta com --from-snapshot <foto> --reverse."
)


def _plan(args, conn, tables: list[TableRef], mapping: dict[str, str]):
    """Foto e pares da execução. A foto é gravada ANTES do primeiro UPDATE; com `--from-snapshot` ela já existe."""
    if args.from_snapshot:
        saved_map, photos = read_snapshot(args.from_snapshot)
        return saved_map, without_schemas(photos, args.exclude_schema), args.reverse
    if not args.snapshot_out:
        raise SlugMigrationError("a migração exige --snapshot-out: a foto é a rede de segurança da reversão")
    if args.snapshot_out.exists():
        raise SlugMigrationError(f"{args.snapshot_out} já existe: use --from-snapshot para retomar ou reverter")
    photos = {de: photo_all(conn, tables, de) for de in mapping}
    for de, para in mapping.items():
        collisions = photo_all(conn, tables, para)
        if collisions:
            raise SlugMigrationError(
                f"slug novo '{para}' já tem linhas em {sorted(collisions)}: abortado antes de escrever"
            )
    conn.commit()
    write_snapshot(args.snapshot_out, mapping, photos)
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
