"""Integration tests for the federal amendments agreements and partnerships mart (the object of the transfer)."""

import pytest
from sqlalchemy import text

PORTAL_A = "cidade-a"
PORTAL_B = "cidade-b"


def _agreement(code, number="123456", convenente="MUNICIPIO DE CIDADE", value="100,00", published="05/10/2025"):
    return {
        "codigo_emenda": code,
        "localidade_gasto": "CIDADE - RJ",
        "data_publicacao": published,
        "convenente": convenente,
        "objeto": "Pavimentacao de ruas",
        "numero_convenio": number,
        "valor_convenio": value,
        "data_arquivo": "2026-11-19",
    }


def _partnership(code, number="202500011573", cnpj="39.215.827/0001-58", value="600000,00"):
    return {
        "codigo_emenda": code,
        "codigo_parceria": number,
        "beneficiario": "FUNDO MUNICIPAL DE SAUDE",
        "cnpj_beneficiario": cnpj,
        "uf": "RJ",
        "municipio": "CIDADE",
        "objeto": "INCREMENTO DA MEDIA E ALTA COMPLEXIDADE (MAC)",
        "inicio_execucao": "23/07/2025",
        "fim_execucao": "23/07/2026",
        "valor_parceria": value,
        "data_arquivo": "2026-11-19",
    }


@pytest.fixture
def raw(conn):
    tables = ("convenios", "parcerias")

    def wipe():
        conn.execute(text("TRUNCATE " + ", ".join(f"raw_emendas_federais.{t}" for t in tables)))
        conn.commit()

    wipe()

    def insert(table, portal, rows):
        for position, row in enumerate(rows, start=1):
            columns = {
                "portal_slug": portal,
                "ordem_linha": str(position),
                "hash_conteudo": f"{table}-{position}",
                "carregado_em": "2026-11-20T09:00:00+00:00",
                **row,
            }
            conn.execute(
                text(
                    f"INSERT INTO raw_emendas_federais.{table} ({', '.join(columns)}) "
                    f"VALUES ({', '.join(':' + c for c in columns)})"
                ),
                columns,
            )
        conn.commit()

    yield insert
    wipe()


def _rows(conn, portal):
    return {
        (row.tipo_instrumento, row.codigo_instrumento): row
        for row in conn.execute(
            text(
                "SELECT codigo_emenda, tipo_instrumento, codigo_instrumento, beneficiario, cnpj_beneficiario, "
                "objeto_instrumento, data_inicio, data_fim, valor_instrumento "
                "FROM analytics.fct_emendas_federais_instrumento WHERE portal_slug = :p"
            ),
            {"p": portal},
        )
    }


def test_agreement_and_partnership_carry_the_object_the_beneficiary_the_dates_and_the_agreed_value(conn, raw):
    raw("convenios", PORTAL_A, [_agreement("202511110001")])
    raw("parcerias", PORTAL_A, [_partnership("202511110002")])

    rows = _rows(conn, PORTAL_A)

    agreement = rows[("convenio", "123456")]
    assert (agreement.codigo_emenda, agreement.objeto_instrumento, agreement.valor_instrumento) == (
        "202511110001",
        "Pavimentacao de ruas",
        100,
    )
    assert str(agreement.data_inicio) == "2025-10-05" and agreement.data_fim is None
    partnership = rows[("parceria", "202500011573")]
    assert partnership.beneficiario == "FUNDO MUNICIPAL DE SAUDE"
    assert partnership.cnpj_beneficiario == "39215827000158"
    assert (str(partnership.data_inicio), str(partnership.data_fim)) == ("2025-07-23", "2026-07-23")


def test_a_convenente_with_a_cpf_in_the_name_is_never_exposed(conn, raw):
    raw("convenios", PORTAL_A, [_agreement("202511110001", convenente="JOAO DA SILVA 123.456.789-01")])

    assert _rows(conn, PORTAL_A)[("convenio", "123456")].beneficiario is None


def test_a_convenente_with_a_masked_cpf_is_never_exposed(conn, raw):
    raw("convenios", PORTAL_A, [_agreement("202511110001", convenente="JOAO DA SILVA ***.123.456-**")])

    assert _rows(conn, PORTAL_A)[("convenio", "123456")].beneficiario is None


def test_rows_without_an_amendment_code_stay_out_and_portals_are_not_mixed(conn, raw):
    raw("convenios", PORTAL_A, [_agreement("Sem informação"), _agreement("202511110001", number="1")])
    raw("convenios", PORTAL_B, [_agreement("202511110001", number="2")])

    assert list(_rows(conn, PORTAL_A)) == [("convenio", "1")]
    assert list(_rows(conn, PORTAL_B)) == [("convenio", "2")]
