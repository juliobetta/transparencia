"""Integration tests for the TCE-RJ staging and marts (contracts, bids, completeness)."""

import pytest
from sqlalchemy import text

PORTAL_A = "cidade-a"
PORTAL_B = "cidade-b"


def _contract(
    unit="24",
    number="1",
    value="100",
    paid="50",
    modality=None,
    hash_="h1",
    year="2025",
    contractor=None,
    union_funds=None,
    committed=None,
    settled=None,
):
    return {
        "contratado": contractor,
        "possui_recurso_da_uniao": union_funds,
        "ano": year,
        "unidade_gestora": unit,
        "numero_contrato": number,
        "modalidade": modality,
        "valor_contrato": value,
        "valor_pago": paid,
        "valor_empenhado": committed,
        "valor_liquidado": settled,
        "hash_conteudo": hash_,
    }


def _bid(unit, hash_, modality="PREGÃO ELETRÔNICO", year="2025"):
    return {"ano": year, "unidade": unit, "modalidade": modality, "hash_conteudo": hash_}


@pytest.fixture
def raw(conn):
    def wipe():
        conn.execute(text("TRUNCATE raw_tcerj.contratos, raw_tcerj.licitacoes"))
        conn.commit()

    wipe()

    def insert(table, portal, rows):
        for position, row in enumerate(rows, start=1):
            columns = {
                "portal_slug": portal,
                "ordem_linha": str(position),
                "carregado_em": "2026-11-19T09:00:00+00:00",
                **row,
            }
            conn.execute(
                text(
                    f"INSERT INTO raw_tcerj.{table} ({', '.join(columns)}) VALUES ({', '.join(':' + c for c in columns)})"
                ),
                columns,
            )
        conn.commit()

    yield insert
    wipe()


def _contracts(conn, portal):
    return conn.execute(
        text(
            "SELECT numero_contrato, modalidade, valor_a_conferir, motivo_valor_a_conferir, quantidade_linhas_repetidas "
            "FROM analytics.fct_tcerj_contratos WHERE portal_slug = :p ORDER BY numero_contrato"
        ),
        {"p": portal},
    ).fetchall()


def test_identical_repeated_rows_are_deduplicated_and_counted(conn, raw):
    raw("contratos", PORTAL_A, [_contract(), _contract(), _contract(number="2", hash_="h2")])

    assert _contracts(conn, PORTAL_A) == [
        ("1", "nao_informada", False, None, 2),
        ("2", "nao_informada", False, None, 1),
    ]


def test_same_content_in_two_portals_is_not_merged(conn, raw):
    raw("contratos", PORTAL_A, [_contract()])
    raw("contratos", PORTAL_B, [_contract()])

    assert len(_contracts(conn, PORTAL_A)) == 1
    assert len(_contracts(conn, PORTAL_B)) == 1


def test_modality_codes_are_lowercase_snake_case_without_accents(conn, raw):
    raw(
        "contratos",
        PORTAL_A,
        [
            _contract(number="1", modality="PREGÃO ELETRÔNICO", hash_="h1"),
            _contract(number="2", modality="CONCORRÊNCIA ELETRÔNICA (LEI 14.133/2021)", hash_="h2"),
        ],
    )

    assert [row[1] for row in _contracts(conn, PORTAL_A)] == ["pregao_eletronico", "concorrencia_eletronica_lei_14133"]


def test_paid_far_above_contract_value_is_marked_without_changing_the_data(conn, raw):
    raw(
        "contratos",
        PORTAL_A,
        [
            _contract(number="1", value="100", paid="150", hash_="h1"),
            _contract(number="2", value="100", paid="5000", hash_="h2"),
            _contract(number="3", value="0", paid="10", hash_="h3"),
        ],
    )

    assert [(row[0], row[2], row[3]) for row in _contracts(conn, PORTAL_A)] == [
        ("1", False, None),
        ("2", True, "pago_acima_da_escala"),
        ("3", True, "valor_contrato_zerado"),
    ]
    paid = conn.execute(
        text(
            "SELECT pago_contrato FROM analytics.fct_tcerj_contratos WHERE portal_slug = :p AND numero_contrato = '2'"
        ),
        {"p": PORTAL_A},
    ).scalar_one()
    assert paid == 5000


