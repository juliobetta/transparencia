import json
from datetime import date, datetime, timedelta, timezone
from unittest.mock import MagicMock, patch

import pytest
import requests
from elt.extract import pncp as pncp_module
from elt.extract.pncp import (
    MODALIDADES,
    PncpExtractor,
    PncpRateLimited,
    PncpRequestError,
    compute_history_windows,
    compute_window,
    extract_compras_por_municipio,
    rate_limit_pause_seconds,
)
from elt.load.pncp import (
    ensure_pncp_tables,
    load_pncp_compras,
    read_last_extraction,
)
from sqlalchemy import text

CNPJ_PREFEITURA = "11222333000181"
CNPJ_OUTRO_ORGAO = "99888777000166"
COD_IBGE = "3302205"
HOJE = date(2026, 11, 25)


@pytest.fixture(autouse=True)
def no_sleep(monkeypatch):
    monkeypatch.setattr(pncp_module.time, "sleep", lambda _seconds: None)


def _response(status=200, payload=None):
    resp = MagicMock()
    resp.status_code = status
    resp.json.return_value = payload
    return resp


def _header(numero, cnpj=CNPJ_PREFEITURA, esfera="M", poder="E", **extra):
    return {
        "numeroControlePNCP": f"{cnpj}-1-{numero:06d}/2026",
        "anoCompra": 2026,
        "sequencialCompra": numero,
        "numeroCompra": f"{numero:03d}/2026",
        "processo": f"PROC-{numero}",
        "objetoCompra": f"Objeto oficial {numero}",
        "modalidadeId": 6,
        "modalidadeNome": "Pregão - Eletrônico",
        "situacaoCompraId": 1,
        "situacaoCompraNome": "Divulgada no PNCP",
        "dataPublicacaoPncp": "2026-10-01T10:00:00",
        "dataAberturaProposta": "2026-10-10T09:00:00",
        "dataAtualizacaoGlobal": "2026-10-02T10:00:00",
        "valorTotalEstimado": 1000.5,
        "srp": False,
        "linkSistemaOrigem": "   ",
        "orgaoEntidade": {"cnpj": cnpj, "razaoSocial": "MUNICIPIO X", "esferaId": esfera, "poderId": poder},
        "unidadeOrgao": {"nomeUnidade": "Secretaria de Saúde"},
        **extra,
    }


def _page(records, total_paginas=1, total=None):
    return {
        "data": records,
        "totalPaginas": total_paginas,
        "totalRegistros": total if total is not None else len(records),
    }


def _serve(by_modalidade):
    """`requests.get` falso: devolve as páginas por modalidade (lista de páginas); modalidade ausente = 204."""
    calls = []

    def fake_get(url, params, headers, timeout):
        calls.append({"url": url, **params, "timeout": timeout})
        pages = by_modalidade.get(params["codigoModalidadeContratacao"])
        if not pages:
            return _response(204)
        return _response(200, pages[params["pagina"] - 1])

    return fake_get, calls


def _extractor():
    return PncpExtractor(min_interval_seconds=0)


def test_fetch_consulta_usa_a_base_da_consulta_pagina_de_50_e_timeout_de_90s():
    fake_get, calls = _serve({6: [_page([_header(1)])]})
    with patch("requests.get", side_effect=fake_get):
        res = _extractor().fetch_consulta("v1/contratacoes/publicacao", COD_IBGE, 6, (date(2025, 11, 26), HOJE))
    assert res["data"][0]["processo"] == "PROC-1"
    assert calls[0]["url"] == "https://pncp.gov.br/api/consulta/v1/contratacoes/publicacao"
    assert calls[0]["codigoMunicipioIbge"] == COD_IBGE
    assert (calls[0]["dataInicial"], calls[0]["dataFinal"]) == ("20251126", "20261125")
    assert (calls[0]["tamanhoPagina"], calls[0]["timeout"]) == (50, 90)


def test_204_e_vazio():
    with patch("requests.get", return_value=_response(204)):
        assert _extractor().fetch_consulta("e", COD_IBGE, 1, (HOJE, HOJE)) is None


def test_pagina_ate_total_paginas():
    fake_get, calls = _serve({6: [_page([_header(n)], 3, total=3) for n in (1, 2, 3)]})
    with patch("requests.get", side_effect=fake_get):
        records = _extractor().fetch_consulta_todas_paginas("e", COD_IBGE, 6, (HOJE, HOJE))
    assert [r["sequencialCompra"] for r in records] == [1, 2, 3]
    assert [c["pagina"] for c in calls] == [1, 2, 3]


