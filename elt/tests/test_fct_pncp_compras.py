"""Integration tests for the PNCP purchases mart (one row per control number, which the raw table keeps unique)."""

import pytest
from sqlalchemy import text

NATIVIDADE_CNPJ = "28920304000196"
OTHER_REGISTERED_CNPJ = "28920999000106"
UNREGISTERED_CNPJ = "11111111000111"


def _purchase(
    control="c-1",
    cnpj=NATIVIDADE_CNPJ,
    year="2025",
    modality="Pregão - Eletrônico",
    modality_id="6",
    sequential="1",
    published="2025-03-10",
    srp="false",
):
    return {
        "numero_controle_pncp": control,
        "cnpj_orgao": cnpj,
        "ano_compra": year,
        "sequencial_compra": sequential,
        "modalidade_id": modality_id,
        "modalidade_nome": modality,
        "situacao_compra_nome": "Divulgada no PNCP",
        "data_publicacao_pncp": published,
        "valor_total_estimado": "1000.50",
        "srp": srp,
    }


@pytest.fixture
def raw(conn):
    def wipe():
        conn.execute(text("TRUNCATE raw_pncp.compras"))
        conn.commit()

    wipe()

    def insert(rows):
        for row in rows:
            columns = {"data_extracao": "2026-11-19", **row}
            conn.execute(
                text(
                    f"INSERT INTO raw_pncp.compras ({', '.join(columns)}) VALUES ({', '.join(':' + c for c in columns)})"
                ),
                columns,
            )
        conn.commit()

    yield insert
    wipe()


def _rows(conn, where="true"):
    return conn.execute(
        text(
            "SELECT portal_slug, numero_controle_pncp, ano, modalidade, situacao_compra, registro_de_precos "
            f"FROM analytics.fct_pncp_compras WHERE {where} ORDER BY portal_slug, numero_controle_pncp"
        )
    ).fetchall()


def test_one_row_per_control_number(conn, raw):
    raw([_purchase(), _purchase(control="c-2")])
    assert [row.numero_controle_pncp for row in _rows(conn)] == ["c-1", "c-2"]


def test_purchases_of_two_organs_keep_their_own_portal(conn, raw):
    raw([_purchase(control="c-1", cnpj=NATIVIDADE_CNPJ), _purchase(control="c-2", cnpj=OTHER_REGISTERED_CNPJ)])
    assert len({row.portal_slug for row in _rows(conn)}) == 2


def test_purchase_of_an_unregistered_cnpj_never_lands_on_another_city(conn, raw):
    raw([_purchase(control="c-1", cnpj=NATIVIDADE_CNPJ), _purchase(control="c-2", cnpj=UNREGISTERED_CNPJ)])
    assert [row.numero_controle_pncp for row in _rows(conn)] == ["c-1"]


def test_modality_and_status_are_lowercase_snake_case_codes(conn, raw):
    raw([_purchase()])
    row = _rows(conn)[0]
    assert row.modalidade == "pregao_eletronico"
    assert row.situacao_compra == "divulgada_no_pncp"


def test_modality_comes_from_the_id_and_never_from_the_legacy_name(conn, raw):
    raw(
        [
            _purchase(control="a", modality="Credenciamento", modality_id="12"),
            _purchase(control="b", modality="menor valor", modality_id="8"),
            _purchase(control="c", modality="menor preco", modality_id=None),
        ]
    )
    by_control = {row.numero_controle_pncp: row.modalidade for row in _rows(conn)}
    assert by_control == {"a": "credenciamento", "b": "dispensa", "c": "nao_informada"}


def test_years_before_2021_stay_out_and_srp_becomes_boolean(conn, raw):
    raw([_purchase(control="velha", year="2019"), _purchase(control="nova", srp="true")])
    rows = _rows(conn)
    assert [row.numero_controle_pncp for row in rows] == ["nova"]
    assert rows[0].registro_de_precos is True


