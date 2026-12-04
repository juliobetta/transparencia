"""Testes de integração do mart fct_farmacia_municipios_por_sistema (coleta estadual por sistema de origem)."""

import pytest
from sqlalchemy import text

_TABELA = "raw_farmacia_sus.municipios_por_sistema"


@pytest.fixture
def raw(conn):
    conn.execute(text(f"DELETE FROM {_TABELA}"))
    conn.commit()

    def inserir(codigo_uf, codigo_ibge6, sigla, data_coleta):
        conn.execute(
            text(f"INSERT INTO {_TABELA} VALUES (:uf, :ibge, :sigla, :data)"),
            {"uf": codigo_uf, "ibge": codigo_ibge6, "sigla": sigla, "data": data_coleta},
        )
        conn.commit()

    yield inserir
    conn.execute(text(f"DELETE FROM {_TABELA}"))
    conn.commit()


def _por_sistema(conn, codigo_uf):
    linhas = conn.execute(
        text(
            "SELECT sigla_sistema_origem, total_municipios_no_sistema, total_municipios_uf "
            "FROM analytics.fct_farmacia_municipios_por_sistema WHERE codigo_uf = :uf ORDER BY 1"
        ),
        {"uf": codigo_uf},
    )
    return {sigla: (com_estoque, total) for sigla, com_estoque, total in linhas}


def test_conta_municipios_por_sistema_na_coleta_mais_recente_da_uf(conn, raw):
    raw("11", "110001", "HORUS", "2026-10-01T10:00:00+00:00")
    raw("11", "110002", "HORUS", "2026-10-01T10:00:00+00:00")
    raw("11", "110001", "HORUS", "2026-11-01T10:00:00+00:00")
    raw("11", "110002", "SI_BNAFAR", "2026-11-01T10:00:00+00:00")
    raw("11", "110003", "sem_estoque", "2026-11-01T10:00:00+00:00")

    assert _por_sistema(conn, "11") == {"horus": (1, 3), "si_bnafar": (1, 3), "sem_estoque": (1, 3)}


def test_municipio_com_dois_sistemas_conta_em_cada_um_e_uma_vez_no_total(conn, raw):
    raw("11", "110001", "HORUS", "2026-11-01T10:00:00+00:00")
    raw("11", "110001", "SI_BNAFAR", "2026-11-01T10:00:00+00:00")

    assert _por_sistema(conn, "11") == {"horus": (1, 1), "si_bnafar": (1, 1)}


def test_ufs_diferentes_nao_se_misturam(conn, raw):
    raw("11", "110001", "HORUS", "2026-11-01T10:00:00+00:00")
    raw("12", "120001", "SI_BNAFAR", "2026-10-01T10:00:00+00:00")

    assert _por_sistema(conn, "11") == {"horus": (1, 1)}
    assert _por_sistema(conn, "12") == {"si_bnafar": (1, 1)}


def test_estoque_sem_sigla_conta_como_sistema_nao_informado_e_sem_estoque_nao_se_confunde_com_ele(conn, raw):
    raw("11", "110001", "sistema_nao_informado", "2026-11-01T10:00:00+00:00")
    raw("11", "110002", "sem_estoque", "2026-11-01T10:00:00+00:00")

    assert _por_sistema(conn, "11") == {"sistema_nao_informado": (1, 2), "sem_estoque": (1, 2)}


def test_linha_sem_data_de_coleta_e_ignorada_em_vez_de_derrubar_a_uf(conn, raw):
    raw("11", "110001", "HORUS", "2026-11-01T10:00:00+00:00")
    raw("11", "110002", "HORUS", " ")

    assert _por_sistema(conn, "11") == {"horus": (1, 1)}
