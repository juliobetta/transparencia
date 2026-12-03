from datetime import date

import pytest
import requests

from elt.scripts import sondar_siconfi as probe


class Response:
    def __init__(self, status_code=200, body=None, headers=None):
        self.status_code = status_code
        self.content = b"{}"
        self.headers = {"Content-Type": "application/json", **(headers or {})}
        self._body = body if body is not None else {"items": [], "hasMore": False}

    def json(self):
        return self._body


def _prober(tmp_path, monkeypatch, outcomes):
    queue = list(outcomes)
    calls = []

    def fake_get(url, **_kwargs):
        calls.append(url)
        outcome = queue.pop(0)
        if isinstance(outcome, Exception):
            raise outcome
        return outcome

    monkeypatch.setattr(probe.requests, "get", fake_get)
    sleeps = []
    return probe.Prober(tmp_path / "log.jsonl", sleep=sleeps.append), calls, sleeps


def test_meses_fechados_sao_consecutivos_e_nao_incluem_o_corrente():
    months = probe.closed_months(date(2026, 12, 3), 12)
    assert months[0] == (2025, 12) and months[-1] == (2026, 11) and len(months) == 12
    assert probe.closed_months(date(2027, 1, 5), 2) == [(2026, 11), (2026, 12)]


@pytest.mark.parametrize("status", [429, 403])
def test_bloqueio_para_na_hora_sem_nova_tentativa(tmp_path, monkeypatch, status):
    prober, calls, sleeps = _prober(tmp_path, monkeypatch, [Response(status, headers={"Retry-After": "9"})])
    with pytest.raises(probe.ProbeStopped):
        prober.get("u")
    assert len(calls) == 1 and sleeps == []


def test_queda_de_conexao_para(tmp_path, monkeypatch):
    prober, _, _ = _prober(tmp_path, monkeypatch, [requests.ConnectionError("reset")])
    with pytest.raises(probe.ProbeStopped, match="000"):
        prober.get("u")


def test_dois_timeouts_seguidos_param_mas_um_isolado_nao(tmp_path, monkeypatch):
    prober, _, _ = _prober(tmp_path, monkeypatch, [requests.Timeout(), Response(), requests.Timeout()])
    assert prober.get("u")["status"] == "timeout"
    prober.get("u")
    assert prober.get("u")["status"] == "timeout"
    prober2, _, _ = _prober(tmp_path, monkeypatch, [requests.Timeout(), requests.Timeout()])
    prober2.get("u")
    with pytest.raises(probe.ProbeStopped, match="timeouts"):
        prober2.get("u")


def test_5xx_isolado_repete_uma_vez_apos_30s_e_o_segundo_para(tmp_path, monkeypatch):
    prober, calls, sleeps = _prober(tmp_path, monkeypatch, [Response(503), Response(200)])
    assert prober.get("u")["status"] == 200 and sleeps == [30] and len(calls) == 2
    prober2, _, _ = _prober(tmp_path, monkeypatch, [Response(500), Response(502)])
    with pytest.raises(probe.ProbeStopped, match="2º"):
        prober2.get("u")


def test_passo_1_faz_12_pedidos_com_pausa_de_2s_e_resume_o_custo(tmp_path, monkeypatch):
    items = {"items": [{"a": 1}] * 3, "hasMore": False}
    prober, calls, sleeps = _prober(tmp_path, monkeypatch, [Response(body=items) for _ in range(12)])
    summary = prober.step_msc_serial(3300100, probe.closed_months(date(2026, 12, 3), 12))
    assert len(calls) == 12 and sleeps == [2] * 11
    assert summary["rows"] == 36 and summary["requests"] == 12
