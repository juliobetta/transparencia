"""Integration tests for the fct_lacunas_conhecidas mart."""

from datetime import date

from sqlalchemy import text

from elt.load.siconfi import ensure_siconfi_rgf_table


def _portais(conn):
    return [row[0] for row in conn.execute(text("SELECT portal_slug FROM analytics.dim_portais ORDER BY portal_slug"))]


def test_every_catalog_entry_is_repeated_for_every_portal(conn):
    catalog_size = conn.execute(text("SELECT count(*) FROM seed_lacunas_conhecidas")).scalar()
    for portal in _portais(conn):
        total = conn.execute(
            text("SELECT count(*) FROM analytics.fct_lacunas_conhecidas WHERE portal_slug = :p"), {"p": portal}
        ).scalar()
        assert total == catalog_size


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


def _inserir_rgf(conn, portal, ano, periodo):
    slug, cod_ibge = portal
    for coluna, valor in (("Valor", 40.0), ("% sobre a RCL Ajustada", 40.0)):
        conn.execute(
            text(
                "INSERT INTO raw_siconfi.siconfi_rgf "
                "(portal_slug, ano, cod_ibge, periodicidade, periodo, anexo, cod_conta, conta, coluna, rotulo, valor, data_extracao) "
                "VALUES (:s, :a, :i, 'Q', :p, 'RGF-Anexo 01', 'DespesaComPessoalTotal', 'DespesaComPessoalTotal', :c, 'Padrão', :v, '2026-11-22')"
            ),
            {"s": slug, "a": ano, "i": cod_ibge, "p": periodo, "c": coluna, "v": valor},
        )
    conn.execute(
        text(
            "INSERT INTO raw_siconfi.siconfi_rgf "
            "(portal_slug, ano, cod_ibge, periodicidade, periodo, anexo, cod_conta, conta, coluna, rotulo, valor, data_extracao) "
            "VALUES (:s, :a, :i, 'Q', :p, 'RGF-Anexo 01', 'ReceitaCorrenteLiquidaAjustada', 'ReceitaCorrenteLiquidaAjustada', 'Valor', 'Padrão', 100.0, '2026-11-22')"
        ),
        {"s": slug, "a": ano, "i": cod_ibge, "p": periodo},
    )


def test_rgf_ausente_nasce_so_para_cidade_cujo_ultimo_rgf_saiu_do_prazo(conn):
    portais = conn.execute(
        text(
            "SELECT portal_slug, cod_ibge FROM analytics.dim_portais WHERE cod_ibge IS NOT NULL ORDER BY portal_slug LIMIT 3"
        )
    ).fetchall()
    ensure_siconfi_rgf_table(conn)
    conn.execute(text("DELETE FROM raw_siconfi.siconfi_rgf"))
    em_dia, atrasada, sem_rgf = portais
    ano, periodo = _ultimo_quadrimestre_encerrado(date.today())
    _inserir_rgf(conn, em_dia, ano, periodo)
    _inserir_rgf(conn, atrasada, 2020, 1)

    lacunas = {
        row[0]: row[1:]
        for row in conn.execute(
            text(
                "SELECT portal_slug, fonte, tipo, texto_cidadao, vigencia_inicio, vigencia_fim "
                "FROM analytics.fct_lacunas_conhecidas WHERE codigo = 'rgf_ausente'"
            )
        )
    }
    conn.rollback()

    assert set(lacunas) == {atrasada[0]}
    fonte, tipo, texto, vigencia_inicio, vigencia_fim = lacunas[atrasada[0]]
    assert (fonte, tipo, vigencia_fim) == ("siconfi_rgf", "lacuna", None)
    assert "30/04/2020" in texto
    assert vigencia_inicio == date(2020, 4, 30)
    assert sem_rgf[0] not in lacunas
