"""Integration tests for the federal amendments per beneficiary mart."""

import subprocess

import pytest
from sqlalchemy import text

from elt.conftest import _run_dbt

PORTAL_A = "cidade-a"
PORTAL_B = "cidade-b"
MUNICIPAL_ENTITY = "Fundo Público da Administração Direta Municipal"
PRIVATE_ENTITY = "Sociedade Empresária Limitada"


def _payment(code, document, name, nature=PRIVATE_ENTITY, value="10,00", month="202503"):
    return {
        "codigo_emenda": code,
        "tipo_emenda": "Emenda Individual - Transferências Especiais",
        "ano_mes": month,
        "codigo_favorecido": document,
        "favorecido": name,
        "natureza_juridica": nature,
        "tipo_favorecido": "Pessoa Jurídica",
        "valor_recebido": value,
        "data_arquivo": "2026-11-19",
    }


@pytest.fixture
def raw(conn):
    tables = ("principal", "por_favorecido", "plano_transferencia_especial")

    def wipe():
        conn.execute(text("TRUNCATE " + ", ".join(f"raw_emendas_federais.{t}" for t in tables)))
        conn.commit()

    wipe()

    def insert(table, portal, rows):
        for position, row in enumerate(rows, start=1):
            columns = {
                "portal_slug": portal,
                "ordem_linha": str(position),
                "hash_conteudo": f"{table}-{position}",
                "carregado_em": "2026-11-20T09:00:00+00:00",
                **row,
            }
            conn.execute(
                text(
                    f"INSERT INTO raw_emendas_federais.{table} ({', '.join(columns)}) "
                    f"VALUES ({', '.join(':' + c for c in columns)})"
                ),
                columns,
            )
        conn.commit()

    yield insert
    wipe()


def _mart(conn, portal):
    return [
        row
        for row in conn.execute(
            text(
                "SELECT codigo_emenda, documento_favorecido, mes_pagamento, nome_favorecido, categoria_favorecido, "
                "recebido_favorecido FROM analytics.fct_emendas_federais_favorecido WHERE portal_slug = :p "
                "ORDER BY codigo_emenda, documento_favorecido, mes_pagamento"
            ),
            {"p": portal},
        )
    ]


def test_municipal_entity_and_supplier_are_classified_and_monthly_values_are_kept_apart(conn, raw):
    raw(
        "por_favorecido",
        PORTAL_A,
        [
            _payment("202511110001", "11.111.111/0001-11", "FUNDO MUNICIPAL", MUNICIPAL_ENTITY, "30,00"),
            _payment("202511110001", "22.222.222/0001-22", "EMPRESA X LTDA", value="5,00", month="202503"),
            _payment("202511110001", "22.222.222/0001-22", "EMPRESA X LTDA", value="6,00", month="202504"),
        ],
    )

    rows = _mart(conn, PORTAL_A)

    assert [(r.categoria_favorecido, r.nome_favorecido, r.recebido_favorecido) for r in rows] == [
        ("ente_municipal", "FUNDO MUNICIPAL", 30),
        ("fornecedor", "EMPRESA X LTDA", 5),
        ("fornecedor", "EMPRESA X LTDA", 6),
    ]


def test_natural_person_with_masked_cpf_stays_out(conn, raw):
    raw("por_favorecido", PORTAL_A, [_payment("202511110001", "***.123.456-**", "MARIA DA SILVA", value="99,00")])

    assert _mart(conn, PORTAL_A) == []


def test_individual_entrepreneur_name_is_never_shown(conn, raw):
    nature = "Empresário (Individual)"
    raw(
        "por_favorecido",
        PORTAL_A,
        [
            _payment("202511110001", "33.333.333/0001-33", "JR INOX LTDA", nature),
            _payment("202511110002", "44.444.444/0001-44", "JOAO DA SILVA", nature),
        ],
    )

    rows = _mart(conn, PORTAL_A)

    assert [r.nome_favorecido for r in rows] == [None, None]
    assert {r.categoria_favorecido for r in rows} == {"empresario_individual"}


def test_unknown_legal_nature_keeps_the_name_hidden(conn, raw):
    raw("por_favorecido", PORTAL_A, [_payment("202511110001", "77.777.777/0001-77", "FULANO DE TAL", "Natureza Nova")])

    assert _mart(conn, PORTAL_A)[0].nome_favorecido is None


def test_cooperative_is_a_known_legal_nature_and_shows_the_name(conn, raw, pg):
    raw(
        "por_favorecido",
        PORTAL_A,
        [_payment("202511110001", "12.345.678/0001-90", "COOPERATIVA EXEMPLO", "Cooperativa")],
    )

    row = conn.execute(
        text(
            "SELECT natureza_juridica_codigo, nome_favorecido FROM analytics.fct_emendas_federais_favorecido "
            "WHERE portal_slug = :p"
        ),
        {"p": PORTAL_A},
    ).one()
    assert (row.natureza_juridica_codigo, row.nome_favorecido) == ("cooperativa", "COOPERATIVA EXEMPLO")
    try:
        result = _run_dbt(
            pg.url(),
            "test",
            "--select",
            "fct_emendas_federais_favorecido,test_name:accepted_values",
            "--vars",
            '{"test_mode": true}',
        )
    except subprocess.CalledProcessError as err:
        pytest.fail(f"accepted_values rejeitou a natureza cooperativa:\n{err.stdout}")
    assert "ERROR=0" in result.stdout


def test_cooperative_name_with_a_cpf_stays_hidden(conn, raw):
    raw(
        "por_favorecido",
        PORTAL_A,
        [_payment("202511110001", "12.345.678/0001-90", "COOPERATIVA DE 123.456.789-09", "Cooperativa")],
    )

    assert _mart(conn, PORTAL_A)[0].nome_favorecido is None


def test_private_entity_name_with_a_cpf_is_hidden(conn, raw):
    raw("por_favorecido", PORTAL_A, [_payment("202511110001", "66.666.666/0001-66", "ASSOCIACAO DE 123.456.789-09")])

    assert _mart(conn, PORTAL_A)[0].nome_favorecido is None


def test_same_document_in_two_portals_is_not_mixed(conn, raw):
    raw("por_favorecido", PORTAL_A, [_payment("202511110001", "22.222.222/0001-22", "EMPRESA X LTDA", value="5,00")])
    raw("por_favorecido", PORTAL_B, [_payment("202511110001", "22.222.222/0001-22", "EMPRESA X LTDA", value="900,00")])

    assert [r.recebido_favorecido for r in _mart(conn, PORTAL_A)] == [5]
    assert [r.recebido_favorecido for r in _mart(conn, PORTAL_B)] == [900]
