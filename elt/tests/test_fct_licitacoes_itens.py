"""Integration tests for the bidding items mart: discounts outside numeric(5, 2) never break the build."""

import pytest
from sqlalchemy import text

NATIVIDADE_CNPJ = "28920304000196"


@pytest.fixture
def raw(conn):
    tables = "raw_pncp.compras, raw_pncp.itens, raw_pncp.itens_resultados"

    def wipe():
        conn.execute(text(f"TRUNCATE {tables}"))
        conn.commit()

    wipe()

    def insert(table, row):
        columns = {"data_extracao": "2026-11-19", **row}
        conn.execute(
            text(f"INSERT INTO {table} ({', '.join(columns)}) VALUES ({', '.join(':' + c for c in columns)})"),
            columns,
        )
        conn.commit()

    yield insert
    wipe()


def _purchase(raw, control):
    raw(
        "raw_pncp.compras",
        {
            "numero_controle_pncp": control,
            "cnpj_orgao": NATIVIDADE_CNPJ,
            "ano_compra": "2025",
            "sequencial_compra": control[-1],
            "modalidade_id": "6",
        },
    )


def _item(raw, number, estimated, approved, control="c-1"):
    key = {
        "numero_controle_pncp": control,
        "cnpj_orgao": NATIVIDADE_CNPJ,
        "ano_compra": "2025",
        "sequencial_compra": control[-1],
        "numero_item": number,
    }
    raw(
        "raw_pncp.itens",
        {**key, "quantidade": "1", "valor_unitario_estimado": estimated, "valor_total_estimado": estimated},
    )
    raw(
        "raw_pncp.itens_resultados",
        {**key, "sequencial_resultado": "1", "valor_unitario_homologado": approved, "valor_total_homologado": approved},
    )


def _rows(conn):
    return {
        row.numero_item: row
        for row in conn.execute(
            text(
                "SELECT numero_item, percentual_desconto, preco_inconsistente, valor_total_estimado, valor_total_homologado "
                "FROM analytics.fct_licitacoes_itens"
            )
        )
    }


def test_approved_twenty_times_the_estimate_keeps_the_item_and_nulls_the_discount(conn, raw):
    _purchase(raw, "c-1")
    _item(raw, "1", "100.00", "2000.00")
    _item(raw, "2", "100.00", "90.00")
    _item(raw, "3", "100.00", "1000.00")
    rows = _rows(conn)
    assert rows[1].percentual_desconto is None
    assert rows[1].preco_inconsistente is True
    assert float(rows[1].valor_total_homologado) == 2000.00
    assert float(rows[1].valor_total_estimado) == 100.00
    assert float(rows[2].percentual_desconto) == 10.00
    assert rows[2].preco_inconsistente is False
    # 10x the estimate is -900%: still inside what numeric(5, 2) holds
    assert float(rows[3].percentual_desconto) == -900.00
    assert rows[3].preco_inconsistente is False


def test_item_with_inconsistent_price_is_not_a_null_discount_alert(conn, raw):
    _purchase(raw, "c-1")
    _purchase(raw, "c-2")
    _item(raw, "1", "30000.00", "30000.00", control="c-1")
    _item(raw, "1", "10.00", "50000.00", control="c-2")
    alerted = {
        row.numero_controle_pncp
        for row in conn.execute(
            text(
                "SELECT numero_controle_pncp FROM analytics.fct_anomalias_fiscais_metricas "
                "WHERE tipo_anomalia = 'desconto_nulo_pregao'"
            )
        )
    }
    assert alerted == {"c-1"}
