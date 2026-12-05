from datetime import datetime, timedelta, timezone

import pytest

from elt.extract import siconfi_msc
from elt.extract.siconfi_msc import RetryAfterExceededError, SiconfiApiClient, parse_retry_after
from elt.extract.siconfi_rgf import SiconfiRgfExtractor


class FakeResponse:
    def __init__(self, status_code: int, headers: dict[str, str] | None = None, body: dict | None = None):
        self.status_code = status_code
        self.headers = headers or {}
        self._body = body if body is not None else {"items": [], "hasMore": False}

    def raise_for_status(self) -> None:
        pass

    def json(self) -> dict:
        return self._body


class FakeSession:
    def __init__(self, responses: list[FakeResponse]):
        self.responses = list(responses)
        self.calls = 0

    def get(self, *_args, **_kwargs) -> FakeResponse:
        self.calls += 1
        return self.responses.pop(0)


@pytest.fixture
def sleeps(monkeypatch) -> list[float]:
    waited: list[float] = []
    monkeypatch.setattr(siconfi_msc.time, "sleep", waited.append)
    return waited


def _client() -> SiconfiApiClient:
    return SiconfiApiClient(min_interval_seconds=0)


def test_retry_after_em_segundos_vira_espera_exata_e_uma_nova_tentativa(sleeps):
    session = FakeSession([FakeResponse(429, {"Retry-After": "7"}), FakeResponse(200)])
    client = _client()

    assert client._get_json({}, "teste", session=session) == {"items": [], "hasMore": False}

    assert sleeps == [7]
    assert session.calls == 2
    assert client.last_retry_after_seconds == 7


def test_retry_after_em_data_http_espera_o_que_falta():
    now = datetime.now(timezone.utc)
    assert (
        parse_retry_after("Wed, 21 Oct 2015 07:28:00 GMT", now=datetime(2015, 10, 21, 7, 27, 30, tzinfo=timezone.utc))
        == 30
    )
    assert parse_retry_after((now + timedelta(seconds=-5)).strftime("%a, %d %b %Y %H:%M:%S GMT"), now=now) == 0
    assert parse_retry_after("amanhã") is None
    assert parse_retry_after(None) is None


def test_retry_after_acima_do_teto_levanta_para_a_rodada_pausar(sleeps):
    session = FakeSession([FakeResponse(429, {"Retry-After": str(siconfi_msc.MAX_RETRY_AFTER_SECONDS + 1)})])

    with pytest.raises(RetryAfterExceededError) as erro:
        _client()._get_json({}, "teste", session=session)

    assert erro.value.retry_after_seconds == siconfi_msc.MAX_RETRY_AFTER_SECONDS + 1
    assert "retry_after=121s" in str(erro.value)
    assert sleeps == [] and session.calls == 1


def test_429_sem_retry_after_mantem_o_recuo_fixo(sleeps):
    session = FakeSession([FakeResponse(429), FakeResponse(200)])

    _client()._get_json({}, "teste", session=session)

    assert sleeps == [2.0]


def _extrator_com_entregas(monkeypatch, entregas, falhar_em=()):
    extrator = SiconfiRgfExtractor(min_interval_seconds=0)
    baixados: list[tuple[str, int]] = []
    monkeypatch.setattr(extrator, "entregas_rgf", lambda *_a, **_k: entregas)

    def extract_periodo(_ibge, ano, periodicidade, periodo, **_kwargs):
        if (periodicidade, periodo) in falhar_em:
            raise RuntimeError("fora do ar")
        baixados.append((periodicidade, periodo))
        return [
            {
                "ano": ano,
                "cod_ibge": 1,
                "periodicidade": periodicidade,
                "periodo": periodo,
                "anexo": "a",
                "cod_conta": "c",
                "coluna": "Valor",
                "rotulo": "r",
            }
        ]

    monkeypatch.setattr(extrator, "extract_periodo", extract_periodo)
    return extrator, baixados


ENTREGAS = [("RGF", "Q", 1), ("RGF", "Q", 2)]


def test_delta_sem_novidade_so_consulta_o_extrato_e_nao_devolve_linhas(monkeypatch):
    extrator, baixados = _extrator_com_entregas(monkeypatch, ENTREGAS)

    rows = extrator.extract_ano(1, 2026, periodos_carregados=frozenset({("Q", 1), ("Q", 2)}))

    assert rows == [] and baixados == []


def test_delta_com_periodo_novo_baixa_so_o_ausente(monkeypatch):
    extrator, baixados = _extrator_com_entregas(monkeypatch, ENTREGAS)

    rows = extrator.extract_ano(1, 2026, periodos_carregados=frozenset({("Q", 1)}))

    assert baixados == [("Q", 2)]
    assert [row["periodo"] for row in rows] == [2]


def test_sem_delta_baixa_todos_os_periodos_entregues(monkeypatch):
    extrator, baixados = _extrator_com_entregas(monkeypatch, ENTREGAS)

    extrator.extract_ano(1, 2026)

    assert baixados == [("Q", 1), ("Q", 2)]


def test_delta_com_falha_em_um_periodo_nao_devolve_carga_parcial(monkeypatch):
    extrator, _ = _extrator_com_entregas(monkeypatch, ENTREGAS, falhar_em={("Q", 2)})

    with pytest.raises(RuntimeError, match="falha nos períodos Q2"):
        extrator.extract_ano(1, 2026, periodos_carregados=frozenset())
