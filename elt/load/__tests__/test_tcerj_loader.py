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


def _run_main(monkeypatch, engine, run_dir):
    import sys
    from types import SimpleNamespace

    from elt.load import run as load_run

    monkeypatch.setattr(sys, "argv", ["run", "--portal", "portal_tcerj", "--dir", str(run_dir)])
    monkeypatch.setattr(load_run.PortalConfig, "load", lambda slug: SimpleNamespace(slug="portal_tcerj", provider=""))
    monkeypatch.setattr(load_run, "get_engine", lambda: engine)
    load_run.main()


def _write_files(run_dir, files):
    import json

    for relative, rows in files.items():
        target = run_dir / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(json.dumps(rows))


def _collections(engine):
    with engine.connect() as conn:
        return conn.execute(
            text(
                "SELECT fonte, total_linhas, resultado FROM raw_coletas.registro_coletas "
                "WHERE portal_slug = 'portal_tcerj' ORDER BY fonte"
            )
        ).fetchall()


@pytest.fixture
def clean_collections(engine, clean):
    from elt.load.coletas import ensure_collection_log_table

    ensure_collection_log_table(engine)

    def wipe():
        with engine.begin() as conn:
            conn.execute(text("DELETE FROM raw_coletas.registro_coletas WHERE portal_slug = 'portal_tcerj'"))

    wipe()
    yield
    wipe()


@pytest.mark.usefixtures("clean_collections")
def test_main_loads_each_year_file_and_records_one_tce_estadual_collection(monkeypatch, engine, tmp_path):
    run_dir = tmp_path / "20261119_090000"
    _write_files(
        run_dir,
        {
            "tcerj_contratos/2025.json": [CONTRACT, CONTRACT],
            "tcerj_contratos/2024.json": [],
            "tcerj_licitacoes/2025.json": [{"Ente": "ITAPERUNA", "Unidade": "FUNDO A", "ValorEstimado": 10.5}],
        },
    )

    _run_main(monkeypatch, engine, run_dir)

    with engine.connect() as conn:
        contracts = conn.execute(
            text(f'SELECT ano, count(*) FROM "{SCHEMA}"."contratos" WHERE portal_slug = \'portal_tcerj\' GROUP BY ano')
        ).fetchall()
        bids = conn.execute(
            text(f'SELECT count(*) FROM "{SCHEMA}"."licitacoes" WHERE portal_slug = \'portal_tcerj\'')
        ).scalar_one()
    assert contracts == [("2025", 2)]
    assert bids == 1
    assert _collections(engine) == [("tce_estadual", "3", "sucesso")]


@pytest.mark.usefixtures("clean_collections")
def test_main_records_an_empty_tce_estadual_collection_without_failing(monkeypatch, engine, tmp_path):
    run_dir = tmp_path / "20261119_090000"
    _write_files(run_dir, {"tcerj_contratos/2025.json": [], "tcerj_licitacoes/2025.json": []})

    _run_main(monkeypatch, engine, run_dir)

    assert _collections(engine) == [("tce_estadual", "0", "sucesso")]


@pytest.mark.usefixtures("clean_collections")
def test_main_skips_tcerj_files_when_the_extractor_failed_and_records_the_failure(monkeypatch, engine, tmp_path):
    run_dir = tmp_path / "20261119_090000"
    _write_files(run_dir, {"tcerj_contratos/2025.json": [CONTRACT]})
    (run_dir / "failed_requests.csv").write_text(
        "timestamp,listagem,empresa,year,error,fonte,erro_codigo\n"
        "2026-11-19T09:00:00,tcerj,portal_tcerj,2025,x,tce_estadual,ente_ambiguo\n"
    )

    with pytest.raises(SystemExit):
        _run_main(monkeypatch, engine, run_dir)

    with engine.connect() as conn:
        loaded = conn.execute(
            text(f'SELECT count(*) FROM "{SCHEMA}"."contratos" WHERE portal_slug = \'portal_tcerj\'')
        ).scalar_one()
    assert loaded == 0
    assert _collections(engine) == [("tce_estadual", None, "falha")]


@pytest.mark.usefixtures("clean")
def test_reload_with_the_full_year_replaces_a_stale_paginated_set_entirely(engine):
    """O raw antigo (paginação instável: linha perdida, linha repetida) some por inteiro na recarga do ano."""
    antigo = [
        {**CONTRACT, "NumeroContrato": "A"},
        {**CONTRACT, "NumeroContrato": "A"},
        {**CONTRACT, "NumeroContrato": "B"},
    ]
    load_tcerj_year(engine, "contratos", "cidade-a", 2025, antigo, LOADED_AT)
    load_tcerj_year(engine, "contratos", "cidade-a", 2024, [CONTRACT], LOADED_AT)
    novo = [
        {**CONTRACT, "NumeroContrato": "A"},
        {**CONTRACT, "NumeroContrato": "B"},
        {**CONTRACT, "NumeroContrato": "C"},
    ]

    count = load_tcerj_year(engine, "contratos", "cidade-a", 2025, novo, LOADED_AT)

    with engine.connect() as conn:
        numeros = (
            conn.execute(
                text(
                    f'SELECT numero_contrato FROM "{SCHEMA}"."contratos" '
                    "WHERE portal_slug = 'cidade-a' AND ano = '2025' ORDER BY ordem_linha::integer"
                )
            )
            .scalars()
            .all()
        )
        outro_ano = conn.execute(
            text(f"SELECT count(*) FROM \"{SCHEMA}\".\"contratos\" WHERE portal_slug = 'cidade-a' AND ano = '2024'")
        ).scalar_one()
    assert count == 3
    assert numeros == ["A", "B", "C"]
    assert outro_ano == 1
