import pytest

from elt.core import db


@pytest.mark.parametrize(
    "url",
    [
        "postgres://u:p@localhost:5544/db",
        "postgresql://u:p@localhost:5544/db",
    ],
)
def test_normalize_database_url_uses_psycopg2_driver(url):
    assert db.normalize_database_url(url) == "postgresql+psycopg2://u:p@localhost:5544/db"


def test_normalize_database_url_keeps_explicit_driver():
    url = "postgresql+psycopg2://u:p@localhost:5544/db"
    assert db.normalize_database_url(url) == url


def test_create_tables_creates_expected_tables(conn):
    from sqlalchemy import text

    for schema in ["raw_fiorilli"]:
        rows = conn.execute(
            text(f"SELECT table_name FROM information_schema.tables WHERE table_schema = '{schema}'")
        ).fetchall()
        table_names = {r[0] for r in rows}
        assert "despesas_por_orgao" in table_names
        assert "licitacoes" in table_names
        assert "pessoal" in table_names


def test_upsert_inserts_rows(conn):
    rows = [
        {
            "portal_slug": "zz_portal_teste",
            "ano": 2025,
            "empresa": "7",
            "codigo": "01",
            "descricao": "SAUDE",
            "empenhado": "1000",
            "liquidado": "900",
            "pago": "800",
            "dotac": "2000",
            "altdo": "0",
            "dotacao_atualizada": "2000",
        },
    ]
    count = db.upsert(conn, "despesas_por_orgao", rows, key_cols=["portal_slug", "ano", "empresa", "codigo"])
    assert count == 1
    from sqlalchemy import text

    row = conn.execute(
        text("SELECT descricao FROM despesas_por_orgao WHERE ano=2025 AND empresa='7' AND codigo='01'")
    ).fetchone()
    assert row is not None
    assert row[0] == "SAUDE"


def test_upsert_replaces_on_conflict(conn):
    row = {
        "portal_slug": "zz_portal_teste",
        "ano": 2025,
        "empresa": "7",
        "codigo": "02",
        "descricao": "SAUDE",
        "empenhado": "1000",
        "liquidado": "900",
        "pago": "800",
        "dotac": "2000",
        "altdo": "0",
        "dotacao_atualizada": "2000",
    }
    db.upsert(conn, "despesas_por_orgao", [row], key_cols=["portal_slug", "ano", "empresa", "codigo"])
    row["empenhado"] = "1500"
    db.upsert(conn, "despesas_por_orgao", [row], key_cols=["portal_slug", "ano", "empresa", "codigo"])
    from sqlalchemy import text

    result = conn.execute(
        text("SELECT empenhado FROM despesas_por_orgao WHERE ano=2025 AND empresa='7' AND codigo='02'")
    ).fetchone()
    assert result[0] == "1500"
    count = conn.execute(
        text("SELECT COUNT(*) FROM despesas_por_orgao WHERE ano=2025 AND empresa='7' AND codigo='02'")
    ).fetchone()[0]
    assert count == 1


def test_set_and_get_metadata(conn):
    db.set_metadata(conn, "test_key", "test_value", "porciuncula-rj")
    result = db.get_metadata(conn, "test_key", "porciuncula-rj")
    assert result == "test_value"


def test_get_metadata_returns_none_for_missing_key(conn):
    result = db.get_metadata(conn, "nonexistent_key_xyz", "porciuncula-rj")
    assert result is None


def test_fct_anomalias_fiscais_metricas_exists(conn):
    from sqlalchemy import text

    # Verify that the table was created by dbt in the analytics schema
    rows = conn.execute(
        text(
            "SELECT column_name, data_type FROM information_schema.columns WHERE table_schema = 'analytics' AND table_name = 'fct_anomalias_fiscais_metricas'"
        )
    ).fetchall()

    columns = {r[0]: r[1] for r in rows}
    assert len(columns) > 0, "Table analytics.fct_anomalias_fiscais_metricas should exist"

    assert "anomalia_id" in columns
    assert "tipo_anomalia" in columns
    assert "dimensao_referencia" in columns
    assert "grau_severidade" in columns
    assert "mes_inicial" in columns
    assert "mes_final" in columns

    # Ensure text and integer types per spec
    assert columns["tipo_anomalia"] == "text"
    assert columns["dimensao_referencia"] == "text"
    assert columns["grau_severidade"] == "text"
    assert columns["mes_inicial"] == "integer"
    assert columns["mes_final"] == "integer"

    # Ensure query executes without SQL evaluation or runtime errors
    result = conn.execute(
        text(
            "SELECT anomalia_id, tipo_anomalia, dimensao_referencia, grau_severidade, mes_inicial, mes_final, desvio_percentual FROM analytics.fct_anomalias_fiscais_metricas LIMIT 10"
        )
    ).fetchall()
    assert isinstance(result, list)


