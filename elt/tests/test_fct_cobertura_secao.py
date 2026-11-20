"""Integration tests for the fct_cobertura_secao mart."""

from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import text

_MSC_PORTAL = "porciuncula_prefeitura"


def _utc_today():
    return datetime.now(timezone.utc).date()


def _day(days_ago: int) -> str:
    return (_utc_today() - timedelta(days=days_ago)).isoformat()


def _now_utc(days_ago: int = 0) -> str:
    return (datetime.now(timezone.utc) - timedelta(days=days_ago)).isoformat()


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
    def wipe():
        conn.execute(text("DELETE FROM raw_coletas.registro_coletas"))
        conn.execute(text("TRUNCATE TABLE raw_siconfi.siconfi_msc_patrimonial CASCADE"))
        for table in ("estoque_medicamentos", "estabelecimentos_cnes", "coletas"):
            conn.execute(text(f"DELETE FROM raw_farmacia_sus.{table}"))
        conn.commit()

    wipe()

    def collection(portal, source, result="sucesso", total_rows="10", error_code=None, days_ago=0):
        conn.execute(
            text(
                "INSERT INTO raw_coletas.registro_coletas "
                "(portal_slug, fonte, coletado_em, frequencia_esperada, total_linhas, resultado, erro_codigo) "
                "VALUES (:p, :f, :c, 'diaria', :t, :r, :e)"
            ),
            {"p": portal, "f": source, "c": _now_utc(days_ago), "t": total_rows, "r": result, "e": error_code},
        )

    def pharmacy_collection(portal):
        conn.execute(
            text(
                "INSERT INTO raw_farmacia_sus.coletas (portal_slug, status_coleta, total_registros_estoque, data_coleta) "
                "VALUES (:p, 'sucesso', '0', :d)"
            ),
            {"p": portal, "d": f"{_day(0)}T12:00:00"},
        )

    def stock(portal, days_ago):
        conn.execute(
            text(
                "INSERT INTO raw_farmacia_sus.estoque_medicamentos "
                "(portal_slug, id_registro, codigo_cnes, nome_medicamento, quantidade_estoque, data_posicao_estoque) "
                "VALUES (:p, 'a1', '0001234', 'Dipirona', '10', :d)"
            ),
            {"p": portal, "d": _day(days_ago)},
        )

    def msc_period(year, month):
        conn.execute(
            text(
                "INSERT INTO raw_siconfi.siconfi_msc_patrimonial ("
                "portal_slug, ano, mes_referencia, cod_ibge, tipo_matriz, classe_conta, conta_contabil, poder_orgao, "
                "financeiro_permanente, ano_fonte_recursos, fonte_recursos, valor, natureza_conta, tipo_valor, "
                "entrada_msc, complemento_fonte, data_referencia, data_extracao) "
                "SELECT portal_slug, :y, :m, cod_ibge::bigint, 'MSCC', 1, '111110200', '10131', 1, 1, '1500', "
                "'1000.00', 'D', 'ending_balance', 1, NULL, :d, :d "
                "FROM analytics.dim_portais WHERE portal_slug = :p"
            ),
            {"p": _MSC_PORTAL, "y": year, "m": month, "d": f"{year}-{month:02d}-28"},
        )

    yield type(
        "Raw",
        (),
        {
            "collection": staticmethod(collection),
            "pharmacy_collection": staticmethod(pharmacy_collection),
            "stock": staticmethod(stock),
            "msc_period": staticmethod(msc_period),
        },
    )
    conn.rollback()
    wipe()


def _levels(conn, portal):
    return dict(
        conn.execute(
            text("SELECT secao, nivel_cobertura FROM analytics.fct_cobertura_secao WHERE portal_slug = :p"),
            {"p": portal},
        ).fetchall()
    )


def _reasons(conn, portal):
    return dict(
        conn.execute(
            text("SELECT secao, motivo_cobertura FROM analytics.fct_cobertura_secao WHERE portal_slug = :p"),
            {"p": portal},
        ).fetchall()
    )


def _source_level(conn, portal, section, source):
    return conn.execute(
        text(
            "SELECT n->>'nivel' FROM analytics.fct_cobertura_secao, jsonb_array_elements(niveis_fontes) AS n "
            "WHERE portal_slug = :p AND secao = :s AND n->>'fonte' = :f"
        ),
        {"p": portal, "s": section, "f": source},
    ).scalar()


def _pharmacy_status(conn, portal):
    return conn.execute(
        text("SELECT DISTINCT status_conformidade FROM analytics.fct_farmacia_estoque WHERE portal_slug = :p"),
        {"p": portal},
    ).scalar()


