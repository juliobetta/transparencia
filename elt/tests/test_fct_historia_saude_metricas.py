"""Testes de integração da origem das receitas em fct_historia_saude_metricas."""

from decimal import Decimal

import pytest
from sqlalchemy import text

_ANO = 2032
_PORTAL = "porciuncula-rj"

# (empresa, codigo, valor): fundo de saúde é a empresa 2 do portal de Porciúncula
_LINHAS = [
    ("2", "1000.00.0.0.00.00", "850,00"),
    # Plano de contas anterior a 2022 e transferência especial entram como União
    ("2", "1718.03.1.1.00.00", "500,00"),
    ("2", "1719.57.0.1.02.00", "200,00"),
    ("2", "1728.03.1.1.00.00", "100,00"),
    ("2", "1321.01.0.1.00.00", "50,00"),
]


@pytest.fixture
def seed_receitas(conn):
    def limpar():
        conn.execute(text("DELETE FROM raw_fiorilli.receita_orcamentaria WHERE ano = :ano"), {"ano": str(_ANO)})
        conn.execute(
            text("DELETE FROM raw_fiorilli.despesas_gerais WHERE portal_slug = :portal_slug AND ano = :ano"),
            {"portal_slug": _PORTAL, "ano": str(_ANO)},
        )
        conn.commit()

    limpar()
    conn.execute(
        text(
            """
            INSERT INTO raw_fiorilli.despesas_gerais
                (portal_slug, ano, empresa, numero, funcao, funcaonome, empenhado, pago)
            VALUES (:portal_slug, :ano, '2', 'historia-saude-1', '10', 'Saude', '100,00', '50,00')
            ON CONFLICT (portal_slug, ano, empresa, numero) DO UPDATE SET pago = EXCLUDED.pago
            """
        ),
        {"portal_slug": _PORTAL, "ano": str(_ANO)},
    )
    for empresa, codigo, valor in _LINHAS:
        conn.execute(
            text(
                """
                INSERT INTO raw_fiorilli.receita_orcamentaria
                    (portal_slug, ano, empresa, codigo, fontestn, nome, arrecadado_total, previsao_atualizada)
                VALUES ('porciuncula-rj', :ano, :empresa, :codigo, '', 'Receita sintetica', :valor, '0,00')
                """
            ),
            {"ano": str(_ANO), "empresa": empresa, "codigo": codigo, "valor": valor},
        )
    conn.commit()
    yield
    limpar()


@pytest.mark.usefixtures("seed_receitas")
def test_receita_por_esfera_vem_da_natureza(conn):
    row = conn.execute(
        text(
            """
            SELECT receita_uniao_saude, receita_estado_saude, receita_outras_saude
            FROM analytics.fct_historia_saude_metricas
            WHERE portal_slug = 'porciuncula-rj' AND ano = :ano
            """
        ),
        {"ano": _ANO},
    ).one()
    assert row.receita_uniao_saude == Decimal("700.00")
    assert row.receita_estado_saude == Decimal("100.00")
    assert row.receita_outras_saude == Decimal("50.00")


def test_ano_sem_dado_de_origem_fica_nulo_e_nao_zero(conn):
    ano = _ANO - 3

    def limpar():
        conn.execute(
            text("DELETE FROM raw_fiorilli.despesas_gerais WHERE portal_slug = :portal_slug AND ano = :ano"),
            {"portal_slug": _PORTAL, "ano": str(ano)},
        )
        conn.commit()

    limpar()
    try:
        conn.execute(
            text(
                """
                INSERT INTO raw_fiorilli.despesas_gerais
                    (portal_slug, ano, empresa, numero, funcao, funcaonome, empenhado, pago)
                VALUES (:portal_slug, :ano, '2', 'historia-saude-sem-origem', '10', 'Saude', '100,00', '50,00')
                """
            ),
            {"portal_slug": _PORTAL, "ano": str(ano)},
        )
        conn.commit()
        row = conn.execute(
            text(
                """
                SELECT receita_uniao_saude, receita_estado_saude, receita_outras_saude,
                       total_entrada_saude, percentual_uniao_sus
                FROM analytics.fct_historia_saude_metricas
                WHERE portal_slug = 'porciuncula-rj' AND ano = :ano
                """
            ),
            {"ano": ano},
        ).one()
    finally:
        limpar()

    assert tuple(row) == (None, None, None, None, None)
