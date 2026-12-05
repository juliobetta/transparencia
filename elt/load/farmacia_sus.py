"""Carregador do estoque de medicamentos (BNAFAR/Hórus) e CNES no schema raw_farmacia_sus.

Todas as colunas são TEXT (Regra 16) e as chaves primárias incluem portal_slug (Regra 23).
O estoque é append-only e idempotente: a chave é (portal_slug, id_registro, data_posicao_estoque) e
reexecuções no mesmo dia apenas atualizam a linha. `coletas` acumula uma linha por execução
(portal_slug, data_coleta), inclusive as com falha, que nunca apagam o histórico de estoque.
"""

from __future__ import annotations

import json
import logging
from datetime import datetime
from pathlib import Path
from typing import Any, Callable

from sqlalchemy import MetaData, Table, delete, text
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.engine import Connection, Engine

from elt.core.db import Connectable

logger = logging.getLogger(__name__)

SCHEMA_PADRAO = "raw_farmacia_sus"
# 5000 linhas x ~9 colunas fica abaixo do limite de 65535 parâmetros do protocolo Postgres.
TAMANHO_LOTE = 5000


def _migrar_chave_primaria(schema: str, tabela: str, colunas: list[str], limpeza_legada: str = "") -> str:
    """Bloco DO idempotente: troca a PK da tabela legada só quando ela ainda difere da esperada (`limpeza_legada` roda antes, só nessa troca)."""
    esperado = ", ".join(f"'{c}'" for c in sorted(colunas))
    lista = ", ".join(f'"{c}"' for c in colunas)
    alvo = f'"{schema}"."{tabela}"'
    preparo = " ".join(
        f'UPDATE {alvo} SET "{c}" = \'\' WHERE "{c}" IS NULL; ALTER TABLE {alvo} ALTER COLUMN "{c}" SET NOT NULL;'
        for c in colunas
        if c != "portal_slug" and c != "id_registro"
    )
    return f"""DO $migracao$
    DECLARE
        pk_atual TEXT[];
        nome_pk TEXT;
    BEGIN
        SELECT array_agg(a.attname::text ORDER BY a.attname::text), min(c.conname::text)
        INTO pk_atual, nome_pk
        FROM pg_constraint c
        JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
        WHERE c.conrelid = '{alvo}'::regclass AND c.contype = 'p';
        IF pk_atual IS DISTINCT FROM ARRAY[{esperado}]::TEXT[] THEN
            {limpeza_legada}
            {preparo}
            IF nome_pk IS NOT NULL THEN
                EXECUTE format('ALTER TABLE {alvo} DROP CONSTRAINT %I', nome_pk);
            END IF;
            ALTER TABLE {alvo} ADD PRIMARY KEY ({lista});
        END IF;
    END
    $migracao$;"""


def _municipios_por_sistema_ddl(schema: str) -> str:
    # Coleta estadual por código IBGE, sem portal_slug: não pertence a nenhum tenant.
    return f"""
    CREATE SCHEMA IF NOT EXISTS "{schema}";

    CREATE TABLE IF NOT EXISTS "{schema}"."municipios_por_sistema" (
        "codigo_uf" TEXT NOT NULL,
        "codigo_ibge6" TEXT NOT NULL,
        "sigla_sistema_origem" TEXT NOT NULL,
        "data_coleta" TEXT NOT NULL,
        PRIMARY KEY ("codigo_uf", "codigo_ibge6", "sigla_sistema_origem", "data_coleta")
    );
    """


def ensure_farmacia_sus_tables(engine: Connectable, schema: str = SCHEMA_PADRAO) -> None:
    # Linhas legadas com data fora do formato ISO têm id_registro de outra hash; a próxima coleta as recarrega normalizadas.
    limpeza_estoque_legado = (
        f'DELETE FROM "{schema}"."estoque_medicamentos" '
        "WHERE data_posicao_estoque IS NOT NULL AND data_posicao_estoque <> '' "
        "AND data_posicao_estoque !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$';"
    )
    ddl = f"""
    CREATE SCHEMA IF NOT EXISTS "{schema}";

    CREATE TABLE IF NOT EXISTS "{schema}"."estoque_medicamentos" (
        "portal_slug" TEXT NOT NULL,
        "id_registro" TEXT NOT NULL,
        "codigo_cnes" TEXT,
        "nome_medicamento" TEXT,
        "numero_lote" TEXT,
        "data_validade" TEXT,
        "quantidade_estoque" TEXT,
        "data_posicao_estoque" TEXT NOT NULL DEFAULT '',
        "sigla_sistema_origem" TEXT,
        "data_coleta" TEXT,
        PRIMARY KEY ("portal_slug", "id_registro", "data_posicao_estoque")
    );

    CREATE TABLE IF NOT EXISTS "{schema}"."estabelecimentos_cnes" (
        "portal_slug" TEXT NOT NULL,
        "codigo_cnes" TEXT NOT NULL,
        "nome_estabelecimento" TEXT,
        "endereco_estabelecimento" TEXT,
        "telefone_estabelecimento" TEXT,
        "latitude_estabelecimento" TEXT,
        "longitude_estabelecimento" TEXT,
        "data_coleta" TEXT,
        PRIMARY KEY ("portal_slug", "codigo_cnes")
    );

    CREATE TABLE IF NOT EXISTS "{schema}"."coletas" (
        "portal_slug" TEXT NOT NULL,
        "codigo_ibge6" TEXT,
        "status_coleta" TEXT,
        "total_registros_estoque" TEXT,
        "total_registros_cnes" TEXT,
        "mensagem_erro" TEXT,
        "data_coleta" TEXT NOT NULL,
        PRIMARY KEY ("portal_slug", "data_coleta")
    );

    ALTER TABLE "{schema}"."estoque_medicamentos" ADD COLUMN IF NOT EXISTS "sigla_sistema_origem" TEXT;

    ALTER TABLE "{schema}"."estoque_medicamentos" ADD COLUMN IF NOT EXISTS "data_validade" TEXT;

    {_migrar_chave_primaria(schema, "estoque_medicamentos", ["portal_slug", "id_registro", "data_posicao_estoque"], limpeza_estoque_legado)}

    {_migrar_chave_primaria(schema, "coletas", ["portal_slug", "data_coleta"])}

    {_municipios_por_sistema_ddl(schema)}
    """
    if isinstance(engine, Engine):
        with engine.begin() as conn:
            conn.execute(text(ddl))
    elif isinstance(engine, Connection):
        engine.execute(text(ddl))


