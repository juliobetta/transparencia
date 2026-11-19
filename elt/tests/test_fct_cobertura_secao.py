"""Integration tests for the fct_cobertura_secao mart."""

from datetime import date, datetime, timedelta, timezone

import pytest
from sqlalchemy import text

_HOJE = date.today()


def _dia(dias_atras: int) -> str:
    return (_HOJE - timedelta(days=dias_atras)).isoformat()


def _agora() -> str:
    return datetime.now(timezone.utc).isoformat()


@pytest.fixture
def portais(conn):
    slugs = [
        row[0]
        for row in conn.execute(
            text(
                "SELECT portal_slug FROM analytics.dim_portais WHERE cod_ibge IS NOT NULL ORDER BY portal_slug LIMIT 2"
            )
        )
    ]
    assert len(slugs) == 2
    return slugs


@pytest.fixture
def raw(conn):
    def limpar():
        conn.execute(text("DELETE FROM raw_coletas.registro_coletas"))
        for tabela in ("estoque_medicamentos", "estabelecimentos_cnes", "coletas"):
            conn.execute(text(f"DELETE FROM raw_farmacia_sus.{tabela}"))
        conn.commit()

    limpar()

    def coleta(portal, fonte, resultado="sucesso", total_linhas="10", erro_codigo=None):
        conn.execute(
            text(
                "INSERT INTO raw_coletas.registro_coletas "
                "(portal_slug, fonte, coletado_em, frequencia_esperada, total_linhas, resultado, erro_codigo) "
                "VALUES (:p, :f, :c, 'diaria', :t, :r, :e)"
            ),
            {"p": portal, "f": fonte, "c": _agora(), "t": total_linhas, "r": resultado, "e": erro_codigo},
        )

    def coleta_farmacia(portal):
        conn.execute(
            text(
                "INSERT INTO raw_farmacia_sus.coletas (portal_slug, status_coleta, total_registros_estoque, data_coleta) "
                "VALUES (:p, 'sucesso', '0', :d)"
            ),
            {"p": portal, "d": f"{_dia(0)}T12:00:00"},
        )

    def estoque(portal, dias_atras):
        conn.execute(
            text(
                "INSERT INTO raw_farmacia_sus.estoque_medicamentos "
                "(portal_slug, id_registro, codigo_cnes, nome_medicamento, quantidade_estoque, data_posicao_estoque) "
                "VALUES (:p, 'a1', '0001234', 'Dipirona', '10', :d)"
            ),
            {"p": portal, "d": _dia(dias_atras)},
        )

    yield type(
        "Raw",
        (),
        {
            "coleta": staticmethod(coleta),
            "coleta_farmacia": staticmethod(coleta_farmacia),
            "estoque": staticmethod(estoque),
        },
    )
    conn.rollback()
    limpar()


def _niveis(conn, portal):
    rows = conn.execute(
        text("SELECT secao, nivel_cobertura FROM analytics.fct_cobertura_secao WHERE portal_slug = :p"),
        {"p": portal},
    ).fetchall()
    return dict(rows)


@pytest.mark.usefixtures("raw")
def test_every_section_is_listed_and_unlinked_sources_are_never_presumed_delivered(conn, portais):
    secoes = conn.execute(text("SELECT count(DISTINCT secao) FROM seed_cobertura_secoes")).scalar()
    niveis = _niveis(conn, portais[0])

    assert len(niveis) == secoes
    assert niveis["receitas"] == "fonte_nao_configurada"
    assert niveis["farmacia"] == "fonte_nao_configurada"
    assert niveis["emendas"] == "fonte_nao_configurada"


def test_complete_section_and_partial_section_when_a_source_is_not_configured(conn, raw, portais):
    portal_a, portal_b = portais
    for fonte in ("siconfi_msc", "portal_municipal", "pncp"):
        raw.coleta(portal_a, fonte)
    conn.commit()

    niveis_a = _niveis(conn, portal_a)

    assert niveis_a["receitas"] == "completa"
    assert niveis_a["despesas"] == "completa"
    assert niveis_a["contratos_licitacoes"] == "parcial"
    assert _niveis(conn, portal_b)["receitas"] == "fonte_nao_configurada"


def test_source_that_failed_without_any_success_is_unavailable(conn, raw, portais):
    portal_a, portal_b = portais
    raw.coleta(portal_a, "siope", resultado="falha", total_linhas=None, erro_codigo="fonte_fora_do_ar")
    raw.coleta(portal_a, "siops")
    conn.commit()

    niveis = _niveis(conn, portal_a)

    assert niveis["educacao"] == "fonte_indisponivel"
    assert niveis["saude"] == "parcial"
    assert _niveis(conn, portal_b)["educacao"] == "fonte_nao_configurada"


def test_source_that_answered_without_records_has_no_data_at_the_source(conn, raw, portais):
    raw.coleta(portais[0], "obrasgov", total_linhas="0")
    conn.commit()

    assert _niveis(conn, portais[0])["obras"] == "sem_dado_na_fonte"


def test_pharmacy_outside_the_federal_base_is_not_a_blackout(conn, raw, portais):
    portal_a, portal_b = portais
    raw.coleta(portal_a, "farmacia_sus")
    raw.coleta_farmacia(portal_a)
    conn.commit()

    status = conn.execute(
        text("SELECT DISTINCT status_conformidade FROM analytics.fct_farmacia_estoque WHERE portal_slug = :p"),
        {"p": portal_a},
    ).scalar()

    assert status == "apagao"
    assert _niveis(conn, portal_a)["farmacia"] == "sem_envio_base_federal"
    assert _niveis(conn, portal_b)["farmacia"] == "fonte_nao_configurada"


def test_pharmacy_with_stale_stock_stays_a_blackout_and_the_section_is_outdated(conn, raw, portais):
    portal_a = portais[0]
    raw.coleta(portal_a, "farmacia_sus")
    raw.coleta_farmacia(portal_a)
    raw.estoque(portal_a, 40)
    conn.commit()

    status = conn.execute(
        text("SELECT DISTINCT status_conformidade FROM analytics.fct_farmacia_estoque WHERE portal_slug = :p"),
        {"p": portal_a},
    ).scalar()

    assert status == "apagao"
    assert _niveis(conn, portal_a)["farmacia"] == "defasada"
