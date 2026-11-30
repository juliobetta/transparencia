"""Integration tests for fct_divida_rgf_metricas and the qualidade_dado flag of fct_pessoal_rgf_metricas."""

import subprocess

import pytest
from sqlalchemy import text

from elt.conftest import _run_dbt
from elt.load.siconfi import ensure_siconfi_rgf_table

_PERIODS = [
    # (ano, periodo, dcl, rcl)
    (2022, 3, 100.0, 465.0),
    (2023, 1, -50.0, 472.0),
    (2023, 2, 900.0, 149.0),
    (2023, 3, 100.0, 327.0),
    (2024, 1, 800.0, 505.0),
    (2024, 2, 640.0, 568.0),
]


@pytest.fixture
def portais(conn):
    rows = conn.execute(
        text(
            "SELECT portal_slug, cod_ibge FROM analytics.dim_portais WHERE cod_ibge IS NOT NULL ORDER BY portal_slug LIMIT 2"
        )
    ).fetchall()
    assert len(rows) == 2
    ensure_siconfi_rgf_table(conn)
    conn.execute(text("DELETE FROM raw_siconfi.siconfi_rgf"))
    return rows


def _insert(conn, portal, anexo, ano, periodicidade, periodo, cod_conta, coluna, valor):
    slug, cod_ibge = portal
    conn.execute(
        text(
            "INSERT INTO raw_siconfi.siconfi_rgf "
            "(portal_slug, ano, cod_ibge, periodicidade, periodo, anexo, cod_conta, conta, coluna, rotulo, valor, data_extracao) "
            "VALUES (:slug, :ano, :ibge, :pd, :p, :anexo, :conta, :conta, :coluna, 'Padrão', :valor, '2026-11-22')"
        ),
        {
            "slug": slug,
            "ano": ano,
            "ibge": cod_ibge,
            "pd": periodicidade,
            "p": periodo,
            "anexo": anexo,
            "conta": cod_conta,
            "coluna": coluna,
            "valor": valor,
        },
    )


def _quarterly_anexo_02(conn, portal, ano, periodo, dcl, rcl, limite):
    coluna = f"Até o {periodo}º Quadrimestre"
    for cod_conta, valor in (
        ("DividaConsolidadaLiquida", dcl),
        ("ReceitaCorrenteLiquidaAjustadaParaCalculoDosLimitesDeEndividamento", rcl),
        ("LimiteDefinidoPorResolucaoDoSenadoFederal", limite),
        ("PercentualDaDCLSobreARCL", dcl / rcl * 100),
    ):
        _insert(conn, portal, "RGF-Anexo 02", ano, "Q", periodo, cod_conta, coluna, valor)
    # O saldo do exercício anterior não pode virar o valor do período.
    _insert(
        conn,
        portal,
        "RGF-Anexo 02",
        ano,
        "Q",
        periodo,
        "DividaConsolidadaLiquida",
        "SALDO DO EXERCÍCIO ANTERIOR",
        999999999.0,
    )


def _status_por_periodo(conn, slug):
    rows = conn.execute(
        text(
            "SELECT ano, periodo, status_divida, motivo_dado_a_conferir, percentual_do_limite, origem_anexo "
            "FROM analytics.fct_divida_rgf_metricas WHERE portal_slug = :slug ORDER BY ano, periodo"
        ),
        {"slug": slug},
    ).fetchall()
    return {(r[0], r[1]): r for r in rows}


def test_divida_usa_a_coluna_do_periodo_e_o_limite_do_seed(conn, portais):
    for ano, periodo, dcl, rcl in _PERIODS:
        _quarterly_anexo_02(conn, portais[0], ano, periodo, dcl, rcl, rcl * 1.2)

    status = _status_por_periodo(conn, portais[0][0])

    assert {key: row[2] for key, row in status.items()} == {
        (2022, 3): "abaixo_do_alerta",
        (2023, 1): "divida_liquida_negativa",
        (2023, 2): "dado_a_conferir",
        (2023, 3): "dado_a_conferir",
        (2024, 1): "acima_do_limite",
        (2024, 2): "perto_do_limite",
    }
    assert status[(2023, 2)][3] == "receita_destoa_dos_vizinhos"
    assert status[(2023, 1)][4] is None
    assert float(status[(2024, 2)][4]) == pytest.approx(640 / (568 * 1.2) * 100)
    assert {row[5] for row in status.values()} == {"divida_consolidada"}


