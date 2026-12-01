"""Integration tests for the fct_lacunas_conhecidas mart."""

from datetime import date

import pytest
from sqlalchemy import text

from elt.load.siconfi import ensure_siconfi_rgf_table
from elt.tests.test_fct_qualidade_por_cidade import _divida, _pessoal


def _portais(conn):
    return [row[0] for row in conn.execute(text("SELECT portal_slug FROM analytics.dim_portais ORDER BY portal_slug"))]


def test_every_catalog_entry_that_always_applies_is_repeated_for_every_portal(conn):
    catalog_codes = {
        row[0]
        for row in conn.execute(
            text("SELECT codigo FROM seed_lacunas_conhecidas WHERE condicao_de_aplicacao = 'sempre'")
        )
    }
    for portal in _portais(conn):
        codes = {
            row[0]
            for row in conn.execute(
                text("SELECT codigo FROM analytics.fct_lacunas_conhecidas WHERE portal_slug = :p AND codigo = ANY(:c)"),
                {"p": portal, "c": list(catalog_codes)},
            )
        }
        assert codes == catalog_codes


def test_start_year_is_filled_from_configuration_not_hardcoded_in_the_seed(conn):
    texts = [row[0] for row in conn.execute(text("SELECT texto_cidadao FROM analytics.fct_lacunas_conhecidas"))]

    assert texts
    assert not any("{ano_inicial_historico}" in value for value in texts)
    assert any("2021" in value for value in texts)


def test_open_ended_entries_have_no_end_date_and_types_are_known(conn):
    rows = conn.execute(
        text("SELECT DISTINCT tipo, vigencia_fim IS NULL FROM analytics.fct_lacunas_conhecidas")
    ).fetchall()

    assert {row[0] for row in rows} <= {"lacuna", "divergencia"}
    assert all(row[1] for row in rows)


def _ultimo_quadrimestre_encerrado(hoje):
    """Ano e quadrimestre mais recente já encerrado em `hoje`: o período esperado, dentro do prazo."""
    candidatos = [(ano, periodo) for ano in (hoje.year, hoje.year - 1) for periodo in (3, 2, 1)]
    return next((ano, periodo) for ano, periodo in candidatos if date(ano, periodo * 4, 28) < hoje)


def _rgf_completo(conn, portal, ano, periodo):
    _pessoal(conn, portal, ano, periodo, 100.0)
    _divida(conn, portal, ano, periodo)


def _lacunas_rgf(conn, portais):
    return {
        row[0]: row[1:]
        for row in conn.execute(
            text(
                "SELECT portal_slug, fonte, tipo, texto_cidadao, vigencia_inicio, vigencia_fim "
                "FROM analytics.fct_lacunas_conhecidas WHERE codigo = 'rgf_ausente' AND portal_slug = ANY(:p)"
            ),
            {"p": [portal[0] for portal in portais]},
        )
    }


@pytest.fixture
def tres_portais(conn):
    portais = conn.execute(
        text(
            "SELECT portal_slug, cod_ibge FROM analytics.dim_portais WHERE cod_ibge IS NOT NULL ORDER BY portal_slug LIMIT 3"
        )
    ).fetchall()
    assert len(portais) == 3
    ensure_siconfi_rgf_table(conn)
    conn.execute(text("DELETE FROM raw_siconfi.siconfi_rgf"))
    yield portais
    conn.rollback()


def test_rgf_ausente_nasce_so_para_cidade_com_rgf_carregado_e_ultimo_periodo_fora_do_prazo(conn, tres_portais):
    em_dia, atrasada, sem_rgf = tres_portais
    ano, periodo = _ultimo_quadrimestre_encerrado(date.today())
    _rgf_completo(conn, em_dia, ano, periodo)
    _rgf_completo(conn, atrasada, 2022, 1)

    lacunas = _lacunas_rgf(conn, tres_portais)

    assert set(lacunas) == {atrasada[0]}
    fonte, tipo, texto, vigencia_inicio, vigencia_fim = lacunas[atrasada[0]]
    assert (fonte, tipo, vigencia_fim) == ("siconfi_rgf", "lacuna", None)
    assert "30/04/2022" in texto and "{" not in texto
    assert vigencia_inicio == date(2022, 4, 30)
    assert sem_rgf[0] not in lacunas