@pytest.mark.usefixtures("raw")
def test_every_section_is_listed_per_portal_with_a_cod_ibge_and_nothing_is_presumed_delivered(conn, portais):
    sections = conn.execute(text("SELECT count(DISTINCT secao) FROM seed_cobertura_secoes")).scalar()
    portals_without_ibge = conn.execute(
        text(
            "SELECT count(*) FROM analytics.fct_cobertura_secao c JOIN analytics.dim_portais p USING (portal_slug) WHERE p.cod_ibge IS NULL"
        )
    ).scalar()
    levels = _levels(conn, portais[0])

    assert len(levels) == sections
    assert portals_without_ibge == 0
    assert levels["receitas"] == "fonte_nao_configurada"
    assert levels["farmacia"] == "fonte_nao_configurada"


@pytest.mark.usefixtures("raw")
def test_reason_tells_apart_never_collected_unmonitored_and_not_yet_registered(conn, portais):
    reasons = _reasons(conn, portais[0])

    assert reasons["receitas"] == "coleta_nunca_registrada"
    assert reasons["contratos_licitacoes"] == "coleta_nunca_registrada"
    assert reasons["emendas"] == "fonte_sem_monitoramento"


def test_section_is_judged_only_by_configured_sources_and_lists_the_unconfigured_ones(conn, raw, portais):
    portal_a, portal_b = portais
    for source in ("siconfi_msc", "portal_municipal", "pncp", "tce_estadual"):
        raw.collection(portal_a, source)
    conn.commit()

    row = conn.execute(
        text(
            "SELECT nivel_cobertura, motivo_cobertura, fontes_total, fontes_entregues, fontes_nao_configuradas "
            "FROM analytics.fct_cobertura_secao WHERE portal_slug = :p AND secao = 'contratos_licitacoes'"
        ),
        {"p": portal_a},
    ).one()

    assert _levels(conn, portal_a)["receitas"] == "completa"
    unconfigured_in_emendas = conn.execute(
        text(
            "SELECT fontes_nao_configuradas FROM analytics.fct_cobertura_secao "
            "WHERE portal_slug = :p AND secao = 'emendas'"
        ),
        {"p": portal_a},
    ).scalar_one()

    assert row == ("completa", None, 2, 2, [])
    assert unconfigured_in_emendas == ["emendas_federais"]
    assert _levels(conn, portal_b)["receitas"] == "fonte_nao_configurada"


def test_section_is_partial_when_only_part_of_the_configured_sources_delivered(conn, raw, portais):
    raw.collection(portais[0], "siops")
    conn.commit()

    row = conn.execute(
        text(
            "SELECT nivel_cobertura, fontes_total, fontes_entregues FROM analytics.fct_cobertura_secao "
            "WHERE portal_slug = :p AND secao = 'saude'"
        ),
        {"p": portais[0]},
    ).one()

    assert row == ("parcial", 3, 1)
    assert _source_level(conn, portais[0], "saude", "saude_rede") == "fonte_nao_configurada"


def test_unmonitored_source_does_not_count_for_the_level_and_is_listed(conn, raw, portais):
    raw.collection(portais[0], "siope")
    conn.commit()

    row = conn.execute(
        text(
            "SELECT nivel_cobertura, fontes_sem_monitoramento, fontes_total FROM analytics.fct_cobertura_secao "
            "WHERE portal_slug = :p AND secao = 'educacao'"
        ),
        {"p": portais[0]},
    ).one()

    assert row == ("completa", ["inep_censo"], 1)
    assert _source_level(conn, portais[0], "educacao", "inep_censo") == "nao_monitorada"


def test_source_that_failed_without_any_success_is_unavailable(conn, raw, portais):
    portal_a, portal_b = portais
    raw.collection(portal_a, "siope", result="falha", total_rows=None, error_code="fonte_fora_do_ar")
    conn.commit()

    assert _levels(conn, portal_a)["educacao"] == "fonte_indisponivel"
    assert _levels(conn, portal_b)["educacao"] == "fonte_nao_configurada"


def test_source_that_answered_without_records_has_no_data_at_the_source(conn, raw, portais):
    raw.collection(portais[0], "obrasgov", total_rows="0")
    conn.commit()

    assert _levels(conn, portais[0])["obras"] == "sem_dado_na_fonte"


def test_stale_collection_beyond_the_tolerance_is_outdated_even_when_it_came_back_empty(conn, raw, portais):
    raw.collection(portais[0], "obrasgov", total_rows="0", days_ago=60)
    raw.collection(portais[0], "pncp", days_ago=60)
    conn.commit()

    assert _levels(conn, portais[0])["obras"] == "defasada"
    assert _levels(conn, portais[0])["contratos_licitacoes"] == "defasada"