def test_limite_do_siconfi_fora_da_tolerancia_vira_dado_a_conferir(conn, portais):
    _quarterly_anexo_02(conn, portais[0], 2024, 1, 800.0, 505.0, 505.0 * 2.4)
    _quarterly_anexo_02(conn, portais[0], 2024, 2, 800.0, 505.0, 0.0)
    _quarterly_anexo_02(conn, portais[0], 2024, 3, 800.0, 505.0, 505.0 * 1.196)

    status = _status_por_periodo(conn, portais[0][0])

    assert status[(2024, 1)][2:4] == ("dado_a_conferir", "limite_siconfi_destoa")
    assert status[(2024, 2)][2:4] == ("dado_a_conferir", "limite_siconfi_destoa")
    assert status[(2024, 3)][2] == "acima_do_limite"


def test_divida_negativa_nao_depende_do_limite_do_siconfi_nem_da_receita(conn, portais):
    # Com dívida líquida negativa a tela não mostra percentual nem barra: limite do Siconfi zerado e receita ausente não vetam.
    _quarterly_anexo_02(conn, portais[0], 2024, 1, -10.0, 100.0, 0.0)
    _insert(conn, portais[1], "RGF-Anexo 02", 2024, "Q", 1, "DividaConsolidadaLiquida", "Até o 1º Quadrimestre", -10.0)
    # Com dívida positiva, o mesmo limite zerado continua pedindo conferência.
    _quarterly_anexo_02(conn, portais[0], 2025, 1, 10.0, 100.0, 0.0)

    status_a = _status_por_periodo(conn, portais[0][0])
    status_b = _status_por_periodo(conn, portais[1][0])

    assert status_a[(2024, 1)][2:4] == ("divida_liquida_negativa", None)
    assert status_a[(2024, 1)][4] is None
    assert status_b[(2024, 1)][2:4] == ("divida_liquida_negativa", None)
    assert status_a[(2025, 1)][2:4] == ("dado_a_conferir", "limite_siconfi_destoa")


def test_divida_negativa_com_receita_que_foge_dos_vizinhos_continua_a_conferir(conn, portais):
    # A receita errada mina o dado inteiro: o "credor líquido" não é afirmado em cima dela.
    for ano, periodo, rcl in ((2024, 1, 470.0), (2024, 2, 480.0), (2024, 3, 80.0), (2025, 1, 490.0), (2025, 2, 500.0)):
        _quarterly_anexo_02(conn, portais[0], ano, periodo, -50.0, rcl, rcl * 1.2)

    status = _status_por_periodo(conn, portais[0][0])

    assert status[(2024, 2)][2] == "divida_liquida_negativa"
    assert status[(2024, 3)][2:4] == ("dado_a_conferir", "receita_destoa_dos_vizinhos")
    assert status[(2025, 1)][2] == "divida_liquida_negativa"


def test_sem_alerta_cadastrado_no_seed_a_divida_fica_sem_limite_cadastrado(conn, portais):
    # Sem o alerta, `percentual > null` seria nulo e cairia em "abaixo_do_alerta": o status nunca presume isso.
    _quarterly_anexo_02(conn, portais[0], 2024, 2, 640.0, 568.0, 568.0 * 1.2)
    conn.execute(
        text("DELETE FROM analytics.seed_constantes_fiscais WHERE chave = 'lrf_alerta_divida_percentual_do_limite'")
    )

    status = _status_por_periodo(conn, portais[0][0])

    assert status[(2024, 2)][2] == "sem_limite_cadastrado"