def test_fct_licitacoes_enrichment_columns(conn):
    from sqlalchemy import text

    rows = conn.execute(
        text(
            "SELECT column_name, data_type FROM information_schema.columns WHERE table_schema = 'analytics' AND table_name = 'fct_licitacoes'"
        )
    ).fetchall()
    columns = {r[0]: r[1] for r in rows}
    assert "fonte_objeto" in columns
    assert "link_sistema_origem" in columns
    assert columns["fonte_objeto"] == "text"

    # Inserção e validação de dados transformados
    conn.execute(
        text(
            """
            INSERT INTO "raw_fiorilli"."licitacoes" (portal_slug, ano, empresa, numero, discr, valor, situacao)
            VALUES ('porciuncula-rj', 2025, '1', 'PE 099/2025', 'Objeto truncado municipal', '1000.00', 'em_andamento')
            ON CONFLICT (portal_slug, ano, empresa, numero) DO UPDATE SET discr = EXCLUDED.discr;
            """
        )
    )
    conn.execute(
        text(
            """
            INSERT INTO "raw_comprasgov"."compras" (cod_ibge, arquivo_origem, numero_controle_pncp, cnpj_orgao, ano_compra, sequencial_compra, numero_compra, objeto_compra, link_sistema_origem)
            VALUES ('3304102', '2025_03', '28920999000106-1-99/2025', '28920999000106', '2025', '99', 'PE 099/2025', 'Objeto completo enriquecido via PNCP oficial', 'https://pncp.gov.br/app/editais/28920999000106/2025/99')
            ON CONFLICT (numero_controle_pncp) DO UPDATE SET objeto_compra = EXCLUDED.objeto_compra;
            """
        )
    )

    enriched_row = conn.execute(
        text(
            """
            SELECT objeto, fonte_objeto, link_sistema_origem
            FROM analytics.fct_licitacoes
            WHERE ano = 2025 AND empresa_id = '1' AND licitacao_numero = 'PE 099/2025'
            """
        )
    ).fetchone()

    assert enriched_row is not None
    assert enriched_row[0] == "Objeto completo enriquecido via PNCP oficial"
    assert enriched_row[1] == "pncp"
    assert enriched_row[2] == "https://pncp.gov.br/app/editais/28920999000106/2025/99"


def test_fct_licitacoes_colunas_da_licitacao_derivada(conn):
    from sqlalchemy import text

    colunas = {
        r[0]: r[1]
        for r in conn.execute(
            text(
                "SELECT column_name, data_type FROM information_schema.columns WHERE table_schema = 'analytics' AND table_name = 'fct_licitacoes'"
            )
        )
    }
    for coluna in ("valor_empenhado_liquido", "valor_liquidado", "valor_pago"):
        assert colunas[coluna] == "numeric"


def test_fct_licitacoes_situacao_codigo(conn):
    from sqlalchemy import text

    municipais = [
        ("PE 201/2025", "Em Andamento"),
        ("PE 202/2025", "Em Andamento"),
        ("PE 203/2025", "Homologado"),
        ("PE 204/2025", "Encerrada"),
        ("PE 205/2025", "Deserta"),
        ("PE 206/2025", "Fracassado"),
        ("PE 207/2025", "Anulado/Revogado/Cancelado"),
        ("PE 208/2025", "Classificada"),
        ("PE 209/2025", None),
        ("PE 210/2025", "Homologáda"),
    ]
    esperados = {
        "PE 201/2025": "homologada",
        "PE 202/2025": "em_andamento",
        "PE 203/2025": "homologada",
        "PE 204/2025": "encerrada",
        "PE 205/2025": "deserta",
        "PE 206/2025": "fracassada",
        "PE 207/2025": "cancelada",
        "PE 208/2025": "classificada",
        "PE 209/2025": "nao_informada",
        "PE 210/2025": "homologada",
        "PE 211/2025": "homologada",
    }
    try:
        for numero, situacao in municipais:
            conn.execute(
                text(
                    """
                    INSERT INTO "raw_fiorilli"."licitacoes" (portal_slug, ano, empresa, numero, discr, valor, situacao)
                    VALUES ('porciuncula-rj', 2025, '1', :numero, 'Objeto de teste', '1000.00', :situacao)
                    ON CONFLICT (portal_slug, ano, empresa, numero) DO UPDATE SET situacao = EXCLUDED.situacao;
                    """
                ),
                {"numero": numero, "situacao": situacao},
            )
        conn.execute(
            text(
                """
                INSERT INTO "raw_comprasgov"."compras" (cod_ibge, arquivo_origem, numero_controle_pncp, cnpj_orgao, ano_compra, sequencial_compra, numero_compra, objeto_compra, valor_total_homologado)
                VALUES ('3304102', '2025_03', '28920999000106-1-201/2025', '28920999000106', '2025', '201', 'PE 201/2025', 'Objeto homologado no PNCP', 900.00)
                ON CONFLICT (numero_controle_pncp) DO UPDATE SET valor_total_homologado = EXCLUDED.valor_total_homologado;
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO "raw_comprasgov"."compras" (cod_ibge, arquivo_origem, numero_controle_pncp, cnpj_orgao, ano_compra, sequencial_compra, numero_compra, objeto_compra, valor_total_homologado, situacao_compra_nome)
                VALUES ('3304102', '2025_03', '28920999000106-1-211/2025', '28920999000106', '2025', '211', 'PE 211/2025', 'Compra só do PNCP', 500.00, 'Divulgada no PNCP')
                ON CONFLICT (numero_controle_pncp) DO UPDATE SET valor_total_homologado = EXCLUDED.valor_total_homologado;
                """
            )
        )
        rows = conn.execute(
            text(
                """
                SELECT licitacao_numero, situacao_codigo
                FROM analytics.fct_licitacoes
                WHERE ano = 2025 AND licitacao_numero = ANY(:numeros)
                """
            ),
            {"numeros": list(esperados)},
        ).fetchall()
        assert {r[0]: r[1] for r in rows} == esperados
    finally:
        conn.execute(
            text(
                """DELETE FROM "raw_fiorilli"."licitacoes"
                WHERE portal_slug = 'porciuncula-rj' AND ano = 2025 AND numero = ANY(:numeros)"""
            ),
            {"numeros": [n for n, _ in municipais]},
        )
        conn.execute(
            text(
                """DELETE FROM "raw_comprasgov"."compras" WHERE numero_controle_pncp IN ('28920999000106-1-201/2025', '28920999000106-1-211/2025')"""
            )
        )


