"""Integration tests for the fct_qualidade_por_cidade mart (painel interno de qualidade)."""

import pytest
from sqlalchemy import text

from elt.conftest import _run_dbt
from elt.load.siconfi import ensure_siconfi_rgf_table


@pytest.fixture
def portais(conn):
    rows = conn.execute(
        text(
            "SELECT portal_slug, cod_ibge FROM analytics.dim_portais WHERE cod_ibge IS NOT NULL ORDER BY portal_slug LIMIT 3"
        )
    ).fetchall()
    assert len(rows) == 3
    ensure_siconfi_rgf_table(conn)
    conn.execute(text("DELETE FROM raw_siconfi.siconfi_rgf"))
    return rows


def _insert(conn, portal, anexo, ano, periodo, cod_conta, coluna, valor, periodicidade="Q"):
    slug, cod_ibge = portal
    conn.execute(
        text(
            "INSERT INTO raw_siconfi.siconfi_rgf "
            "(portal_slug, ano, cod_ibge, periodicidade, periodo, anexo, cod_conta, conta, coluna, rotulo, valor, data_extracao) "
            "VALUES (:slug, :ano, :ibge, :periodicidade, :p, :anexo, :conta, :conta, :coluna, 'Padrão', :valor, '2026-11-22')"
        ),
        {
            "slug": slug,
            "ano": ano,
            "ibge": cod_ibge,
            "p": periodo,
            "anexo": anexo,
            "conta": cod_conta,
            "coluna": coluna,
            "valor": valor,
            "periodicidade": periodicidade,
        },
    )


def _pessoal(conn, portal, ano, periodo, rcl, periodicidade="Q"):
    despesa = 40.0
    _insert(conn, portal, "RGF-Anexo 01", ano, periodo, "DespesaComPessoalTotal", "Valor", despesa, periodicidade)
    _insert(
        conn,
        portal,
        "RGF-Anexo 01",
        ano,
        periodo,
        "DespesaComPessoalTotal",
        "% sobre a RCL Ajustada",
        despesa / rcl * 100,
        periodicidade,
    )
    _insert(conn, portal, "RGF-Anexo 01", ano, periodo, "ReceitaCorrenteLiquidaAjustada", "Valor", rcl, periodicidade)


def _divida(conn, portal, ano, periodo):
    coluna = f"Até o {periodo}º Quadrimestre"
    for cod_conta, valor in (
        ("DividaConsolidadaLiquida", 60.0),
        ("ReceitaCorrenteLiquidaAjustadaParaCalculoDosLimitesDeEndividamento", 100.0),
        ("LimiteDefinidoPorResolucaoDoSenadoFederal", 120.0),
        ("PercentualDaDCLSobreARCL", 60.0),
    ):
        _insert(conn, portal, "RGF-Anexo 02", ano, periodo, cod_conta, coluna, valor)


def _linha(conn, slug):
    return (
        conn.execute(
            text(
                "SELECT periodos_pessoal_total, periodos_pessoal_a_conferir, series_pessoal_curtas, "
                "periodos_divida_total, fontes_total, fontes_ausentes_total, cardinality(fontes_ausentes) AS tamanho_lista, "
                "ano_referencia_rgf, ano_recente_inicial "
                "FROM analytics.fct_qualidade_por_cidade WHERE portal_slug = :slug"
            ),
            {"slug": slug},
        )
        .mappings()
        .one()
    )


def test_conta_periodos_marcados_e_series_curtas_sem_cruzar_portais(conn, portais):
    com_serie, com_serie_curta, sem_rgf = portais
    # Na ponta vale o único vizinho: só a última receita foge dele e é marcada.
    for periodo, rcl in ((1, 100.0), (2, 100.0), (3, 10.0)):
        _pessoal(conn, com_serie, 2024, periodo, rcl)
    # Duas pontas, sem vizinho dos dois lados: série curta e nada marcado.
    for periodo in (1, 2):
        _pessoal(conn, com_serie_curta, 2024, periodo, 100.0)

    serie = _linha(conn, com_serie[0])
    curta = _linha(conn, com_serie_curta[0])
    vazio = _linha(conn, sem_rgf[0])

    assert (serie["periodos_pessoal_total"], serie["periodos_pessoal_a_conferir"], serie["series_pessoal_curtas"]) == (
        3,
        1,
        0,
    )
    assert (curta["periodos_pessoal_total"], curta["periodos_pessoal_a_conferir"], curta["series_pessoal_curtas"]) == (
        2,
        0,
        1,
    )
    assert (vazio["periodos_pessoal_total"], vazio["periodos_pessoal_a_conferir"], vazio["series_pessoal_curtas"]) == (
        0,
        0,
        0,
    )