def test_testes_unitarios_da_divida_passam_no_banco_efemero(pg):
    _run_dbt(pg.url(), "test", "--select", "test_type:unit,fct_divida_rgf_metricas")


@pytest.mark.usefixtures("engine")
def test_parametros_da_divida_e_da_qualidade_do_dado_estao_no_seed(pg):
    _run_dbt(pg.url(), "test", "--select", "assert_parametros_da_divida_e_qualidade_do_dado_no_seed")


def test_demonstrativo_simplificado_normaliza_colunas_e_nao_cruza_portais(conn, portais):
    semestral, quadrimestral = portais
    conta_divida = "DividaConsolidadaLiquidaDemonstrativoSimplificado"
    conta_limite = "LimiteDefinidoPorResolucaoDoSenadoFederalDividaConsolidadaDemonstrativoSimplificado"
    conta_receita = "ReceitaCorrenteLiquidaAjustadaParaCalculoDosLimitesDeEndividamentoDemonstrativoSimplificado"
    _insert(conn, semestral, "RGF-Anexo 06", 2024, "S", 2, conta_divida, "VALOR ATÉ O SEMESTRE DE REFERÊNCIA", 30.0)
    _insert(conn, semestral, "RGF-Anexo 06", 2024, "S", 2, conta_divida, "% sobre a RCL Ajustada", 15.0)
    _insert(conn, semestral, "RGF-Anexo 06", 2024, "S", 2, conta_limite, "VALOR ATÉ O SEMESTRE DE REFERÊNCIA", 240.0)
    _insert(conn, semestral, "RGF-Anexo 06", 2024, "S", 2, conta_receita, "Valor Até o Semestre", 200.0)
    # Mesma chave em outro portal, com valores diferentes: um não pode contaminar o outro.
    _insert(conn, quadrimestral, "RGF-Anexo 06", 2024, "Q", 2, conta_divida, "Valor", 500.0)
    _insert(conn, quadrimestral, "RGF-Anexo 06", 2024, "Q", 2, conta_receita, "Valor Até o Quadrimestre", 100.0)

    do_semestral = _status_por_periodo(conn, semestral[0])
    do_quadrimestral = _status_por_periodo(conn, quadrimestral[0])

    assert list(do_semestral) == [(2024, 2)]
    assert do_semestral[(2024, 2)][2] == "abaixo_do_alerta"
    assert do_semestral[(2024, 2)][5] == "simplificado"
    assert float(do_semestral[(2024, 2)][4]) == pytest.approx(30 / 240 * 100)
    assert do_quadrimestral[(2024, 2)][2] == "acima_do_limite"


def test_anexo_02_vence_o_anexo_06_no_mesmo_periodo(conn, portais):
    _quarterly_anexo_02(conn, portais[0], 2024, 2, 40.0, 100.0, 120.0)
    _insert(
        conn,
        portais[0],
        "RGF-Anexo 06",
        2024,
        "Q",
        2,
        "DividaConsolidadaLiquidaDemonstrativoSimplificado",
        "Valor",
        45.0,
    )

    valor = conn.execute(
        text("SELECT divida_consolidada_liquida FROM analytics.fct_divida_rgf_metricas WHERE portal_slug = :slug"),
        {"slug": portais[0][0]},
    ).scalar_one()

    assert float(valor) == 40.0