def test_published_period_beyond_the_publication_lag_is_outdated_and_a_recent_one_is_complete(conn, raw):
    for source in ("siconfi_msc", "portal_municipal"):
        raw.collection(_MSC_PORTAL, source)
    raw.msc_period(_utc_today().year - 2, 1)
    conn.commit()

    assert _source_level(conn, _MSC_PORTAL, "receitas", "siconfi_msc") == "defasada"
    assert _levels(conn, _MSC_PORTAL)["receitas"] == "parcial"

    previous_month_end = _utc_today().replace(day=1) - timedelta(days=1)
    raw.msc_period(previous_month_end.year, previous_month_end.month)
    conn.commit()

    assert _source_level(conn, _MSC_PORTAL, "receitas", "siconfi_msc") == "completa"
    assert _levels(conn, _MSC_PORTAL)["receitas"] == "completa"


def test_period_shown_comes_only_from_delivered_sources(conn, raw):
    raw.collection(_MSC_PORTAL, "siconfi_msc")
    raw.msc_period(_utc_today().year - 2, 1)
    conn.commit()

    period = conn.execute(
        text(
            "SELECT periodo_mais_recente_fim FROM analytics.fct_cobertura_secao WHERE portal_slug = :p AND secao = 'receitas'"
        ),
        {"p": _MSC_PORTAL},
    ).scalar()

    assert period is None


def test_pharmacy_outside_the_federal_base_is_not_a_blackout(conn, raw, portais):
    portal_a, portal_b = portais
    raw.collection(portal_a, "farmacia_sus")
    raw.pharmacy_collection(portal_a)
    conn.commit()

    assert _pharmacy_status(conn, portal_a) == "apagao"
    assert _levels(conn, portal_a)["farmacia"] == "sem_envio_base_federal"
    assert _levels(conn, portal_b)["farmacia"] == "fonte_nao_configurada"


def test_pharmacy_with_stale_stock_stays_a_blackout_and_the_section_is_outdated(conn, raw, portais):
    raw.collection(portais[0], "farmacia_sus")
    raw.pharmacy_collection(portais[0])
    raw.stock(portais[0], 40)
    conn.commit()

    assert _pharmacy_status(conn, portais[0]) == "apagao"
    assert _levels(conn, portais[0])["farmacia"] == "defasada"


def test_pharmacy_collection_without_a_pharmacy_mart_row_is_never_complete(conn, raw, portais):
    raw.collection(portais[0], "farmacia_sus")
    conn.commit()

    assert _levels(conn, portais[0])["farmacia"] == "fonte_indisponivel"


def test_pharmacy_join_does_not_leak_into_other_sources_or_other_portals(conn, raw, portais):
    portal_a, portal_b = portais
    raw.pharmacy_collection(portal_a)
    raw.stock(portal_a, 0)
    raw.collection(portal_a, "farmacia_sus")
    raw.collection(portal_a, "obrasgov")
    raw.collection(portal_b, "obrasgov")
    conn.commit()

    rows = conn.execute(
        text("SELECT portal_slug, secao, count(*) FROM analytics.fct_cobertura_secao GROUP BY 1, 2 HAVING count(*) > 1")
    ).fetchall()

    assert rows == []
    assert _levels(conn, portal_a)["obras"] == "completa"
    assert _levels(conn, portal_b)["farmacia"] == "fonte_nao_configurada"


def test_pharmacy_api_without_stock_is_no_data_at_the_source_never_unavailable(conn, raw, portais):
    raw.collection(portais[0], "farmacia_sus", total_rows=0)
    conn.execute(
        text(
            "INSERT INTO raw_farmacia_sus.coletas (portal_slug, status_coleta, total_registros_estoque, data_coleta) "
            "VALUES (:p, 'sem_dado', '0', :d)"
        ),
        {"p": portais[0], "d": f"{_day(0)}T12:00:00"},
    )
    conn.commit()

    assert _levels(conn, portais[0])["farmacia"] == "sem_dado_na_fonte"


def test_pharmacy_stale_stock_prevails_over_an_empty_collection(conn, raw, portais):
    raw.collection(portais[0], "farmacia_sus", total_rows=0)
    raw.pharmacy_collection(portais[0])
    raw.stock(portais[0], 40)
    conn.commit()

    assert _levels(conn, portais[0])["farmacia"] == "defasada"


