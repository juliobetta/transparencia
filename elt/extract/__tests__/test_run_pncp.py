"""extract/run.py: bloco do PNCP (cabeçalho por município) e o contrato de `pncp/requests.json` com o runner."""

import json
import sys
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import pytest
from elt.extract import pncp as pncp_module
from elt.extract import run as extract_run
from elt.scripts import run_national_sources as rns


def _response(status):
    resp = MagicMock()
    resp.status_code = status
    return resp


@pytest.fixture
def harness(monkeypatch, tmp_path):
    monkeypatch.chdir(tmp_path)
    monkeypatch.setattr(pncp_module.time, "sleep", lambda _seconds: None)
    monkeypatch.setenv("PNCP_CONSULTA_MIN_INTERVAL_SECONDS", "0")
    monkeypatch.delenv("PNCP_RATE_LIMIT_PAUSE_SECONDS", raising=False)

    def run(cod_ibge=3300000, cnpj="11.222.333/0001-81", extra_args=()):
        portal = SimpleNamespace(
            slug="portal_a",
            uf="UF",
            cidade_clean="CIDADE",
            provider="fiorilli",
            cod_ibge=cod_ibge,
            ano_inicial=2024,
            base_host="",
            empresa_padrao=1,
            cnpj_prefeitura=cnpj,
            has_municipal_provider=False,
            orgaos_csv_path="missing.csv",
            load_orgaos=lambda: {},
        )
        monkeypatch.setattr(extract_run.PortalConfig, "load", lambda slug: portal)
        monkeypatch.setattr(sys, "argv", ["run", "--portal", "portal_a", "--only", "pncp", *extra_args])
        extract_run.main()
        return list((tmp_path / "data/raw_runs/portal_a").iterdir())[0]

    return run


def test_sem_cod_ibge_nao_chama_a_rede_e_deixa_o_motivo_no_log(harness):
    with patch("requests.get") as mock_get:
        run_dir = harness(cod_ibge=None)

    mock_get.assert_not_called()
    assert rns.read_requests_log(run_dir)["reason"] == "sem_cod_ibge"


def test_429_duplo_vira_pausa_ponta_a_ponta_com_retry_after_de_90s_e_nenhuma_compra_gravada(harness):
    with patch("requests.get", side_effect=[_response(429), _response(429)]):
        run_dir = harness()

    log = rns.read_requests_log(run_dir)
    assert log["rate_limited"] is True
    assert log["retry_after_seconds"] == 90
    assert log["responses_429"] == 2
    assert not (run_dir / "pncp" / "compras.json").exists()
    assert not (run_dir / "failed_requests.csv").exists()


def test_erro_de_requisicao_deixa_o_erro_no_log_e_o_runner_marca_a_cidade_como_failed(harness, tmp_path):
    with patch("requests.get", return_value=_response(404)):
        run_dir = harness()

    log = rns.read_requests_log(run_dir)
    assert "HTTP 404" in log["error"]
    assert (run_dir / "failed_requests.csv").exists()


def test_years_avisa_que_nao_vale_para_o_pncp(harness, caplog):
    with patch("requests.get", return_value=_response(204)):
        harness(extra_args=("--years", "2024"))

    assert any("--years não vale para o PNCP" in record.message for record in caplog.records)


def test_cnpj_do_cadastro_e_normalizado_para_digitos(harness):
    with patch("requests.get", return_value=_response(204)) as mock_get:
        run_dir = harness(cnpj="11.222.333/0001-81")

    assert mock_get.call_count == 13
    assert json.loads((run_dir / "pncp" / "compras.json").read_text()) == []