SISTEMA_ORIGEM_HORUS = "HORUS"
SISTEMA_ORIGEM_BNAFAR = "SI_BNAFAR"
SISTEMA_ORIGEM_SEM_ESTOQUE = "sem_estoque"
# Queda menor que isto é oscilação normal da API (resposta vazia pontual), não migração do Hórus.
MINIMO_QUEDA_HORUS = 3


def ensure_municipios_por_sistema_table(engine: Connectable, schema: str = SCHEMA_PADRAO) -> None:
    ddl = _municipios_por_sistema_ddl(schema)
    if isinstance(engine, Engine):
        with engine.begin() as conn:
            conn.execute(text(ddl))
    elif isinstance(engine, Connection):
        engine.execute(text(ddl))


def horus_dropped_without_bnafar_rise(previous: dict[str, int], current: dict[str, int]) -> bool:
    """Queda de municípios em HORUS (a partir de MINIMO_QUEDA_HORUS) que a subida em SI_BNAFAR não compensa."""
    horus_drop = previous.get(SISTEMA_ORIGEM_HORUS, 0) - current.get(SISTEMA_ORIGEM_HORUS, 0)
    bnafar_rise = current.get(SISTEMA_ORIGEM_BNAFAR, 0) - previous.get(SISTEMA_ORIGEM_BNAFAR, 0)
    return horus_drop >= MINIMO_QUEDA_HORUS and bnafar_rise < horus_drop


def _municipalities_per_system(engine: Engine, schema: str, codigo_uf: str, data_coleta: str) -> dict[str, int]:
    with engine.connect() as conn:
        rows = conn.execute(
            text(
                f'SELECT sigla_sistema_origem, count(DISTINCT codigo_ibge6) FROM "{schema}"."municipios_por_sistema" '
                "WHERE codigo_uf = :codigo_uf AND data_coleta = :data_coleta GROUP BY sigla_sistema_origem"
            ),
            {"codigo_uf": codigo_uf, "data_coleta": data_coleta},
        ).fetchall()
    return {sigla: total for sigla, total in rows}


def load_municipios_por_sistema(engine: Engine, rows: list[dict[str, Any]], schema: str = SCHEMA_PADRAO) -> int:
    """Acumula uma coleta por execução e avisa quando HORUS cai sem SI_BNAFAR compensar (migração do Hórus)."""
    ensure_municipios_por_sistema_table(engine, schema)
    if not rows:
        return 0
    tbl = Table("municipios_por_sistema", MetaData(), schema=schema, autoload_with=engine)
    deduped = list(
        {
            (r["codigo_uf"], r["codigo_ibge6"], r["sigla_sistema_origem"], r["data_coleta"]): {
                c.name: _text_or_none(r.get(c.name)) for c in tbl.columns
            }
            for r in rows
        }.values()
    )
    codigo_uf = str(rows[0]["codigo_uf"])
    data_coleta = str(rows[0]["data_coleta"])
    with engine.connect() as conn:
        collected_dates = [
            row[0]
            for row in conn.execute(
                text(
                    f'SELECT DISTINCT data_coleta FROM "{schema}"."municipios_por_sistema" WHERE codigo_uf = :codigo_uf'
                ),
                {"codigo_uf": codigo_uf},
            )
        ]
    # Comparação como data, não como texto: o formato gravado pode variar entre coletas.
    current_moment = datetime.fromisoformat(data_coleta)
    previous_date = max(
        (d for d in collected_dates if datetime.fromisoformat(d) < current_moment),
        key=datetime.fromisoformat,
        default=None,
    )
    with engine.begin() as conn:
        conn.execute(pg_insert(tbl).values(deduped).on_conflict_do_nothing())
    if previous_date:
        previous = _municipalities_per_system(engine, schema, codigo_uf, str(previous_date))
        current = _municipalities_per_system(engine, schema, codigo_uf, data_coleta)
        if horus_dropped_without_bnafar_rise(previous, current):
            logger.warning(
                "Municipalities with stock in %s fell from %d to %d (UF %s) without a matching rise in %s (%d to %d); "
                "municipalities without stock went from %d to %d (empty responses also lower the count)",
                SISTEMA_ORIGEM_HORUS,
                previous.get(SISTEMA_ORIGEM_HORUS, 0),
                current.get(SISTEMA_ORIGEM_HORUS, 0),
                codigo_uf,
                SISTEMA_ORIGEM_BNAFAR,
                previous.get(SISTEMA_ORIGEM_BNAFAR, 0),
                current.get(SISTEMA_ORIGEM_BNAFAR, 0),
                previous.get(SISTEMA_ORIGEM_SEM_ESTOQUE, 0),
                current.get(SISTEMA_ORIGEM_SEM_ESTOQUE, 0),
            )
    return len(deduped)