def test_429_isolado_espera_30s_repete_e_conta():
    extractor = _extractor()
    sleeps = []
    with (
        patch.object(pncp_module.time, "sleep", sleeps.append),
        patch("requests.get", side_effect=[_response(429), _response(200, _page([_header(1)]))]),
    ):
        res = extractor.fetch_consulta("e", COD_IBGE, 6, (HOJE, HOJE))
    assert res["data"]
    assert sleeps == [30]
    assert (extractor.log.requests, extractor.log.retries, extractor.log.responses_429) == (2, 1, 1)
    assert extractor.log.imposed_wait_seconds >= 30


def test_segundo_429_seguido_levanta_rate_limited():
    extractor = _extractor()
    with patch("requests.get", side_effect=[_response(429), _response(429)]):
        with pytest.raises(PncpRateLimited):
            extractor.fetch_consulta("e", COD_IBGE, 6, (HOJE, HOJE))
    assert extractor.log.responses_429 == 2


def test_timeout_conta_e_esgotadas_as_tentativas_levanta_erro():
    extractor = _extractor()
    with patch("requests.get", side_effect=requests.Timeout("lento")):
        with pytest.raises(PncpRequestError):
            extractor.fetch_consulta("e", COD_IBGE, 6, (HOJE, HOJE))
    assert extractor.log.timeouts == extractor.max_retries


def test_normaliza_cabecalho_com_colunas_novas_e_link_vazio_vira_nulo():
    row = PncpExtractor.normalize_compra_consulta(_header(7, cnpj="11.222.333/0001-81"))
    assert row["cnpj_orgao"] == CNPJ_PREFEITURA
    assert row["processo"] == "PROC-7"
    assert row["modalidade_id"] == "6"
    assert row["data_abertura_proposta"] == "2026-10-10T09:00:00"
    assert row["valor_total_estimado"] == "1000.5"
    assert row["link_sistema_origem"] is None
    assert row["razao_social_orgao"] == "MUNICIPIO X"
    assert row["nome_unidade_orgao"] == "Secretaria de Saúde"
    assert row["data_atualizacao_global"] == "2026-10-02T10:00:00"
    assert PncpExtractor.normalize_compra_consulta({})["cnpj_orgao"] is None


def test_carga_completa_filtra_pelo_cnpj_da_prefeitura_e_conta_o_descarte_por_esfera_e_poder(tmp_path):
    fake_get, calls = _serve(
        {
            6: [_page([_header(1), _header(2, cnpj=CNPJ_OUTRO_ORGAO, esfera="E", poder="L")])],
            8: [_page([_header(3), _header(4, cnpj=CNPJ_OUTRO_ORGAO, esfera="E", poder="L")])],
        }
    )
    with patch("requests.get", side_effect=fake_get):
        counts = extract_compras_por_municipio(
            CNPJ_PREFEITURA, COD_IBGE, extractor=_extractor(), run_dir=tmp_path, hoje=HOJE
        )

    assert [c["codigoModalidadeContratacao"] for c in calls[: len(MODALIDADES)]] == list(MODALIDADES)
    assert len(MODALIDADES) == 13
    rows = json.loads((tmp_path / "pncp" / "compras.json").read_text())
    assert {r["cnpj_orgao"] for r in rows} == {CNPJ_PREFEITURA}
    assert len(rows) == 2 and counts["reason"] is None
    log = json.loads((tmp_path / "pncp" / "requests.json").read_text())
    assert log["discarded_other_organ"] == {"esfera_E_poder_L": 2}
    assert log["requests"] == 13
    assert not (tmp_path / "pncp" / "itens.json").exists()
    assert not (tmp_path / "pncp" / "itens_resultados.json").exists()


def _run_com_orgao_de_outro_cnpj(tmp_path, orgao_response):
    fake_get, _ = _serve({6: [_page([_header(1, cnpj=CNPJ_OUTRO_ORGAO)])]})

    def roteador(url, params, headers, timeout):
        if "/pncp/v1/orgaos/" in url:
            return orgao_response()
        return fake_get(url, params, headers, timeout)

    with patch("requests.get", side_effect=roteador):
        return extract_compras_por_municipio(
            CNPJ_PREFEITURA, COD_IBGE, extractor=_extractor(), run_dir=tmp_path, hoje=HOJE
        )