def test_completeness_is_partial_when_contracts_have_fewer_units_than_bids(conn, raw):
    raw("contratos", PORTAL_A, [_contract(unit="24")])
    raw("licitacoes", PORTAL_A, [_bid("FUNDO A", "b1"), _bid("FUNDO B", "b2"), _bid("FUNDO B", "b3")])
    raw("contratos", PORTAL_B, [_contract(unit="1", hash_="x1"), _contract(unit="2", hash_="x2")])
    raw("licitacoes", PORTAL_B, [_bid("PREFEITURA", "y1")])

    rows = dict(
        conn.execute(
            text(
                "SELECT portal_slug, (unidades_contratos, unidades_licitacoes, completude_parcial)::text "
                "FROM analytics.fct_tcerj_completude"
            )
        ).fetchall()
    )

    assert rows[PORTAL_A] == "(1,2,t)"
    assert rows[PORTAL_B] == "(2,1,f)"


def test_bids_keep_modality_code_and_flags(conn, raw):
    raw("licitacoes", PORTAL_A, [{**_bid("FUNDO A", "b1"), "orcamento_sigiloso": "SIM", "adiado_sine_die": "NÃO"}])

    row = conn.execute(
        text(
            "SELECT modalidade, orcamento_sigiloso, adiada_sem_data FROM analytics.fct_tcerj_licitacoes "
            "WHERE portal_slug = :p"
        ),
        {"p": PORTAL_A},
    ).one()

    assert row == ("pregao_eletronico", True, False)


def _totals(conn, portal):
    return conn.execute(
        text(
            "SELECT count(*), sum(valor_contrato), max(quantidade_linhas_repetidas) "
            "FROM analytics.fct_tcerj_contratos WHERE portal_slug = :p"
        ),
        {"p": portal},
    ).one()


def test_near_identical_variants_collapse_into_one_contract_and_count_once(conn, raw):
    raw(
        "contratos",
        PORTAL_A,
        [
            _contract(number="0032/2021", contractor="ACF", union_funds="S", hash_="v1"),
            _contract(number="0032/2021", contractor="ACF", union_funds="N", modality="PREGÃO", hash_="v2"),
            _contract(number="0033/2021", contractor="ACF", hash_="v3"),
        ],
    )

    assert _totals(conn, PORTAL_A) == (2, 200, 2)


def test_contracts_with_different_contractor_value_or_paid_are_not_collapsed(conn, raw):
    raw(
        "contratos",
        PORTAL_A,
        [
            _contract(contractor="ACF", hash_="d1"),
            _contract(contractor="OUTRA", hash_="d2"),
            _contract(contractor="ACF", value="101", hash_="d3"),
            _contract(contractor="ACF", paid="51", hash_="d4"),
            _contract(unit="25", contractor="ACF", hash_="d5"),
        ],
    )

    assert _totals(conn, PORTAL_A)[0] == 5


def test_value_to_check_flag_follows_the_collapsed_contract(conn, raw):
    raw(
        "contratos",
        PORTAL_A,
        [
            _contract(contractor="ACF", value="100", paid="5000", union_funds="S", hash_="f1"),
            _contract(contractor="ACF", value="100", paid="5000", union_funds="N", hash_="f2"),
        ],
    )

    rows = conn.execute(
        text(
            "SELECT valor_a_conferir, motivo_valor_a_conferir FROM analytics.fct_tcerj_contratos WHERE portal_slug = :p"
        ),
        {"p": PORTAL_A},
    ).fetchall()
    assert rows == [(True, "pago_acima_da_escala")]


def test_committed_and_settled_stay_out_of_the_contract_grain_and_the_lowest_row_wins(conn, raw):
    raw(
        "contratos",
        PORTAL_A,
        [
            _contract(contractor="ACF", committed="80", settled="60", hash_="g1"),
            _contract(contractor="ACF", committed="90", settled="70", hash_="g2"),
        ],
    )

    rows = conn.execute(
        text(
            "SELECT empenhado_contrato, liquidado_contrato, quantidade_linhas_repetidas "
            "FROM analytics.fct_tcerj_contratos WHERE portal_slug = :p"
        ),
        {"p": PORTAL_A},
    ).fetchall()
    assert rows == [(80, 60, 2)]


def test_bid_area_comes_from_the_unit_name_pattern_without_the_city(conn, raw):
    raw(
        "licitacoes",
        PORTAL_A,
        [
            _bid("FUNDO MUN SAUDE CIDADE A", "b1"),
            _bid("FUNDO MUN EDUCACAO CIDADE A", "b2"),
            _bid("PREFEITURA CIDADE A", "b3"),
        ],
    )

    areas = dict(
        conn.execute(
            text(
                "SELECT unidade_gestora, area_unidade_gestora FROM analytics.fct_tcerj_licitacoes WHERE portal_slug = :p"
            ),
            {"p": PORTAL_A},
        ).all()
    )

    assert areas == {
        "FUNDO MUN SAUDE CIDADE A": "saude",
        "FUNDO MUN EDUCACAO CIDADE A": "educacao",
        "PREFEITURA CIDADE A": "outras",
    }