def test_empty_srp_stays_unknown_instead_of_false(conn, raw):
    raw([_purchase(control="a", srp=""), _purchase(control="b", srp="false"), _purchase(control="c", srp=None)])
    by_control = {row.numero_controle_pncp: row.registro_de_precos for row in _rows(conn)}
    assert by_control == {"a": None, "b": False, "c": None}


def test_header_columns_from_the_consulta_pass_through_with_official_object(conn, raw):
    raw(
        [
            {
                **_purchase(control="cabecalho"),
                "objeto_compra": "  Aquisição de merenda escolar  ",
                "razao_social_orgao": "MUNICIPIO DE NATIVIDADE",
                "nome_unidade_orgao": "Secretaria de Educação",
                "data_atualizacao_global": "2026-11-20T10:00:00",
            },
            _purchase(control="sem-cabecalho", sequential="2"),
        ]
    )
    rows = {
        row.numero_controle_pncp: row
        for row in conn.execute(
            text(
                "SELECT numero_controle_pncp, objeto, razao_social_orgao, nome_unidade_orgao, data_atualizacao_global "
                "FROM analytics.fct_pncp_compras"
            )
        ).fetchall()
    }
    assert rows["cabecalho"].objeto == "Aquisição de merenda escolar"
    assert rows["cabecalho"].razao_social_orgao == "MUNICIPIO DE NATIVIDADE"
    assert rows["cabecalho"].nome_unidade_orgao == "Secretaria de Educação"
    assert rows["cabecalho"].data_atualizacao_global == "2026-11-20T10:00:00"
    assert rows["sem-cabecalho"].razao_social_orgao is None


NATIVIDADE_IBGE = "3303104"
OTHER_IBGE = "3302205"
FUND_CNPJ = "11000000000191"


@pytest.fixture
def raw_comprasgov(conn):
    def wipe():
        conn.execute(text("TRUNCATE raw_comprasgov.compras, raw_comprasgov.itens, raw_comprasgov.itens_resultados"))
        conn.commit()

    wipe()

    def insert(rows):
        for row in rows:
            columns = {"data_extracao": "2026-11-19", "arquivo_origem": "2025_03", **row}
            conn.execute(
                text(
                    "INSERT INTO raw_comprasgov.compras "
                    f"({', '.join(columns)}) VALUES ({', '.join(':' + c for c in columns)})"
                ),
                columns,
            )
        conn.commit()

    yield insert
    wipe()


def _origins(conn):
    return {
        (row.portal_slug, row.numero_controle_pncp): row.origem_dado
        for row in conn.execute(
            text("SELECT portal_slug, numero_controle_pncp, origem_dado FROM analytics.fct_pncp_compras")
        )
    }


def test_api_wins_over_the_repository_for_the_same_purchase(conn, raw, raw_comprasgov):
    raw([_purchase(control="c-1")])
    raw_comprasgov([{**_purchase(control="c-1"), "cod_ibge": NATIVIDADE_IBGE}])
    assert _origins(conn) == {("natividade-rj", "c-1"): "api_pncp"}


def test_repository_purchase_lands_in_the_city_by_cod_ibge_even_with_another_cnpj(conn, raw_comprasgov):
    raw_comprasgov([{**_purchase(control="fundo-1", cnpj=FUND_CNPJ), "cod_ibge": NATIVIDADE_IBGE}])
    assert _origins(conn) == {("natividade-rj", "fundo-1"): "repositorio_comprasgov"}


def test_same_number_in_two_cities_stays_separate_in_the_repository(conn, raw_comprasgov):
    raw_comprasgov(
        [
            {**_purchase(control="x-1", cnpj=FUND_CNPJ), "numero_compra": "7", "cod_ibge": NATIVIDADE_IBGE},
            {**_purchase(control="x-2", cnpj=FUND_CNPJ), "numero_compra": "7", "cod_ibge": OTHER_IBGE},
        ]
    )
    assert {slug for slug, _ in _origins(conn)} == {"natividade-rj", "itaperuna-rj"}