def test_so_orgao_de_outro_cnpj_fora_do_cadastro_do_pncp_vira_cnpj_nao_confere_e_nada_e_atribuido(tmp_path):
    counts = _run_com_orgao_de_outro_cnpj(tmp_path, lambda: _response(404))
    assert counts["reason"] == "cnpj_cadastro_nao_confere"
    assert json.loads((tmp_path / "pncp" / "compras.json").read_text()) == []


def test_cnpj_cadastrado_no_pncp_sem_compra_da_prefeitura_vira_sem_publicacao(tmp_path):
    counts = _run_com_orgao_de_outro_cnpj(tmp_path, lambda: _response(200, {"cnpj": CNPJ_PREFEITURA}))
    assert counts["reason"] == "sem_publicacao_no_periodo"


def test_cadastro_de_orgaos_fora_do_ar_deixa_o_cnpj_nao_verificado(tmp_path):
    counts = _run_com_orgao_de_outro_cnpj(tmp_path, lambda: _response(503))
    assert counts["reason"] == "cnpj_nao_verificado"


def test_municipio_sem_publicacao_tem_motivo_proprio(tmp_path):
    with patch("requests.get", return_value=_response(204)):
        counts = extract_compras_por_municipio(
            CNPJ_PREFEITURA, COD_IBGE, extractor=_extractor(), run_dir=tmp_path, hoje=HOJE
        )
    assert counts["reason"] == "sem_publicacao_no_periodo"


@pytest.mark.parametrize(
    ("cnpj", "ibge", "reason"), [("", COD_IBGE, "sem_cnpj"), (CNPJ_PREFEITURA, None, "sem_cod_ibge")]
)
def test_sem_cnpj_ou_sem_cod_ibge_nao_chama_nada(tmp_path, cnpj, ibge, reason):
    with patch("requests.get") as mock_get:
        counts = extract_compras_por_municipio(cnpj, ibge, extractor=_extractor(), run_dir=tmp_path)
    assert counts["reason"] == reason
    mock_get.assert_not_called()


def test_rate_limited_nao_grava_compras_mas_grava_o_log(tmp_path):
    with patch("requests.get", side_effect=[_response(429), _response(429)]):
        with pytest.raises(PncpRateLimited):
            extract_compras_por_municipio(
                CNPJ_PREFEITURA, COD_IBGE, extractor=_extractor(), run_dir=tmp_path, hoje=HOJE
            )
    assert not (tmp_path / "pncp" / "compras.json").exists()
    log = json.loads((tmp_path / "pncp" / "requests.json").read_text())
    assert log["rate_limited"] is True and log["responses_429"] == 2


def test_janela_incremental_parte_da_ultima_carga_menos_2_dias_e_limita_em_365():
    janela, modo = compute_window("incremental", datetime(2026, 11, 20, 8, 0), HOJE)
    assert (janela, modo) == ((date(2026, 11, 18), HOJE), "incremental")
    janela_antiga, _ = compute_window("incremental", datetime(2024, 1, 1), HOJE)
    assert janela_antiga == (date(2025, 11, 26), HOJE)
    assert compute_window("incremental", None, HOJE)[1] == "completo"
    assert compute_window("completo", datetime(2026, 11, 20), HOJE)[0] == (date(2025, 11, 26), HOJE)


def test_recarga_historica_divide_o_periodo_em_janelas_de_ate_365_dias():
    janelas = compute_history_windows(date(2024, 4, 1), HOJE)
    assert janelas[0][0] == date(2024, 4, 1) and janelas[-1][1] == HOJE
    assert all((fim - inicio).days <= 364 for inicio, fim in janelas)
    assert all(b[0] == a[1] + timedelta(days=1) for a, b in zip(janelas, janelas[1:]))


def test_recarga_historica_consulta_cada_janela_e_junta_sem_duplicar(tmp_path):
    fake_get, calls = _serve({6: [_page([_header(1)])]})
    with patch("requests.get", side_effect=fake_get):
        counts = extract_compras_por_municipio(
            CNPJ_PREFEITURA, COD_IBGE, extractor=_extractor(), run_dir=tmp_path, hoje=HOJE, inicio=date(2024, 4, 1)
        )
    assert len({(c["dataInicial"], c["dataFinal"]) for c in calls}) == len(
        compute_history_windows(date(2024, 4, 1), HOJE)
    )
    assert len(json.loads((tmp_path / "pncp" / "compras.json").read_text())) == 1
    assert counts["compras"] == 1


