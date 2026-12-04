"""Integration tests for the PNCP purchases mart (ComprasGov repository, one row per portal and control number)."""

import pytest
from sqlalchemy import text

NATIVIDADE_CNPJ = "28920304000196"
OTHER_REGISTERED_CNPJ = "28920999000106"
UNREGISTERED_CNPJ = "11111111000111"
NATIVIDADE_IBGE = "3303104"
OTHER_IBGE = "3302205"
FUND_CNPJ = "11000000000191"
IBGE_POR_CNPJ = {NATIVIDADE_CNPJ: NATIVIDADE_IBGE, OTHER_REGISTERED_CNPJ: OTHER_IBGE, UNREGISTERED_CNPJ: "3399999"}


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
        conn.execute(text("TRUNCATE raw_comprasgov.compras, raw_comprasgov.itens, raw_comprasgov.itens_resultados"))
        conn.commit()

    wipe()

    def insert(rows):
        for row in rows:
            columns = {
                "data_extracao": "2026-11-19",
                "arquivo_origem": "2025_03",
                "cod_ibge": IBGE_POR_CNPJ.get(row["cnpj_orgao"]),
                **row,
            }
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


def _origins(conn):
    return {
        (row.portal_slug, row.numero_controle_pncp): row.origem_dado
        for row in conn.execute(
            text("SELECT portal_slug, numero_controle_pncp, origem_dado FROM analytics.fct_pncp_compras")
        )
    }


def test_repository_purchase_lands_in_the_city_by_cod_ibge_even_with_another_cnpj(conn, raw):
    raw([{**_purchase(control="fundo-1", cnpj=FUND_CNPJ), "cod_ibge": NATIVIDADE_IBGE}])
    assert _origins(conn) == {("natividade-rj", "fundo-1"): "repositorio_comprasgov"}


def test_same_number_in_two_cities_stays_separate_in_the_repository(conn, raw):
    raw(
        [
            {**_purchase(control="x-1", cnpj=FUND_CNPJ), "numero_compra": "7", "cod_ibge": NATIVIDADE_IBGE},
            {**_purchase(control="x-2", cnpj=FUND_CNPJ), "numero_compra": "7", "cod_ibge": OTHER_IBGE},
        ]
    )
    assert {slug for slug, _ in _origins(conn)} == {"natividade-rj", "itaperuna-rj"}


def test_repository_row_with_unknown_or_empty_ibge_never_lands_on_a_city(conn, raw):
    raw([{**_purchase(control="y-1"), "cod_ibge": "3399999"}, {**_purchase(control="y-2"), "cod_ibge": None}])
    assert _origins(conn) == {}


def test_coverage_has_two_values_portal_proprio_and_only_comprasgov(conn, raw):
    raw([{**_purchase(control="z-1", cnpj=FUND_CNPJ), "cod_ibge": NATIVIDADE_IBGE}])
    coverage = {
        row.portal_slug: row for row in conn.execute(text("SELECT * FROM analytics.fct_pncp_cobertura_compras"))
    }
    assert coverage["natividade-rj"].cobertura_compras == "portal_proprio"
    assert coverage["itaperuna-rj"].cobertura_compras == "somente_comprasgov"
    others = [row for slug, row in coverage.items() if slug != "natividade-rj"]
    assert others and all(row.cobertura_compras in ("portal_proprio", "somente_comprasgov") for row in others)


def test_repository_purchase_feeds_the_licitacoes_only_of_its_own_city(conn, raw):
    raw([{**_purchase(control="m-1", cnpj=FUND_CNPJ), "objeto_compra": "obra", "cod_ibge": OTHER_IBGE}])
    por_portal = dict(
        conn.execute(
            text("SELECT portal_slug, count(*) FROM analytics.int_licitacoes WHERE ano = 2025 GROUP BY portal_slug")
        ).fetchall()
    )
    assert por_portal.get("itaperuna-rj") == 1
    assert "natividade-rj" not in por_portal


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
