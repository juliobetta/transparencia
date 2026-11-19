"""Carga da coleta estadual por sistema de origem e alarme de queda do Hórus."""

import logging

import pytest
from elt.load.farmacia_sus import (
    ensure_municipios_por_sistema_table,
    horus_dropped_without_bnafar_rise,
    load_municipios_por_sistema,
)
from sqlalchemy import text

_SCHEMA = "raw_farmacia_sus"


@pytest.mark.parametrize(
    "previous,current,expected",
    [
        ({"HORUS": 10, "SI_BNAFAR": 2}, {"HORUS": 6, "SI_BNAFAR": 6}, False),
        ({"HORUS": 10, "SI_BNAFAR": 2}, {"HORUS": 6, "SI_BNAFAR": 3}, True),
        ({"HORUS": 10, "SI_BNAFAR": 2}, {"HORUS": 6, "SI_BNAFAR": 1}, True),
        ({"HORUS": 10, "SI_BNAFAR": 2}, {"HORUS": 12, "SI_BNAFAR": 2}, False),
        ({"HORUS": 10}, {"HORUS": 10}, False),
    ],
)
def test_horus_drop_without_matching_bnafar_rise(previous, current, expected):
    assert horus_dropped_without_bnafar_rise(previous, current) is expected


@pytest.fixture(autouse=True)
def clean(engine):
    ensure_municipios_por_sistema_table(engine)
    with engine.begin() as conn:
        conn.execute(text(f'DELETE FROM "{_SCHEMA}"."municipios_por_sistema"'))
    yield
    with engine.begin() as conn:
        conn.execute(text(f'DELETE FROM "{_SCHEMA}"."municipios_por_sistema"'))


def _rows(data_coleta, horus, bnafar):
    return [
        *[
            {
                "codigo_uf": "11",
                "codigo_ibge6": f"11{i:04d}",
                "sigla_sistema_origem": "HORUS",
                "data_coleta": data_coleta,
            }
            for i in range(horus)
        ],
        *[
            {
                "codigo_uf": "11",
                "codigo_ibge6": f"12{i:04d}",
                "sigla_sistema_origem": "SI_BNAFAR",
                "data_coleta": data_coleta,
            }
            for i in range(bnafar)
        ],
    ]


def test_warns_when_horus_falls_and_bnafar_does_not_compensate(engine, caplog):
    load_municipios_por_sistema(engine, _rows("2026-10-01T10:00:00+00:00", 5, 1))
    with caplog.at_level(logging.WARNING):
        load_municipios_por_sistema(engine, _rows("2026-11-01T10:00:00+00:00", 3, 1))

    assert any("HORUS" in r.message and r.levelno == logging.WARNING for r in caplog.records)


def test_no_warning_when_bnafar_absorbs_the_drop_or_first_load(engine, caplog):
    with caplog.at_level(logging.WARNING):
        load_municipios_por_sistema(engine, _rows("2026-10-01T10:00:00+00:00", 5, 1))
        load_municipios_por_sistema(engine, _rows("2026-11-01T10:00:00+00:00", 3, 3))

    assert not caplog.records