def test_inicio_fora_do_modo_completo_e_ignorado_com_aviso(tmp_path, caplog):
    fake_get, calls = _serve({})
    with patch("requests.get", side_effect=fake_get), caplog.at_level("WARNING"):
        extract_compras_por_municipio(
            CNPJ_PREFEITURA,
            COD_IBGE,
            modo="incremental",
            desde=datetime(2026, 11, 20),
            extractor=_extractor(),
            run_dir=tmp_path,
            hoje=HOJE,
            inicio=date(2024, 1, 1),
        )
    assert "--inicio ignorado" in caplog.text
    assert len({(c["dataInicial"], c["dataFinal"]) for c in calls}) == 1


def test_incremental_usa_o_endpoint_de_atualizacao(tmp_path):
    fake_get, calls = _serve({})
    with patch("requests.get", side_effect=fake_get):
        extract_compras_por_municipio(
            CNPJ_PREFEITURA,
            COD_IBGE,
            modo="incremental",
            desde=datetime(2026, 11, 20),
            extractor=_extractor(),
            run_dir=tmp_path,
            hoje=HOJE,
        )
    assert calls[0]["url"].endswith("v1/contratacoes/atualizacao")
    assert calls[0]["dataInicial"] == "20261118"


def test_mesmo_cabecalho_duas_vezes_e_upsert_sem_duplicar(engine, tmp_path):
    ensure_pncp_tables(engine)
    fake_get, _ = _serve({6: [_page([_header(1), _header(1), _header(2)])]})
    with patch("requests.get", side_effect=fake_get):
        first = extract_compras_por_municipio(
            CNPJ_PREFEITURA, COD_IBGE, db=engine, extractor=_extractor(), run_dir=tmp_path, hoje=HOJE
        )
        second = extract_compras_por_municipio(
            CNPJ_PREFEITURA, COD_IBGE, db=engine, extractor=_extractor(), run_dir=tmp_path, hoje=HOJE
        )
    assert first["compras"] == second["compras"] == 2
    with engine.connect() as conn:
        total = conn.execute(
            text("select count(*) from raw_pncp.compras where cnpj_orgao = :c"),
            {"c": CNPJ_PREFEITURA},
        ).scalar_one()
        itens = conn.execute(
            text("select count(*) from raw_pncp.itens where cnpj_orgao = :c"),
            {"c": CNPJ_PREFEITURA},
        ).scalar_one()
    assert total == 2 and itens == 0


def test_duas_cidades_com_o_mesmo_sequencial_ficam_cada_uma_no_seu_cnpj(engine, tmp_path):
    ensure_pncp_tables(engine)
    cnpj_a, cnpj_b = "77777777000177", "88888888000188"
    for cnpj in (cnpj_a, cnpj_b):
        fake_get, _ = _serve({6: [_page([_header(1, cnpj=cnpj)])]})
        with patch("requests.get", side_effect=fake_get):
            extract_compras_por_municipio(
                cnpj, COD_IBGE, db=engine, extractor=_extractor(), run_dir=tmp_path, hoje=HOJE
            )
    with engine.connect() as conn:
        rows = conn.execute(
            text("select cnpj_orgao, sequencial_compra from raw_pncp.compras where cnpj_orgao in (:a, :b) order by 1"),
            {"a": cnpj_a, "b": cnpj_b},
        ).all()
    assert [(r[0], r[1]) for r in rows] == [(cnpj_a, "1"), (cnpj_b, "1")]


def test_ensure_cria_colunas_novas_e_mantem_itens_e_resultados(engine):
    ensure_pncp_tables(engine)
    with engine.connect() as conn:
        columns = {
            r[0]
            for r in conn.execute(
                text("select column_name from information_schema.columns where table_schema='raw_pncp'")
            )
        }
    assert {"razao_social_orgao", "nome_unidade_orgao", "data_atualizacao_global"} <= columns


def test_read_last_extraction_devolve_a_maior_data_do_orgao_e_none_sem_carga(engine):
    ensure_pncp_tables(engine)
    cnpj = "55555555000155"
    assert read_last_extraction(engine, cnpj) is None
    rows = [
        {**PncpExtractor.normalize_compra_consulta(_header(n, cnpj=cnpj), f"2026-11-0{n}T10:00:00+00:00")}
        for n in (1, 2)
    ]
    load_pncp_compras(engine, rows)
    assert read_last_extraction(engine, cnpj).day == 2