def test_rgf_ausente_nao_nasce_para_cidade_sem_rgf_algum(conn, tres_portais):
    assert _lacunas_rgf(conn, tres_portais) == {}


def test_rgf_ausente_nao_nasce_com_pessoal_ou_divida_vazios_mesmo_vencido(conn, tres_portais):
    so_pessoal, so_divida, _ = tres_portais
    _pessoal(conn, so_pessoal, 2022, 1, 100.0)
    _divida(conn, so_divida, 2022, 1)

    assert _lacunas_rgf(conn, tres_portais) == {}


def test_rgf_ausente_nao_nasce_quando_o_periodo_vencido_ainda_esta_dentro_do_prazo_da_fonte(conn, tres_portais):
    # Mesmo RGF de 2022 que gera a lacuna com o prazo do catálogo: com um prazo longo ele ainda é o período esperado.
    _rgf_completo(conn, tres_portais[0], 2022, 1)
    assert set(_lacunas_rgf(conn, tres_portais)) == {tres_portais[0][0]}

    conn.execute(text("UPDATE seed_fontes_coleta SET defasagem_publicacao_dias = 100000 WHERE fonte = 'siconfi_rgf'"))

    assert _lacunas_rgf(conn, tres_portais) == {}


def test_tce_estadual_sem_registros_nasce_so_para_cidade_sem_provedor_e_sem_contratos_no_tce(conn):
    esperadas = {
        row[0]
        for row in conn.execute(
            text(
                "SELECT portal_slug FROM analytics.dim_portais "
                "WHERE coalesce(portal_url, '') = '' "
                "AND portal_slug NOT IN (SELECT DISTINCT portal_slug FROM analytics.fct_tcerj_contratos)"
            )
        )
    }
    nascidas = conn.execute(
        text(
            "SELECT portal_slug, fonte, tipo, vigencia_fim, texto_cidadao "
            "FROM analytics.fct_lacunas_conhecidas WHERE codigo = 'tce_estadual_sem_registros'"
        )
    ).fetchall()

    assert {row[0] for row in nascidas} == esperadas
    assert all(row[1:4] == ("tce_estadual", "lacuna", None) and "{" not in row[4] for row in nascidas)


def test_lacunas_de_cobertura_das_compras_nascem_conforme_a_cobertura_e_nunca_com_portal_proprio(conn):
    por_cobertura = {
        "somente_comprasgov": "compras_somente_comprasgov",
        "pncp_completo": "compras_pncp_e_comprasgov",
    }
    cobertura = dict(
        conn.execute(text("SELECT portal_slug, cobertura_compras FROM analytics.fct_pncp_cobertura_compras")).fetchall()
    )
    nascidas = conn.execute(
        text(
            "SELECT portal_slug, codigo, fonte, tipo, vigencia_fim, texto_cidadao "
            "FROM analytics.fct_lacunas_conhecidas "
            "WHERE codigo IN ('compras_somente_comprasgov', 'compras_pncp_e_comprasgov')"
        )
    ).fetchall()

    esperadas = {(slug, por_cobertura[valor]) for slug, valor in cobertura.items() if valor in por_cobertura}
    assert esperadas and {(row[0], row[1]) for row in nascidas} == esperadas
    assert not {row[0] for row in nascidas} & {slug for slug, valor in cobertura.items() if valor == "portal_proprio"}
    assert all(row[2:5] == ("pncp", "lacuna", None) and "ComprasGov" in row[5] for row in nascidas)