def test_repository_row_with_unknown_or_empty_ibge_never_lands_on_a_city(conn, raw_comprasgov):
    raw_comprasgov([{**_purchase(control="y-1"), "cod_ibge": "3399999"}, {**_purchase(control="y-2")}])
    assert _origins(conn) == {}


def test_coverage_has_three_values_portal_proprio_complete_and_only_comprasgov(conn, raw, raw_comprasgov):
    itaperuna_cnpj = conn.execute(
        text("SELECT cnpj_prefeitura FROM analytics.dim_portais WHERE portal_slug = 'itaperuna-rj'")
    ).scalar_one()
    raw([_purchase(control="c-1"), _purchase(control="i-1", cnpj=itaperuna_cnpj)])
    raw_comprasgov([{**_purchase(control="z-1", cnpj=FUND_CNPJ), "cod_ibge": NATIVIDADE_IBGE}])
    coverage = {
        row.portal_slug: row for row in conn.execute(text("SELECT * FROM analytics.fct_pncp_cobertura_compras"))
    }
    assert coverage["natividade-rj"].cobertura_compras == "portal_proprio"
    assert coverage["itaperuna-rj"].cobertura_compras == "pncp_completo"
    assert coverage["itaperuna-rj"].total_compras_api_pncp == 1
    others = [row for slug, row in coverage.items() if slug not in ("natividade-rj", "itaperuna-rj")]
    assert others and all(row.total_compras_repositorio_comprasgov == 0 for row in others)
    assert all(row.cobertura_compras != "pncp_completo" for row in others)


def test_repository_items_of_a_purchase_the_api_covers_are_dropped(conn, raw, raw_comprasgov):
    raw([_purchase(control="c-1")])
    raw_comprasgov(
        [
            {**_purchase(control="c-1"), "cod_ibge": NATIVIDADE_IBGE},
            {**_purchase(control="c-2", sequential="2"), "cod_ibge": NATIVIDADE_IBGE},
        ]
    )
    for control, sequential in (("c-1", "1"), ("c-2", "2")):
        conn.execute(
            text(
                "INSERT INTO raw_comprasgov.itens (numero_controle_pncp, cnpj_orgao, ano_compra, sequencial_compra, numero_item, cod_ibge, arquivo_origem) "
                "VALUES (:control, :cnpj, '2025', :sequential, '1', :ibge, '2025_03')"
            ),
            {"control": control, "cnpj": NATIVIDADE_CNPJ, "sequential": sequential, "ibge": NATIVIDADE_IBGE},
        )
    conn.commit()
    try:
        rows = conn.execute(text("SELECT numero_controle_pncp, origem_dado FROM analytics.stg_pncp__itens")).fetchall()
    finally:
        conn.execute(text("TRUNCATE raw_comprasgov.itens"))
        conn.commit()
    assert [tuple(row) for row in rows] == [("c-2", "repositorio_comprasgov")]


def test_repository_purchases_never_feed_the_licitacoes_metrics(conn, raw_comprasgov):
    raw_comprasgov([{**_purchase(control="m-1", cnpj=FUND_CNPJ), "objeto_compra": "obra", "cod_ibge": OTHER_IBGE}])
    total = conn.execute(
        text("SELECT count(*) FROM analytics.int_licitacoes WHERE portal_slug = 'itaperuna-rj' AND ano = 2025")
    ).scalar_one()
    assert total == 0


def test_portal_proprio_do_mart_segue_o_criterio_da_pagina_base_host_preenchido(conn):
    # a pagina usa portalSemProvedorMunicipal: baseHost.trim() === "" (mesmo criterio de dim_portais)
    com_provedor = {
        row[0]
        for row in conn.execute(
            text("SELECT portal_slug FROM analytics.dim_portais WHERE trim(coalesce(base_host, '')) <> ''")
        )
    }
    portal_proprio = {
        row[0]
        for row in conn.execute(
            text(
                "SELECT portal_slug FROM analytics.fct_pncp_cobertura_compras WHERE cobertura_compras = 'portal_proprio'"
            )
        )
    }
    assert com_provedor and portal_proprio == com_provedor