def test_conta_os_periodos_de_divida_por_portal(conn, portais):
    com_divida, _, sem_rgf = portais
    _divida(conn, com_divida, 2024, 1)
    _divida(conn, com_divida, 2024, 2)

    assert _linha(conn, com_divida[0])["periodos_divida_total"] == 2
    assert _linha(conn, sem_rgf[0])["periodos_divida_total"] == 0


def test_serie_curta_segue_o_minimo_do_seed_de_constantes(conn, portais):
    # Mesma constante da regra dos vizinhos de fct_pessoal_rgf_metricas: mudar o seed muda as duas.
    for periodo in (1, 2, 3):
        _pessoal(conn, portais[0], 2024, periodo, 100.0)
    assert _linha(conn, portais[0][0])["series_pessoal_curtas"] == 0

    conn.execute(
        text(
            "UPDATE analytics.seed_constantes_fiscais SET valor_num = 4 WHERE chave = 'periodos_minimos_serie_vizinhos'"
        )
    )

    assert _linha(conn, portais[0][0])["series_pessoal_curtas"] == 1


def test_fontes_ausentes_batem_com_o_total_de_ausentes(conn, portais):
    linha = _linha(conn, portais[0][0])

    assert linha["fontes_total"] > 0
    assert linha["fontes_ausentes_total"] == linha["tamanho_lista"]


def test_testes_unitarios_do_painel_passam_no_banco_efemero(pg):
    _run_dbt(pg.url(), "test", "--select", "test_type:unit,fct_qualidade_por_cidade")


def test_ano_recente_parte_do_ultimo_ano_com_rgf_da_cidade_e_segue_o_seed(conn, portais):
    # Ano de referência = maior ano do RGF da própria cidade (nunca o calendário); N vem do seed.
    for ano in (2022, 2024):
        for periodo in (1, 2, 3):
            _pessoal(conn, portais[0], ano, periodo, 100.0)
    linha = _linha(conn, portais[0][0])
    assert (linha["ano_referencia_rgf"], linha["ano_recente_inicial"]) == (2024, 2023)

    conn.execute(
        text("UPDATE analytics.seed_constantes_fiscais SET valor_num = 1 WHERE chave = 'anos_recentes_que_bloqueiam'")
    )

    assert _linha(conn, portais[0][0])["ano_recente_inicial"] == 2024
    sem_rgf = _linha(conn, portais[1][0])
    assert (sem_rgf["ano_referencia_rgf"], sem_rgf["ano_recente_inicial"]) == (None, None)


def test_serie_curta_que_termina_antes_do_ano_recente_nao_conta_e_a_borda_conta(conn, portais):
    anos_recentes = int(
        conn.execute(
            text("SELECT valor_num FROM analytics.seed_constantes_fiscais WHERE chave = 'anos_recentes_que_bloqueiam'")
        ).scalar()
    )
    referencia = 2025
    primeiro_ano_recente = referencia - anos_recentes + 1
    antes_do_recente, na_borda, _ = portais
    for portal, ano_da_serie_curta in ((antes_do_recente, primeiro_ano_recente - 1), (na_borda, primeiro_ano_recente)):
        for periodo in (1, 2, 3):
            _pessoal(conn, portal, referencia, periodo, 100.0)
        for periodo in (1, 2):
            _pessoal(conn, portal, ano_da_serie_curta, periodo, 100.0, periodicidade="S")

    antes = _linha(conn, antes_do_recente[0])
    borda = _linha(conn, na_borda[0])

    assert antes["ano_recente_inicial"] == borda["ano_recente_inicial"] == primeiro_ano_recente
    assert antes["series_pessoal_curtas"] == 0
    assert borda["series_pessoal_curtas"] == 1