def test_pharmacy_failure_after_an_empty_collection_is_not_no_data_at_the_source(conn, raw, portais):
    raw.collection(portais[0], "farmacia_sus", total_rows=0, days_ago=1)
    raw.collection(portais[0], "farmacia_sus", result="falha", total_rows=None, error_code="fonte_fora_do_ar")
    conn.commit()

    assert _levels(conn, portais[0])["farmacia"] == "fonte_indisponivel"


def test_tce_estadual_and_pncp_are_both_active_sources_of_contracts_and_never_summed(conn, raw, portais):
    raw.collection(portais[0], "pncp")
    conn.commit()

    row = conn.execute(
        text(
            "SELECT nivel_cobertura, fontes_total, fontes_entregues, fontes_nao_configuradas "
            "FROM analytics.fct_cobertura_secao WHERE portal_slug = :p AND secao = 'contratos_licitacoes'"
        ),
        {"p": portais[0]},
    ).one()

    assert row == ("parcial", 2, 1, [])


@pytest.fixture
def tcerj_completeness(conn):
    def wipe():
        conn.execute(text("TRUNCATE raw_tcerj.contratos, raw_tcerj.licitacoes"))
        conn.commit()

    wipe()

    def insert(portal, contract_units, bid_units):
        for table, units in (("contratos", contract_units), ("licitacoes", bid_units)):
            unit_column = "unidade_gestora" if table == "contratos" else "unidade"
            for position, unit in enumerate(units, start=1):
                conn.execute(
                    text(
                        f"INSERT INTO raw_tcerj.{table} (portal_slug, ano, ordem_linha, {unit_column}, hash_conteudo, carregado_em) "
                        "VALUES (:p, '2025', :o, :u, :h, '2026-11-19T09:00:00+00:00')"
                    ),
                    {"p": portal, "o": str(position), "u": unit, "h": f"{table}-{position}"},
                )
        conn.commit()

    yield insert
    wipe()


def _contracts_section(conn, portal):
    return conn.execute(
        text(
            "SELECT nivel_cobertura, fontes_total, fontes_entregues FROM analytics.fct_cobertura_secao "
            "WHERE portal_slug = :p AND secao = 'contratos_licitacoes'"
        ),
        {"p": portal},
    ).one()


def test_contracts_section_is_partial_when_contracts_come_from_fewer_units_than_bids(
    conn, raw, portais, tcerj_completeness
):
    for source in ("pncp", "tce_estadual"):
        raw.collection(portais[0], source)
    conn.commit()
    tcerj_completeness(portais[0], contract_units=["24"], bid_units=["FUNDO A", "FUNDO B"])

    assert _contracts_section(conn, portais[0]) == ("parcial", 2, 2)


def test_contracts_section_stays_complete_when_units_match_and_other_portal_is_not_affected(
    conn, raw, portais, tcerj_completeness
):
    for portal in portais:
        for source in ("pncp", "tce_estadual"):
            raw.collection(portal, source)
    conn.commit()
    tcerj_completeness(portais[0], contract_units=["24"], bid_units=["FUNDO A", "FUNDO B"])
    tcerj_completeness(portais[1], contract_units=["1", "2"], bid_units=["FUNDO A"])

    assert _contracts_section(conn, portais[0])[0] == "parcial"
    assert _contracts_section(conn, portais[1])[0] == "completa"


def test_partial_completeness_does_not_hide_a_worse_level(conn, raw, portais, tcerj_completeness):
    raw.collection(portais[0], "pncp", result="falha", total_rows=None, error_code="fonte_fora_do_ar")
    raw.collection(portais[0], "tce_estadual", result="falha", total_rows=None, error_code="fonte_fora_do_ar")
    conn.commit()
    tcerj_completeness(portais[0], contract_units=["24"], bid_units=["FUNDO A", "FUNDO B"])

    assert _contracts_section(conn, portais[0])[0] == "fonte_indisponivel"


def test_tce_estadual_does_not_apply_to_a_portal_with_municipal_provider(conn, raw, portais, tcerj_completeness):
    provider_portal = portais[1]
    raw.collection(provider_portal, "pncp")
    conn.commit()
    tcerj_completeness(provider_portal, contract_units=["24"], bid_units=["FUNDO A", "FUNDO B"])

    row = conn.execute(
        text(
            "SELECT nivel_cobertura, fontes_total, fontes_entregues, fontes, fontes_nao_configuradas "
            "FROM analytics.fct_cobertura_secao WHERE portal_slug = :p AND secao = 'contratos_licitacoes'"
        ),
        {"p": provider_portal},
    ).one()

    assert row == ("completa", 1, 1, ["pncp"], [])
