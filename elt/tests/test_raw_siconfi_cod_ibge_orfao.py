"""O teste dbt acusa carga do raw do Siconfi com `cod_ibge` fora do cadastro do tenant, sem apagar nada."""

import subprocess

import pytest
from sqlalchemy import text

from elt.conftest import _run_dbt

_TEST_NAME = "assert_raw_siconfi_cod_ibge_no_cadastro_do_slug"
_ORPHAN_COD_IBGE = "9999999"


@pytest.fixture
def cadastro(engine):
    with engine.connect() as conn:
        row = conn.execute(text("SELECT portal_slug, cod_ibge::text FROM analytics.dim_portais LIMIT 1")).one()
    return {"portal_slug": row[0], "cod_ibge": row[1]}


@pytest.fixture
def rodar_teste_dbt(pg):
    def _run() -> str:
        try:
            return _run_dbt(pg.url(), "test", "--select", _TEST_NAME, "--vars", '{"test_mode": true}').stdout
        except subprocess.CalledProcessError as err:
            pytest.fail(f"dbt test falhou:\n{err.stdout}")

    return _run


@pytest.fixture
def raw_siconfi(engine):
    def _insert(table: str, portal_slug: str, cod_ibge: str) -> None:
        with engine.begin() as conn:
            # As tabelas do teste vêm do `_sources.yml`: preenche as demais colunas obrigatórias com valor neutro.
            required = conn.execute(
                text(
                    "SELECT column_name, data_type FROM information_schema.columns "
                    "WHERE table_schema = 'raw_siconfi' AND table_name = :table AND is_nullable = 'NO' "
                    "AND column_name NOT IN ('portal_slug', 'cod_ibge')"
                ),
                {"table": table},
            ).all()
            values = {
                "portal_slug": portal_slug,
                "cod_ibge": cod_ibge,
                **{name: 0 if data_type == "integer" else "0" for name, data_type in required},
            }
            columns = ", ".join(f'"{name}"' for name in values)
            placeholders = ", ".join(f":{name}" for name in values)
            conn.execute(text(f"INSERT INTO raw_siconfi.{table} ({columns}) VALUES ({placeholders})"), values)

    yield _insert
    with engine.begin() as conn:
        for table in ("siconfi_msc_patrimonial", "siconfi_rgf"):
            conn.execute(text(f"DELETE FROM raw_siconfi.{table}"))


def test_carga_no_codigo_do_cadastro_passa(cadastro, raw_siconfi, rodar_teste_dbt):
    raw_siconfi("siconfi_rgf", cadastro["portal_slug"], cadastro["cod_ibge"])
    raw_siconfi("siconfi_msc_patrimonial", cadastro["portal_slug"], cadastro["cod_ibge"])

    assert "WARN=0" in rodar_teste_dbt()


@pytest.mark.parametrize("table", ["siconfi_rgf", "siconfi_msc_patrimonial"])
def test_carga_com_codigo_de_outro_municipio_acusa_e_nao_apaga(engine, cadastro, raw_siconfi, rodar_teste_dbt, table):
    raw_siconfi(table, cadastro["portal_slug"], cadastro["cod_ibge"])
    raw_siconfi(table, cadastro["portal_slug"], _ORPHAN_COD_IBGE)

    assert "WARN=1" in rodar_teste_dbt()
    with engine.connect() as conn:
        assert conn.execute(text(f"SELECT count(*) FROM raw_siconfi.{table}")).scalar_one() == 2
