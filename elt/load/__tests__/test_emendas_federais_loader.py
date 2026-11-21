from datetime import datetime, timezone

import pytest
from elt.load.emendas_federais import SCHEMA, ensure_emendas_federais_tables, load_emendas_federais
from sqlalchemy import text

LOADED_AT = datetime(2026, 11, 20, 9, 0, tzinfo=timezone.utc)
PRINCIPAL = {"Código da Emenda": "202511110001", "Valor Pago": "50,00", "data_arquivo": "2026-11-19"}
BENEFICIARY = {"Código da Emenda": "202511110001", "Valor Recebido": "10,00", "data_arquivo": "2026-11-19"}


@pytest.fixture
def clean(engine):
    def wipe():
        ensure_emendas_federais_tables(engine)
        with engine.begin() as conn:
            for table in ("principal", "por_favorecido", "plano_transferencia_especial"):
                conn.execute(text(f'DELETE FROM "{SCHEMA}"."{table}"'))

    wipe()
    yield
    wipe()


def _rows(engine, table):
    with engine.connect() as conn:
        return conn.execute(
            text(
                f'SELECT portal_slug, ordem_linha, codigo_emenda, data_arquivo FROM "{SCHEMA}"."{table}" ORDER BY 1, 2'
            )
        ).fetchall()


@pytest.mark.usefixtures("clean")
def test_stores_text_with_portal_slug_and_file_date(engine):
    count = load_emendas_federais(engine, "principal", "cidade-a", [PRINCIPAL], LOADED_AT)

    assert count == 1
    assert _rows(engine, "principal") == [("cidade-a", "1", "202511110001", "2026-11-19")]


@pytest.mark.usefixtures("clean")
def test_reload_replaces_the_portal_without_duplicating(engine):
    load_emendas_federais(engine, "por_favorecido", "cidade-a", [BENEFICIARY, BENEFICIARY], LOADED_AT)
    load_emendas_federais(engine, "por_favorecido", "cidade-a", [BENEFICIARY], LOADED_AT)

    assert len(_rows(engine, "por_favorecido")) == 1


@pytest.mark.usefixtures("clean")
def test_replaces_only_the_same_portal(engine):
    load_emendas_federais(engine, "principal", "cidade-a", [PRINCIPAL], LOADED_AT)
    load_emendas_federais(engine, "principal", "cidade-b", [PRINCIPAL], LOADED_AT)
    load_emendas_federais(engine, "principal", "cidade-a", [], LOADED_AT)

    assert [row[0] for row in _rows(engine, "principal")] == ["cidade-b"]


def test_existing_table_without_the_function_columns_gets_them(engine):
    schema = "raw_emendas_federais_coluna_nova"
    with engine.begin() as conn:
        conn.execute(text(f'DROP SCHEMA IF EXISTS "{schema}" CASCADE'))
        conn.execute(text(f'CREATE SCHEMA "{schema}"'))
        conn.execute(text(f'CREATE TABLE "{schema}"."principal" ("portal_slug" TEXT, "ordem_linha" TEXT)'))
    try:
        ensure_emendas_federais_tables(engine, schema)
        with engine.connect() as conn:
            columns = conn.execute(
                text(
                    "SELECT column_name FROM information_schema.columns "
                    "WHERE table_schema = :s AND table_name = 'principal'"
                ),
                {"s": schema},
            ).scalars()
            assert {"codigo_funcao", "nome_funcao"} <= set(columns)
    finally:
        with engine.begin() as conn:
            conn.execute(text(f'DROP SCHEMA "{schema}" CASCADE'))