def test_pessoal_marca_a_receita_que_foge_dos_vizinhos(conn, portais):
    for ano, periodo, _, rcl in _PERIODS:
        _insert(conn, portais[0], "RGF-Anexo 01", ano, "Q", periodo, "DespesaComPessoalTotal", "Valor", 225.0)
        _insert(
            conn,
            portais[0],
            "RGF-Anexo 01",
            ano,
            "Q",
            periodo,
            "DespesaComPessoalTotal",
            "% sobre a RCL Ajustada",
            225.0 / rcl * 100,
        )
        _insert(conn, portais[0], "RGF-Anexo 01", ano, "Q", periodo, "ReceitaCorrenteLiquidaAjustada", "Valor", rcl)

    rows = conn.execute(
        text(
            "SELECT ano, periodo, qualidade_dado FROM analytics.fct_pessoal_rgf_metricas "
            "WHERE portal_slug = :slug ORDER BY ano, periodo"
        ),
        {"slug": portais[0][0]},
    ).fetchall()

    assert {(ano, periodo): qualidade for ano, periodo, qualidade in rows} == {
        (2022, 3): "consistente",
        (2023, 1): "consistente",
        (2023, 2): "dado_a_conferir",
        (2023, 3): "dado_a_conferir",
        (2024, 1): "consistente",
        (2024, 2): "consistente",
    }


def _descricao_rgf(conn, slug):
    return conn.execute(
        text(
            "SELECT descricao_dados FROM analytics.fct_coletas_por_fonte WHERE portal_slug = :slug AND fonte = 'siconfi_rgf'"
        ),
        {"slug": slug},
    ).scalar_one()


def test_como_atualizamos_so_cita_a_divida_quando_o_portal_tem_divida_publicada(conn, portais):
    sem_divida = _descricao_rgf(conn, portais[0][0])
    assert "dívida" not in sem_divida

    _quarterly_anexo_02(conn, portais[0], 2024, 1, 60.0, 100.0, 120.0)

    assert "dívida" in _descricao_rgf(conn, portais[0][0])
    assert _descricao_rgf(conn, portais[1][0]) == sem_divida


def test_testes_unitarios_do_pessoal_passam_no_banco_efemero(pg):
    try:
        _run_dbt(pg.url(), "test", "--select", "test_type:unit,fct_pessoal_rgf_metricas")
    except subprocess.CalledProcessError as err:
        pytest.fail(f"dbt test falhou:\n{err.stdout}")


def _pessoal(conn, portal, ano, periodo, percentual, rcl, despesa=None):
    """Um período do Anexo 01; `rcl` nulo não grava a conta da receita (o período nem entra no mart)."""
    _insert(
        conn,
        portal,
        "RGF-Anexo 01",
        ano,
        "Q",
        periodo,
        "DespesaComPessoalTotal",
        "Valor",
        percentual if despesa is None else despesa,
    )
    _insert(
        conn, portal, "RGF-Anexo 01", ano, "Q", periodo, "DespesaComPessoalTotal", "% sobre a RCL Ajustada", percentual
    )
    if rcl is not None:
        _insert(conn, portal, "RGF-Anexo 01", ano, "Q", periodo, "ReceitaCorrenteLiquidaAjustada", "Valor", rcl)


def _qualidade_pessoal(conn, slug):
    rows = conn.execute(
        text(
            "SELECT ano, periodo, qualidade_dado, motivo_dado_a_conferir FROM analytics.fct_pessoal_rgf_metricas "
            "WHERE portal_slug = :slug ORDER BY ano, periodo"
        ),
        {"slug": slug},
    ).fetchall()
    return {(r[0], r[1]): (r[2], r[3]) for r in rows}


def test_pessoal_acima_do_plausivel_da_receita_vira_dado_a_conferir_mesmo_em_periodos_seguidos(conn, portais):
    for ano, periodo, percentual, rcl in [
        (2023, 1, 366.1, 100.0),
        (2023, 2, 303.1, 100.0),
        (2023, 3, 100.0, 100.0),
        (2024, 1, 54.0, 100.0),
        (2024, 2, 500.0, None),
        (2024, 3, 88.5, 100.0),
    ]:
        _pessoal(conn, portais[0], ano, periodo, percentual, rcl)

    resultado = _qualidade_pessoal(conn, portais[0][0])

    assert resultado == {
        (2023, 1): ("dado_a_conferir", "despesa_pessoal_acima_do_plausivel"),
        (2023, 2): ("dado_a_conferir", "despesa_pessoal_acima_do_plausivel"),
        (2023, 3): ("consistente", None),  # 100% exato: o teto usa >
        (2024, 1): ("consistente", None),
        (2024, 3): ("consistente", None),  # 88,5% fica abaixo do teto de 100%: limitação aceita
    }


