"""Contract: o PNCP só encontra a cidade pelo CNPJ cadastrado; CNPJ sem cadastro nunca cai em outra cidade."""

import pytest
from sqlalchemy import text

CNPJ_FUNDO = "98765432000100"
CNPJ_PREFEITURA_SO_NO_CADASTRO = "11222333000181"
CNPJ_DESCONHECIDO = "00000000000191"
CNPJ_SEM_EMPRESA_PADRAO = "55666777000188"


def _seed_table(conn) -> str:
    return conn.execute(
        text("SELECT schemaname || '.' || tablename FROM pg_tables WHERE tablename = 'seed_portais'")
    ).scalar_one()


def _view(conn, name: str) -> str:
    return conn.execute(
        text("SELECT schemaname || '.' || viewname FROM pg_views WHERE viewname = :n"), {"n": name}
    ).scalar_one()


@pytest.fixture
def pncp(conn):
    seed = _seed_table(conn)
    colunas = [
        r[0]
        for r in conn.execute(
            text(
                f"SELECT column_name FROM information_schema.columns WHERE table_schema || '.' || table_name = '{seed}'"
            )
        )
    ]
    base = conn.execute(text(f"SELECT * FROM {seed} LIMIT 1")).mappings().one()
    cidade = {
        **{c: base[c] for c in colunas},
        "portal_slug": "cidade-exemplo-zz",
        "cnpj_prefeitura": CNPJ_PREFEITURA_SO_NO_CADASTRO,
        "empresa_padrao": "1",
    }
    sem_empresa = {
        **cidade,
        "portal_slug": "cidade-sem-empresa-zz",
        "cnpj_prefeitura": CNPJ_SEM_EMPRESA_PADRAO,
        "empresa_padrao": "",
    }
    for linha in (cidade, sem_empresa):
        conn.execute(
            text(f"INSERT INTO {seed} ({', '.join(colunas)}) VALUES ({', '.join(':' + c for c in colunas)})"),
            linha,
        )
    entidade = conn.execute(
        text("SELECT portal_slug, empresa_id, cnpj FROM analytics.dim_orgao WHERE cnpj IS NOT NULL LIMIT 1")
    ).one()
    conn.execute(text("DELETE FROM raw_pncp.compras"))
    for numero, cnpj in (
        ("1", entidade.cnpj),
        ("2", CNPJ_PREFEITURA_SO_NO_CADASTRO),
        ("3", CNPJ_DESCONHECIDO),
        ("4", CNPJ_SEM_EMPRESA_PADRAO),
    ):
        conn.execute(
            text(
                "INSERT INTO raw_pncp.compras (numero_controle_pncp, cnpj_orgao, ano_compra, sequencial_compra) "
                "VALUES (:n, :cnpj, '2024', :seq)"
            ),
            {"n": f"{cnpj}-1-00000{numero}/2024", "cnpj": cnpj, "seq": numero},
        )
    return entidade


def _slug_por_cnpj(conn) -> dict[str, tuple[str | None, str | None]]:
    return {
        r[0]: (r[1], r[2])
        for r in conn.execute(
            text(f"SELECT cnpj_orgao, portal_slug, empresa_id FROM {_view(conn, 'stg_pncp__compras')}")
        )
    }


def test_cnpj_da_entidade_e_da_prefeitura_do_cadastro_resolvem_a_cidade_certa_e_o_desconhecido_fica_sem_cidade(
    conn, pncp
):
    resolvido = _slug_por_cnpj(conn)

    assert resolvido[pncp.cnpj] == (pncp.portal_slug, pncp.empresa_id)
    assert resolvido[CNPJ_PREFEITURA_SO_NO_CADASTRO] == ("cidade-exemplo-zz", "1")
    assert resolvido[CNPJ_DESCONHECIDO] == (None, None)
    # sem empresa_padrao não há empresa_id para chavear os marts: a linha fica sem cidade em vez de vir com empresa nula
    assert resolvido[CNPJ_SEM_EMPRESA_PADRAO] == (None, None)