def test_404_nao_e_vazio_e_4xx_nao_repete():
    extractor = _extractor()
    with patch("requests.get", return_value=_response(404)) as mock_get:
        with pytest.raises(PncpRequestError, match="HTTP 404"):
            extractor.fetch_consulta("e", COD_IBGE, 6, (HOJE, HOJE))
    assert mock_get.call_count == 1
    with patch("requests.get", return_value=_response(403)) as mock_get:
        with pytest.raises(PncpRequestError):
            extractor.fetch_consulta("e", COD_IBGE, 6, (HOJE, HOJE))
    assert mock_get.call_count == 1


def test_5xx_repete_mas_nao_dorme_depois_da_ultima_tentativa():
    extractor = PncpExtractor(min_interval_seconds=0, max_retries=3)
    sleeps = []
    with (
        patch.object(pncp_module.time, "sleep", sleeps.append),
        patch("requests.get", return_value=_response(503)),
    ):
        with pytest.raises(PncpRequestError):
            extractor.fetch_consulta("e", COD_IBGE, 6, (HOJE, HOJE))
    assert sleeps == [2, 4]


def test_429_na_ultima_tentativa_pausa_a_rodada_em_vez_de_virar_erro():
    extractor = PncpExtractor(min_interval_seconds=0, max_retries=2)
    with patch("requests.get", side_effect=[_response(500), _response(429)]):
        with pytest.raises(PncpRateLimited):
            extractor.fetch_consulta("e", COD_IBGE, 6, (HOJE, HOJE))


def test_pausa_por_429_e_configuravel_e_o_padrao_e_90s(monkeypatch):
    monkeypatch.delenv("PNCP_RATE_LIMIT_PAUSE_SECONDS", raising=False)
    assert rate_limit_pause_seconds() == 90
    monkeypatch.setenv("PNCP_RATE_LIMIT_PAUSE_SECONDS", "200")
    assert PncpRateLimited().wait_seconds == 200
    monkeypatch.setenv("PNCP_RATE_LIMIT_PAUSE_SECONDS", "abc")
    assert rate_limit_pause_seconds() == 90


def test_pagina_seguinte_vazia_e_resposta_incompleta():
    fake = [_response(200, _page([_header(1)], 2, total=2)), _response(204)]
    with patch("requests.get", side_effect=fake):
        with pytest.raises(PncpRequestError, match="página 2"):
            _extractor().fetch_consulta_todas_paginas("e", COD_IBGE, 6, (HOJE, HOJE))


def test_total_paginas_ausente_com_registros_e_erro():
    page = {"data": [_header(1)], "totalRegistros": 1}
    with patch("requests.get", return_value=_response(200, page)):
        with pytest.raises(PncpRequestError, match="totalPaginas"):
            _extractor().fetch_consulta_todas_paginas("e", COD_IBGE, 6, (HOJE, HOJE))


def test_total_coletado_diferente_de_total_registros_e_erro():
    page = {"data": [_header(1)], "totalPaginas": 1, "totalRegistros": 3}
    with patch("requests.get", return_value=_response(200, page)):
        with pytest.raises(PncpRequestError, match="1 de 3"):
            _extractor().fetch_consulta_todas_paginas("e", COD_IBGE, 6, (HOJE, HOJE))


def test_total_coletado_acima_de_total_registros_e_aceito_com_aviso(caplog):
    page = {"data": [_header(1), _header(2)], "totalPaginas": 1, "totalRegistros": 1}
    with patch("requests.get", return_value=_response(200, page)):
        with caplog.at_level("WARNING"):
            records = _extractor().fetch_consulta_todas_paginas("e", COD_IBGE, 6, (HOJE, HOJE))

    assert len(records) == 2
    assert "acima dos 1 anunciados" in caplog.text


def test_erro_de_requisicao_grava_o_log_com_o_erro_e_nao_grava_compras(tmp_path):
    with patch("requests.get", side_effect=requests.Timeout("lento")):
        with pytest.raises(PncpRequestError):
            extract_compras_por_municipio(
                CNPJ_PREFEITURA, COD_IBGE, extractor=_extractor(), run_dir=tmp_path, hoje=HOJE
            )
    log = json.loads((tmp_path / "pncp" / "requests.json").read_text())
    assert log["timeouts"] == 4 and log["retries"] == 3 and "tentativas falharam" in log["error"]
    assert not (tmp_path / "pncp" / "compras.json").exists()


