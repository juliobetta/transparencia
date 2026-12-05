import os
from typing import Union

from dotenv import load_dotenv
from sqlalchemy import MetaData, Table, text
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.engine import Connection, Engine
from sqlmodel import create_engine

from elt.core.config import PortalConfig, resolve_raw_schema

_engine: Engine | None = None
_table_cache: dict[tuple[str, str], Table] = {}

Connectable = Union[Engine, Connection]


def normalize_database_url(url: str) -> str:
    # provedores (ex.: Supabase) entregam "postgres://", que o SQLAlchemy 2 não reconhece
    for scheme in ("postgres://", "postgresql://"):
        if url.startswith(scheme):
            return "postgresql+psycopg2://" + url[len(scheme) :]
    return url


def get_engine() -> Engine:
    global _engine
    if _engine is None:
        load_dotenv()
        url = os.environ.get("DATABASE_URL")
        if not url:
            raise RuntimeError("DATABASE_URL environment variable is not set")
        _engine = create_engine(normalize_database_url(url))
    return _engine


def create_tables(engine: Engine) -> None:
    pass  # tabelas raw criadas dinamicamente pelo elt/load; noop mantido para compatibilidade


def _get_table(db: Connectable, table_name: str, schema: str | None = None) -> Table:
    engine = db.engine if isinstance(db, Connection) else db
    target_schema = schema or resolve_raw_schema(PortalConfig.from_env())
    key = (str(engine.url), f"{target_schema}.{table_name}")
    if key not in _table_cache:
        meta = MetaData()
        with engine.connect() as conn:
            meta.reflect(bind=conn, schema=target_schema, only=[table_name])
        _table_cache[key] = meta.tables[f"{target_schema}.{table_name}"]
    return _table_cache[key]


def _execute(db: Connectable, stmt, params=None):
    if isinstance(db, Engine):
        with db.connect() as conn:
            result = conn.execute(stmt, params or {})
            conn.commit()
            return result
    else:
        return db.execute(stmt, params or {})


def upsert(
    db: Connectable,
    table_name: str,
    rows: list[dict],
    key_cols: list[str],
    schema: str | None = None,
) -> int:
    if not rows:
        return 0
    table = _get_table(db, table_name, schema=schema)
    valid_cols = {col.name for col in table.columns}
    filtered = [{k: v for k, v in r.items() if k in valid_cols} for r in rows]
    filtered = [r for r in filtered if r and all(r.get(k) is not None for k in key_cols)]
    if not filtered:
        return 0
    seen: dict[tuple, dict] = {}
    for r in filtered:
        seen[tuple(r.get(k) for k in key_cols)] = r
    filtered = list(seen.values())
    all_cols = {k for r in filtered for k in r}
    filtered = [{k: r.get(k) for k in all_cols} for r in filtered]
    stmt = pg_insert(table).values(filtered)
    update_cols = {c: stmt.excluded[c] for c in all_cols if c not in key_cols}
    stmt = (
        stmt.on_conflict_do_update(index_elements=key_cols, set_=update_cols)
        if update_cols
        else stmt.on_conflict_do_nothing(index_elements=key_cols)
    )
    _execute(db, stmt)
    return len(filtered)


def set_metadata(db: Connectable, key: str, value: str, portal_slug: str) -> None:
    table = _get_table(db, "metadata", schema=resolve_raw_schema(PortalConfig.load(portal_slug)))
    stmt = pg_insert(table).values(portal_slug=portal_slug, key=key, value=value)
    stmt = stmt.on_conflict_do_update(index_elements=["portal_slug", "key"], set_={"value": value})
    _execute(db, stmt)


def get_metadata(db: Connectable, key: str, portal_slug: str) -> str | None:
    query = text("SELECT value FROM dim_metadata WHERE key = :key AND portal_slug = :slug")
    if isinstance(db, Engine):
        with db.connect() as conn:
            row = conn.execute(query, {"key": key, "slug": portal_slug}).fetchone()
    else:
        row = db.execute(query, {"key": key, "slug": portal_slug}).fetchone()
    return row[0] if row else None


def get_empresas(_conn: Connectable | None = None) -> dict[str, str]:
    return PortalConfig.from_env().load_orgaos()