def test_fct_licitacoes_itens_exists(conn):
    from sqlalchemy import text

    rows = conn.execute(
        text(
            "SELECT column_name, data_type FROM information_schema.columns WHERE table_schema = 'analytics' AND table_name = 'fct_licitacoes_itens'"
        )
    ).fetchall()
    columns = {r[0]: r[1] for r in rows}
    assert len(columns) > 0, "Table analytics.fct_licitacoes_itens should exist"
    assert "item_id" in columns
    assert "portal_slug" in columns
    assert "ano" in columns
    assert "licitacao_numero" in columns
    assert "numero_item" in columns
    assert "descricao" in columns
    assert "quantidade" in columns
    assert "valor_total_estimado" in columns
    assert "valor_total_homologado" in columns
    assert "percentual_desconto" in columns
    assert "fornecedor_nome" in columns


def test_fct_obras_exists_and_partitioned(conn):
    from sqlalchemy import text

    rows = conn.execute(
        text(
            "SELECT column_name, data_type FROM information_schema.columns WHERE table_schema = 'analytics' AND table_name = 'fct_obras'"
        )
    ).fetchall()
    columns = {r[0]: r[1] for r in rows}
    assert len(columns) > 0, "Table analytics.fct_obras should exist"

    expected_cols = [
        "portal_slug",
        "id_projeto",
        "nome_obra",
        "funcao_social",
        "descricao_intervencao",
        "natureza_intervencao",
        "especie_intervencao",
        "executor_nome",
        "executor_cnpj",
        "repassador_nome",
        "repassador_cnpj",
        "situacao",
        "orgao_responsavel",
        "valor_investimento_previsto",
        "percentual_execucao_fisica",
        "data_ultima_medicao",
        "latitude",
        "longitude",
        "motivo_paralisacao",
        "data_inicio_prevista",
        "data_fim_prevista",
    ]
    for col in expected_cols:
        assert col in columns, f"Column {col} missing in analytics.fct_obras"

    # Inserção de dados de teste isolados em raw_obrasgov para dois municípios
    conn.execute(
        text(
            """
            INSERT INTO "raw_obrasgov"."projetos" (
                portal_slug, id_projeto_investimento, desc_nome, desc_funcao_social, desc_projeto,
                natureza_intervencao, especie_intervencao, executores_json, repassadores_json,
                situacao, organizacao_resp, valor_investimento_previsto, dt_inicial_prevista, dt_final_prevista
            ) VALUES
                ('porciuncula-rj', 'OBRA-POR-1', 'Ponte Municipal', 'Benefício rural', 'Construção de ponte de concreto',
                 'Obra', 'Construção', '[{"organizacao_executor": "Sec Obras", "cnpj_executor": "12345678000199"}]',
                 '[{"organizacao_repassador": "Gov Federal", "cnpj_repassador": "00000000000100"}]',
                 'Paralisada', 'Sec Obras', '250000.00', '2023-01-01', '2023-12-31'),
                ('natividade-rj', 'OBRA-NAT-1', 'Asfalto Bairro Novo', 'Melhoria de tráfego', 'Pavimentação asfáltica',
                 'Obra', 'Pavimentação', NULL, NULL,
                 'Em Execução', 'Sec Infra', '180000.00', '2024-02-01', '2024-11-30')
            ON CONFLICT (portal_slug, id_projeto_investimento) DO NOTHING;

            INSERT INTO "raw_obrasgov"."geometrias" (
                portal_slug, id_projeto_investimento, id_geometria, latitude, longitude, origem_geometria
            ) VALUES
                ('porciuncula-rj', 'OBRA-POR-1', '0', '-20.95847000', '-42.03242000', 'pin'),
                ('porciuncula-rj', 'OBRA-POR-1', '1', '-20.95000000', '-42.03000000', 'pin'),
                ('natividade-rj', 'OBRA-NAT-1', '0', '-21.04000000', '-41.97000000', 'pin')
            ON CONFLICT (portal_slug, id_projeto_investimento, id_geometria) DO NOTHING;

            INSERT INTO "raw_obrasgov"."execucoes_fisicas" (
                portal_slug, id_projeto_investimento, id_execucao_fisica, percentual_execucao_fisica, data_medicao
            ) VALUES
                ('porciuncula-rj', 'OBRA-POR-1', '1', '30.00', '2023-03-01'),
                ('porciuncula-rj', 'OBRA-POR-1', '2', '55.00', '2023-06-01'),
                ('natividade-rj', 'OBRA-NAT-1', '1', '80.00', '2024-05-10')
            ON CONFLICT (portal_slug, id_projeto_investimento, id_execucao_fisica) DO NOTHING;

            INSERT INTO "raw_obrasgov"."historico_paralisacoes" (
                portal_slug, id_projeto_investimento, id_historico_situacao_investimento,
                descricao_historico_situacao_investimento, data_historico_situacao_investimento, justificativa_cancelada_paralisada
            ) VALUES
                ('porciuncula-rj', 'OBRA-POR-1', '1', 'Paralisada', '2023-05-15', 'Falta de repasse estadual')
            ON CONFLICT (portal_slug, id_projeto_investimento, id_historico_situacao_investimento) DO NOTHING;
            """
        )
    )

    # Consulta isolada para Porciúncula
    por_row = conn.execute(
        text(
            """
            SELECT id_projeto, nome_obra, situacao, valor_investimento_previsto,
                   percentual_execucao_fisica, data_ultima_medicao, latitude, longitude, motivo_paralisacao,
                   orgao_responsavel, data_inicio_prevista, data_fim_prevista,
                   funcao_social, descricao_intervencao, natureza_intervencao, especie_intervencao,
                   executor_nome, executor_cnpj, repassador_nome, repassador_cnpj
            FROM analytics.fct_obras
            WHERE portal_slug = 'porciuncula-rj' AND id_projeto = 'OBRA-POR-1'
            """
        )
    ).fetchall()
    assert len(por_row) == 1, "Não deve haver fan-out em fct_obras para Porciúncula"
    r_por = por_row[0]
    assert r_por[0] == "OBRA-POR-1"
    assert r_por[1] == "Ponte Municipal"
    assert r_por[2] == "paralisada"  # snake_case (Regra 10)
    assert float(r_por[3]) == 250000.00
    assert float(r_por[4]) == 55.00  # medição mais recente
    assert str(r_por[5]) == "2023-06-01"
    assert float(r_por[6]) == -20.95847000
    assert float(r_por[7]) == -42.03242000
    assert r_por[8] == "Falta de repasse estadual"
    assert r_por[9] == "Sec Obras"
    assert str(r_por[10]) == "2023-01-01"
    assert str(r_por[11]) == "2023-12-31"
    assert r_por[12] == "Benefício rural"
    assert r_por[13] == "Construção de ponte de concreto"
    assert r_por[14] == "Obra"
    assert r_por[15] == "Construção"
    assert r_por[16] == "Sec Obras"
    assert r_por[17] == "12345678000199"
    assert r_por[18] == "Gov Federal"
    assert r_por[19] == "00000000000100"

    # Consulta isolada para Natividade
    nat_row = conn.execute(
        text(
            """
            SELECT id_projeto, nome_obra, situacao, percentual_execucao_fisica, motivo_paralisacao
            FROM analytics.fct_obras
            WHERE portal_slug = 'natividade-rj'
            """
        )
    ).fetchall()
    assert len(nat_row) == 1, "Não deve haver fan-out em fct_obras para Natividade"
    r_nat = nat_row[0]
    assert r_nat[0] == "OBRA-NAT-1"
    assert r_nat[1] == "Asfalto Bairro Novo"
    assert r_nat[2] == "em_execucao"  # snake_case (Regra 10)
    assert float(r_nat[3]) == 80.00
    assert r_nat[4] is None, "Obra em execução não deve ter motivo de paralisação"