def _replace_portal_rows(
    engine: Connectable,
    schema: str,
    table_name: str,
    portal_slug: str,
    rows: list[dict[str, Any]],
    key_cols: list[str],
    replace: bool,
    garantir_tabelas: Callable[[Connectable, str], None] | None = None,
) -> int:
    (garantir_tabelas or ensure_farmacia_sus_tables)(engine, schema)
    tbl = Table(table_name, MetaData(), schema=schema, autoload_with=engine)

    deduped = list(
        {
            tuple(row.get(k) for k in key_cols): {c.name: _text_or_none(row.get(c.name)) for c in tbl.columns}
            for row in rows
        }.values()
    )

    def _execute(conn: Connection) -> None:
        if replace:
            conn.execute(delete(tbl).where(tbl.c.portal_slug == portal_slug))
        if deduped:
            stmt = pg_insert(tbl).values(deduped)
            non_pk = [c.name for c in tbl.columns if c.name not in key_cols]
            conn.execute(
                stmt.on_conflict_do_update(index_elements=key_cols, set_={c: stmt.excluded[c] for c in non_pk})
            )

    if isinstance(engine, Engine):
        with engine.begin() as conn:
            _execute(conn)
    elif isinstance(engine, Connection):
        _execute(engine)
    return len(deduped)


def _text_or_none(value: Any) -> str | None:
    return None if value is None else str(value)


def load_farmacia_sus_estoque(
    engine: Connectable, rows: list[dict[str, Any]], portal_slug: str, schema: str = SCHEMA_PADRAO
) -> int:
    """Grava o estoque em modo append-only: upsert por (portal, registro, data de posição), sem apagar histórico."""
    linhas = [{**row, "data_posicao_estoque": row.get("data_posicao_estoque") or ""} for row in rows]
    return _replace_portal_rows(
        engine,
        schema,
        "estoque_medicamentos",
        portal_slug,
        linhas,
        ["portal_slug", "id_registro", "data_posicao_estoque"],
        replace=False,
    )


def load_farmacia_sus_estabelecimentos(
    engine: Connectable, rows: list[dict[str, Any]], portal_slug: str, schema: str = SCHEMA_PADRAO
) -> int:
    return _replace_portal_rows(
        engine, schema, "estabelecimentos_cnes", portal_slug, rows, ["portal_slug", "codigo_cnes"], replace=True
    )


def load_farmacia_sus_coletas(
    engine: Connectable, rows: list[dict[str, Any]], portal_slug: str, schema: str = SCHEMA_PADRAO
) -> int:
    """Acumula uma linha por execução (portal_slug, data_coleta), inclusive coletas com falha."""
    return _replace_portal_rows(
        engine, schema, "coletas", portal_slug, rows, ["portal_slug", "data_coleta"], replace=False
    )


def load_farmacia_sus_dir(engine: Connectable, directory: Path, portal_slug: str, schema: str = SCHEMA_PADRAO) -> int:
    """Carrega os JSONs da pasta `farmacia_sus`: estoque e CNES primeiro, `coletas` por último.

    Assim uma coleta só é marcada como `sucesso` depois que o estoque foi persistido.
    """
    loaders = {
        "estoque_medicamentos.json": load_farmacia_sus_estoque,
        "estabelecimentos_cnes.json": load_farmacia_sus_estabelecimentos,
        "coletas.json": load_farmacia_sus_coletas,
    }
    total = 0
    for nome, loader in loaders.items():
        arquivo = directory / nome
        if arquivo.exists():
            total += loader(engine, json.loads(arquivo.read_text(encoding="utf-8")), portal_slug, schema)
    for arquivo in sorted(directory.glob("*.json")):
        if arquivo.name not in loaders:
            logger.warning("Arquivo sem loader ignorado em farmacia_sus: %s", arquivo.name)
    return total
