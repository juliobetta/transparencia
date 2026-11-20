from datetime import datetime, timezone

import pytest
from elt.load.tcerj import SCHEMA, ensure_tcerj_tables, load_tcerj_year
from sqlalchemy import text

LOADED_AT = datetime(2026, 11, 19, 9, 0, tzinfo=timezone.utc)
CONTRACT = {
    "Ente": "ITAPERUNA",
    "UnidadeGestora": "24",
    "NumeroContrato": "001/2025",
    "Contratado": "ACF DA SILVA LTDA - ME",
    "ValorContrato": 2171278.0,
    "ValorPago": 3473329.93,
    "Modalidade": None,
}


@pytest.fixture
def clean(engine):
    def wipe():
        ensure_tcerj_tables(engine)
        with engine.begin() as conn:
            conn.execute(text(f'DELETE FROM "{SCHEMA}"."contratos"'))
            conn.execute(text(f'DELETE FROM "{SCHEMA}"."licitacoes"'))

    wipe()
    yield
    wipe()


def _rows(engine, table):
    with engine.connect() as conn:
        return conn.execute(
            text(
                f'SELECT portal_slug, ano, ordem_linha, valor_pago, hash_conteudo FROM "{SCHEMA}"."{table}" ORDER BY 1, 2, 3'
            )
        ).fetchall()


@pytest.mark.usefixtures("clean")
def test_keeps_repeated_identical_rows_with_same_hash(engine):
    count = load_tcerj_year(engine, "contratos", "cidade-a", 2025, [CONTRACT, CONTRACT], LOADED_AT)
    rows = _rows(engine, "contratos")
    assert count == 2
    assert len(rows) == 2
    assert rows[0].hash_conteudo == rows[1].hash_conteudo
    assert rows[0].valor_pago == "3473329.93"


@pytest.mark.usefixtures("clean")
def test_reload_replaces_the_year_without_duplicating(engine):
    load_tcerj_year(engine, "contratos", "cidade-a", 2025, [CONTRACT, CONTRACT], LOADED_AT)
    load_tcerj_year(engine, "contratos", "cidade-a", 2025, [CONTRACT], LOADED_AT)
    assert len(_rows(engine, "contratos")) == 1


@pytest.mark.usefixtures("clean")
def test_replaces_only_the_same_portal_and_year(engine):
    load_tcerj_year(engine, "contratos", "cidade-a", 2025, [CONTRACT], LOADED_AT)
    load_tcerj_year(engine, "contratos", "cidade-b", 2025, [CONTRACT], LOADED_AT)
    load_tcerj_year(engine, "contratos", "cidade-a", 2024, [CONTRACT], LOADED_AT)
    load_tcerj_year(engine, "contratos", "cidade-a", 2025, [], LOADED_AT)
    assert {(r.portal_slug, r.ano) for r in _rows(engine, "contratos")} == {("cidade-b", "2025"), ("cidade-a", "2024")}


@pytest.mark.usefixtures("clean")
def test_empty_year_loads_zero_rows_without_failing(engine):
    assert load_tcerj_year(engine, "licitacoes", "cidade-a", 2022, [], LOADED_AT) == 0


@pytest.mark.usefixtures("clean")
def test_failed_insert_keeps_the_previous_rows(engine):
    load_tcerj_year(engine, "contratos", "cidade-a", 2025, [CONTRACT], LOADED_AT)
    with pytest.raises(Exception):
        load_tcerj_year(engine, "contratos", "cidade-a", 2025, [{**CONTRACT, "Objeto": "a\x00b"}], LOADED_AT)
    assert len(_rows(engine, "contratos")) == 1
