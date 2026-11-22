"""Integration tests for the federal amendments staging and mart."""

import pytest
from sqlalchemy import text

PORTAL_A = "cidade-a"
PORTAL_B = "cidade-b"
MUNICIPAL_ENTITY = "Fundo Público da Administração Direta Municipal"
PRIVATE_ENTITY = "Sociedade Empresária Limitada"


def _principal(
    code, committed="100,00", settled="80,00", paid="50,00", kind="Emenda Individual - Transferências Especiais"
):
    return {
        "codigo_emenda": code,
        "ano_emenda": code[:4],
        "tipo_emenda": kind,
        "valor_empenhado": committed,
        "valor_liquidado": settled,
        "valor_pago": paid,
        "data_arquivo": "2026-11-19",
    }


def _payment(
    code, value="10,00", nature=MUNICIPAL_ENTITY, month="202503", kind="Emenda Individual - Transferências Especiais"
):
    return {
        "codigo_emenda": code,
        "tipo_emenda": kind,
        "ano_mes": month,
        "natureza_juridica": nature,
        "tipo_favorecido": "Pessoa Jurídica",
        "valor_recebido": value,
        "data_arquivo": "2026-11-19",
    }


def _plan(code, status, objective, plan="p1"):
    return {
        "codigo_emenda": code,
        "situacao_plano_acao": status,
        "plano_acao": plan,
        "detalhamento_objeto": objective,
        "valor_plano": "10,00",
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
    return {
        row.codigo_emenda: row
        for row in conn.execute(
            text(
                "SELECT codigo_emenda, origem, tipo_emenda, ano_emenda, valor_informado_por_municipio, empenhado_emenda, "
                "liquidado_emenda, pago_emenda, recebido_favorecido, recebido_outros_favorecidos, quantidade_planos, "
                "objeto_plano FROM analytics.fct_emendas_federais WHERE portal_slug = :p"
            ),
            {"p": portal},
        )
    }


def test_own_locality_emenda_carries_the_three_stages_from_the_main_file(conn, raw):
    raw("principal", PORTAL_A, [_principal("202511110001")])

    row = _mart(conn, PORTAL_A)["202511110001"]

    assert (row.origem, row.tipo_emenda, row.ano_emenda) == ("federal", "transferencia_especial", 2025)
    assert (row.empenhado_emenda, row.liquidado_emenda, row.pago_emenda) == (100, 80, 50)
    assert row.valor_informado_por_municipio is True


def test_multiple_municipality_emenda_has_null_stages_and_receives_only_the_beneficiary_part(conn, raw):
    raw("por_favorecido", PORTAL_A, [_payment("202511110002", "396000,00"), _payment("202511110002", "4,00")])

    row = _mart(conn, PORTAL_A)["202511110002"]

    assert (row.empenhado_emenda, row.liquidado_emenda, row.pago_emenda) == (None, None, None)
    assert row.valor_informado_por_municipio is False
    assert row.recebido_favorecido == 396004


def test_same_emenda_in_both_parts_is_one_row_and_nothing_is_added_twice(conn, raw):
    raw("principal", PORTAL_A, [_principal("202511110001")])
    raw("por_favorecido", PORTAL_A, [_payment("202511110001", "30,00")])

    rows = _mart(conn, PORTAL_A)

    assert list(rows) == ["202511110001"]
    assert (rows["202511110001"].pago_emenda, rows["202511110001"].recebido_favorecido) == (50, 30)


def test_municipal_entities_and_other_beneficiaries_are_kept_apart(conn, raw):
    raw(
        "por_favorecido",
        PORTAL_A,
        [_payment("202511110001", "30,00"), _payment("202511110001", "7,00", PRIVATE_ENTITY)],
    )

    row = _mart(conn, PORTAL_A)["202511110001"]

    assert (row.recebido_favorecido, row.recebido_outros_favorecidos) == (30, 7)


def test_blank_values_stay_null_and_are_not_read_as_zero(conn, raw):
    raw("principal", PORTAL_A, [_principal("202511110001", committed="", settled="", paid="")])

    row = _mart(conn, PORTAL_A)["202511110001"]

    assert (row.empenhado_emenda, row.liquidado_emenda, row.pago_emenda) == (None, None, None)


def test_impeded_plan_is_not_counted_as_money_and_its_objective_is_not_used(conn, raw):
    raw(
        "plano_transferencia_especial",
        PORTAL_A,
        [
            _plan("202511110001", "impedido", "OBJETO IMPEDIDO", "p1"),
            _plan("202511110001", "ciente", "OBJETO VALIDO", "p2"),
        ],
    )
    raw("por_favorecido", PORTAL_A, [_payment("202511110001", "396000,00")])

    row = _mart(conn, PORTAL_A)["202511110001"]

    assert row.recebido_favorecido == 396000
    assert (row.quantidade_planos, row.objeto_plano) == (1, "OBJETO VALIDO")


def test_federal_emenda_type_codes_are_snake_case(conn, raw):
    kinds = {
        "202511110001": "Emenda Individual - Transferências com Finalidade Definida",
        "202511110002": "Emenda de Comissão",
        "202511110003": "Emenda de Relator",
        "202511110004": "Emenda de Bancada",
    }
    raw("principal", PORTAL_A, [_principal(code, kind=kind) for code, kind in kinds.items()])

    rows = _mart(conn, PORTAL_A)

    assert [rows[code].tipo_emenda for code in kinds] == [
        "individual_finalidade_definida",
        "comissao",
        "relator",
        "bancada",
    ]


def test_same_code_in_two_portals_is_not_mixed(conn, raw):
    raw("principal", PORTAL_A, [_principal("202511110001", paid="50,00")])
    raw("principal", PORTAL_B, [_principal("202511110001", paid="900,00")])
    raw("por_favorecido", PORTAL_B, [_payment("202511110001", "5,00")])

    assert _mart(conn, PORTAL_A)["202511110001"].recebido_favorecido is None
    assert _mart(conn, PORTAL_B)["202511110001"].pago_emenda == 900


def test_rows_without_an_amendment_code_stay_out_and_never_enter_another_sum(conn, raw):
    raw("principal", PORTAL_A, [_principal("202511110001"), _principal("Sem informação")])
    raw("por_favorecido", PORTAL_A, [_payment("202511110001", "30,00"), _payment("Sem informação", "999,00")])
    raw("plano_transferencia_especial", PORTAL_A, [_plan("Sem informação", "ciente", "OBJETO SEM CODIGO")])

    rows = _mart(conn, PORTAL_A)

    assert list(rows) == ["202511110001"]
    assert rows["202511110001"].recebido_favorecido == 30
    assert rows["202511110001"].quantidade_planos is None


def test_free_text_year_in_the_main_file_does_not_break_the_model(conn, raw):
    raw("principal", PORTAL_A, [{**_principal("202511110001"), "ano_emenda": "S/I"}])

    assert _mart(conn, PORTAL_A)["202511110001"].ano_emenda == 2025


def test_old_emenda_enters_only_when_it_was_paid_in_the_period(conn, raw):
    raw("principal", PORTAL_A, [_principal("201711110001"), _principal("201811110002")])
    raw("por_favorecido", PORTAL_A, [_payment("201711110001", "30,00")])

    rows = _mart(conn, PORTAL_A)

    assert list(rows) == ["201711110001"]
    assert (rows["201711110001"].ano_emenda, rows["201711110001"].valor_informado_por_municipio) == (2017, True)


def _function(conn, portal, code):
    return conn.execute(
        text(
            "SELECT codigo_funcao, nome_funcao FROM analytics.fct_emendas_federais WHERE portal_slug = :p AND codigo_emenda = :c"
        ),
        {"p": portal, "c": code},
    ).one()


def test_emenda_carries_the_function_from_the_main_file(conn, raw):
    raw("principal", PORTAL_A, [{**_principal("202511110001"), "codigo_funcao": "10", "nome_funcao": "Saúde"}])

    assert tuple(_function(conn, PORTAL_A, "202511110001")) == ("10", "Saúde")


def test_emenda_with_two_functions_or_only_beneficiary_rows_has_no_function(conn, raw):
    raw(
        "principal",
        PORTAL_A,
        [
            {**_principal("202511110001"), "codigo_funcao": "10", "nome_funcao": "Saúde"},
            {**_principal("202511110001"), "codigo_funcao": "12", "nome_funcao": "Educação"},
        ],
    )
    raw("por_favorecido", PORTAL_A, [_payment("202511110002")])

    assert tuple(_function(conn, PORTAL_A, "202511110001")) == (None, None)
    assert tuple(_function(conn, PORTAL_A, "202511110002")) == (None, None)


def _author(conn, portal, code):
    return conn.execute(
        text(
            "SELECT nome_autor_emenda FROM analytics.fct_emendas_federais WHERE portal_slug = :p AND codigo_emenda = :c"
        ),
        {"p": portal, "c": code},
    ).scalar_one()


def test_emenda_carries_the_author_name_from_the_main_file_only(conn, raw):
    raw("principal", PORTAL_A, [{**_principal("202511110001"), "nome_autor": "MARCOS SOARES"}])
    raw("por_favorecido", PORTAL_A, [_payment("202511110002", "30,00")])

    assert _author(conn, PORTAL_A, "202511110001") == "MARCOS SOARES"
    # A beneficiary-only amendment has no main-file row, so no author: it is never taken from the beneficiary.
    assert _author(conn, PORTAL_A, "202511110002") is None


def test_missing_author_stays_null_and_several_authors_are_all_kept(conn, raw):
    raw(
        "principal",
        PORTAL_A,
        [
            {**_principal("202511110001"), "nome_autor": "Sem informação"},
            {**_principal("202511110003"), "nome_autor": "AUTOR UM"},
            {**_principal("202511110003"), "nome_autor": "AUTOR DOIS"},
            {**_principal("202511110004"), "nome_autor": "BANCADA DO ESTADO"},
        ],
    )

    assert _author(conn, PORTAL_A, "202511110001") is None
    assert _author(conn, PORTAL_A, "202511110003") == "AUTOR DOIS; AUTOR UM"
    assert _author(conn, PORTAL_A, "202511110004") == "BANCADA DO ESTADO"


def _purpose(conn, portal, code):
    return conn.execute(
        text(
            "SELECT nome_acao, nome_programa, nome_subfuncao FROM analytics.fct_emendas_federais "
            "WHERE portal_slug = :p AND codigo_emenda = :c"
        ),
        {"p": portal, "c": code},
    ).one()


def test_emenda_carries_the_purpose_registered_by_the_union(conn, raw):
    purpose = {
        "nome_acao": "APOIO A MANUTENCAO DE UNIDADES DE SAUDE",
        "nome_programa": "FORTALECIMENTO DO SISTEMA UNICO DE SAUDE (SUS)",
        "nome_subfuncao": "Atenção básica",
    }
    raw(
        "principal",
        PORTAL_A,
        [
            {**_principal("202511110001"), **purpose},
            {**_principal("202511110002"), "nome_acao": "ACAO B", "nome_programa": " "},
            {**_principal("202511110002"), "nome_acao": "ACAO A"},
        ],
    )

    assert tuple(_purpose(conn, PORTAL_A, "202511110001")) == tuple(purpose.values())
    # Several actions in the same amendment: all kept, alphabetical; blank text stays null.
    assert tuple(_purpose(conn, PORTAL_A, "202511110002")) == ("ACAO A; ACAO B", None, None)
