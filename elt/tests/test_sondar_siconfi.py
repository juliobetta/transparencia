import threading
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


def _concurrent_prober(tmp_path, monkeypatch, status_by_city):
    lock = threading.Lock()
    calls = []

    def fake_get(_url, params=None, **_kwargs):
        with lock:
            calls.append(params["id_ente"])
        return Response(status_by_city.get(params["id_ente"], 200))

    monkeypatch.setattr(probe.requests, "get", fake_get)
    sleeps = []
    return probe.Prober(tmp_path / "log.jsonl", sleep=sleeps.append), calls, sleeps


def test_plano_nao_repete_cidade_mes_e_exige_cidades_suficientes():
    months = probe.closed_months(date(2026, 12, 3), 12)
    plan = probe.plan_city_months(list(range(100, 140)), months, 25)
    assert len(plan) == 25 and len({(c, y, m) for c, y, m in plan}) == 25
    assert len({city for city, _, _ in plan}) == 25
    with pytest.raises(ValueError):
        probe.plan_city_months([1, 2], months, 5)


def test_passo_concorrente_limpo_faz_todas_as_rodadas_com_pausa_de_5s(tmp_path, monkeypatch):
    prober, calls, sleeps = _concurrent_prober(tmp_path, monkeypatch, {})
    plan = probe.plan_city_months(list(range(100, 115)), probe.closed_months(date(2026, 12, 3), 12), 15)
    summary = prober.step_msc_concurrent("2", plan, 3)
    assert sorted(calls) == list(range(100, 115)) and sleeps == [5] * 4 and summary["requests"] == 15


def test_429_no_meio_da_rodada_conclui_a_rodada_e_nao_envia_a_proxima(tmp_path, monkeypatch):
    prober, calls, sleeps = _concurrent_prober(tmp_path, monkeypatch, {101: 429})
    plan = probe.plan_city_months(list(range(100, 115)), probe.closed_months(date(2026, 12, 3), 12), 15)
    with pytest.raises(probe.ProbeStopped, match="429"):
        prober.step_msc_concurrent("2", plan, 3)
    assert set(calls) == {100, 101, 102} and sleeps == []
    assert prober.stop_reason == "HTTP 429"
    with pytest.raises(probe.ProbeStopped):
        prober.get("u")
    assert len(calls) == 3


def test_marcador_de_parada_bloqueia_nova_rodada(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    marker = tmp_path / "data/rodadas" / f"sondagem-siconfi-{date.today():%Y%m%d}.parada"
    marker.parent.mkdir(parents=True)
    marker.write_text("passo 2: HTTP 429\n")
    called = []
    monkeypatch.setattr(probe.requests, "get", lambda *_args, **_kwargs: called.append(1))
    assert probe.main(["x", "--cidades", "1,2", "--passos", "2"]) == 3
    assert called == []