def test_incremental_com_so_outros_orgaos_e_sem_publicacao_e_nao_cnpj_nao_confere(tmp_path):
    fake_get, _ = _serve({6: [_page([_header(1, cnpj=CNPJ_OUTRO_ORGAO)])]})
    with patch("requests.get", side_effect=fake_get):
        counts = extract_compras_por_municipio(
            CNPJ_PREFEITURA,
            COD_IBGE,
            modo="incremental",
            desde=datetime(2026, 11, 20),
            extractor=_extractor(),
            run_dir=tmp_path,
            hoje=HOJE,
        )
    assert counts["reason"] == "sem_publicacao_no_periodo"


def test_chave_de_descarte_nao_tem_none_e_registro_sem_numero_de_controle_e_contado(tmp_path):
    sem_controle = _header(2)
    sem_controle["numeroControlePNCP"] = None
    sem_esfera = _header(3, cnpj=CNPJ_OUTRO_ORGAO)
    sem_esfera["orgaoEntidade"].update(esferaId=None, poderId=None)
    fake_get, _ = _serve({6: [_page([_header(1), sem_controle, sem_esfera])]})
    with patch("requests.get", side_effect=fake_get):
        extract_compras_por_municipio(CNPJ_PREFEITURA, COD_IBGE, extractor=_extractor(), run_dir=tmp_path, hoje=HOJE)
    log = json.loads((tmp_path / "pncp" / "requests.json").read_text())
    assert log["without_control_number"] == 1
    assert log["discarded_other_organ"] == {"esfera_nao_informada_poder_nao_informado": 1}


def test_cod_ibge_precisa_ter_7_digitos(tmp_path):
    with patch("requests.get") as mock_get:
        counts = extract_compras_por_municipio(CNPJ_PREFEITURA, "33022", extractor=_extractor(), run_dir=tmp_path)
    assert counts["reason"] == "cod_ibge_invalido"
    mock_get.assert_not_called()


def test_janela_usa_a_data_de_brasilia_para_a_ultima_carga():
    # 01:00 UTC de 21/11 ainda é 22:00 de 20/11 em Brasília.
    janela, _ = compute_window("incremental", datetime(2026, 11, 21, 1, 0, tzinfo=timezone.utc), HOJE)
    assert janela[0] == date(2026, 11, 18)


def test_migracao_adiciona_as_colunas_novas_a_uma_tabela_antiga(engine):
    with engine.begin() as conn:
        conn.execute(text("DROP SCHEMA IF EXISTS raw_pncp_antigo CASCADE"))
        conn.execute(text("CREATE SCHEMA raw_pncp_antigo"))
        conn.execute(
            text(
                'CREATE TABLE raw_pncp_antigo.compras ("numero_controle_pncp" TEXT NOT NULL PRIMARY KEY, "objeto_compra" TEXT)'
            )
        )
        conn.execute(text("INSERT INTO raw_pncp_antigo.compras VALUES ('x', 'objeto antigo')"))
    ensure_pncp_tables(engine, schema="raw_pncp_antigo")
    with engine.connect() as conn:
        columns = {
            r[0]
            for r in conn.execute(
                text("select column_name from information_schema.columns where table_schema='raw_pncp_antigo'")
            )
        }
        kept = conn.execute(text("select objeto_compra, razao_social_orgao from raw_pncp_antigo.compras")).one()
        conn.execute(text("DROP SCHEMA raw_pncp_antigo CASCADE"))
    assert {"razao_social_orgao", "nome_unidade_orgao", "data_atualizacao_global"} <= columns
    assert tuple(kept) == ("objeto antigo", None)


def test_read_last_extraction_normaliza_cnpj_compara_como_timestamp_e_ignora_lixo(engine):
    ensure_pncp_tables(engine)
    cnpj = "66666666000166"
    base = PncpExtractor.normalize_compra_consulta(_header(1, cnpj=cnpj))
    load_pncp_compras(
        engine,
        [
            {**base, "numero_controle_pncp": "a", "data_extracao": "2026-11-19"},
            {**base, "numero_controle_pncp": "b", "data_extracao": "2026-11-20T23:00:00-03:00"},
            {**base, "numero_controle_pncp": "c", "data_extracao": "2026-11-21T01:00:00+00:00"},
            {**base, "numero_controle_pncp": "d", "data_extracao": "lixo"},
        ],
    )
    last = read_last_extraction(engine, "66.666.666/0001-66")
    # 21/11 01:00 UTC é anterior a 20/11 23:00 -03 (= 21/11 02:00 UTC): vence o segundo, como instante e não como texto.
    assert last is not None and last.astimezone(timezone.utc).hour == 2