def test_pessoal_com_receita_que_destoa_e_gasto_acima_do_plausivel_fica_com_o_motivo_dos_vizinhos(conn, portais):
    for ano, periodo, percentual, rcl in [
        (2023, 1, 50.0, 100.0),
        (2023, 2, 50.0, 100.0),
        (2023, 3, 120.0, 20.0),
        (2024, 1, 50.0, 100.0),
        (2024, 2, 50.0, 100.0),
    ]:
        _pessoal(conn, portais[0], ano, periodo, percentual, rcl)

    resultado = _qualidade_pessoal(conn, portais[0][0])

    assert resultado[(2023, 3)] == ("dado_a_conferir", "receita_destoa_dos_vizinhos")
    assert {chave: valor for chave, valor in resultado.items() if chave != (2023, 3)} == {
        chave: ("consistente", None) for chave in resultado if chave != (2023, 3)
    }


def test_portal_so_e_marcado_pelo_proprio_gasto_sem_cruzar_com_outro_portal(conn, portais):
    _pessoal(conn, portais[0], 2023, 1, 366.1, 100.0)
    _pessoal(conn, portais[1], 2023, 1, 40.0, 100.0)

    assert _qualidade_pessoal(conn, portais[0][0])[(2023, 1)][0] == "dado_a_conferir"
    assert _qualidade_pessoal(conn, portais[1][0])[(2023, 1)] == ("consistente", None)


def test_a_receita_de_cada_demonstrativo_vale_por_si_quando_a_do_pessoal_e_a_da_divida_diferem(conn, portais):
    # Portal 0: a receita do pessoal está certa (700) e a da dívida está errada (100): só a dívida é marcada.
    _pessoal(conn, portais[0], 2024, 1, 50.0, 700.0, despesa=350.0)
    _quarterly_anexo_02(conn, portais[0], 2024, 1, 10.0, 100.0, 120.0)
    # Portal 1: a receita do pessoal está errada (13) e a da dívida está certa (80): só o pessoal é marcado.
    _pessoal(conn, portais[1], 2024, 1, 307.7, 13.0, despesa=40.0)
    _quarterly_anexo_02(conn, portais[1], 2024, 1, 10.0, 80.0, 96.0)

    divida_0 = _status_por_periodo(conn, portais[0][0])[(2024, 1)]
    divida_1 = _status_por_periodo(conn, portais[1][0])[(2024, 1)]

    assert (divida_0[2], divida_0[3]) == ("dado_a_conferir", "despesa_pessoal_acima_do_plausivel")
    assert (divida_1[2], divida_1[3]) == ("abaixo_do_alerta", None)
    assert _qualidade_pessoal(conn, portais[0][0])[(2024, 1)] == ("consistente", None)
    assert _qualidade_pessoal(conn, portais[1][0])[(2024, 1)] == (
        "dado_a_conferir",
        "despesa_pessoal_acima_do_plausivel",
    )


def test_divida_sem_pessoal_publicado_no_periodo_nao_e_marcada_por_esse_motivo(conn, portais):
    _quarterly_anexo_02(conn, portais[0], 2024, 1, 10.0, 100.0, 120.0)

    assert _status_por_periodo(conn, portais[0][0])[(2024, 1)][2] == "abaixo_do_alerta"


def test_pessoal_de_um_portal_nao_marca_a_divida_de_outro_com_o_mesmo_periodo(conn, portais):
    _pessoal(conn, portais[0], 2024, 1, 366.1, 100.0, despesa=366.0)
    _quarterly_anexo_02(conn, portais[1], 2024, 1, 10.0, 100.0, 120.0)

    assert _status_por_periodo(conn, portais[1][0])[(2024, 1)][2] == "abaixo_do_alerta"
