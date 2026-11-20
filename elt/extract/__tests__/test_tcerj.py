import pytest
import requests
from elt.extract.errors import (
    ENTITY_AMBIGUOUS,
    ENTITY_NOT_MATCHED,
    FORMAT_CHANGED,
    SOURCE_DOWN,
    SourceEntityError,
    classify_error,
)
from elt.extract.tcerj import TcerjExtractor, serves_uf


class FakeResponse:
    def __init__(self, status_code=200, payload=None):
        self.status_code = status_code
        self._payload = payload or {}

    def json(self):
        return self._payload

    def raise_for_status(self):
        if self.status_code >= 400:
            raise requests.HTTPError(f"HTTP {self.status_code}")


class FakeSession:
    """Responde por (endpoint, ano, inicio); falhas são consumidas na ordem em que foram enfileiradas."""

    def __init__(self, pages, failures=None):
        self.pages = pages
        self.failures = list(failures or [])
        self.calls = []

    def get(self, url, params, headers, timeout):
        self.calls.append((url.rsplit("/", 1)[-1], params["municipio"], params["ano"], params["inicio"], headers))
        if self.failures:
            failure = self.failures.pop(0)
            if isinstance(failure, Exception):
                raise failure
            return failure
        endpoint = url.rsplit("/", 1)[-1]
        key = "Contratos" if endpoint == "contratos_municipio" else "Licitacoes"
        return FakeResponse(payload={key: self.pages.get((endpoint, params["ano"], params["inicio"]), []), "Count": 0})


def make_extractor(session, page_size=2):
    return TcerjExtractor(base_url="https://api.test/v1", page_size=page_size, sleep=lambda _: None, session=session)


def row(entity="ITAPERUNA", number="1"):
    return {"Ente": entity, "NumeroContrato": number}


def test_paginates_until_a_short_page():
    session = FakeSession(
        {
            ("contratos_municipio", 2024, 0): [row(number="1"), row(number="2")],
            ("contratos_municipio", 2024, 2): [row(number="3")],
        }
    )
    rows = make_extractor(session).fetch_year("tcerj_contratos", "ITAPERUNA", 2024)
    assert [r["NumeroContrato"] for r in rows] == ["1", "2", "3"]
    assert [c[3] for c in session.calls] == [0, 2]


def test_sends_browser_user_agent():
    session = FakeSession({})
    make_extractor(session).fetch_year("tcerj_licitacoes", "ITAPERUNA", 2024)
    assert session.calls[0][4]["User-Agent"].startswith("Mozilla/5.0")


def test_retries_5xx_then_succeeds():
    session = FakeSession(
        {("contratos_municipio", 2024, 0): [row()]}, failures=[FakeResponse(503), requests.Timeout("lento")]
    )
    assert len(make_extractor(session).fetch_year("tcerj_contratos", "ITAPERUNA", 2024)) == 1
    assert len(session.calls) == 3


def test_persistent_failure_is_source_down():
    session = FakeSession({}, failures=[FakeResponse(500)] * 4)
    with pytest.raises(Exception) as caught:
        make_extractor(session).fetch_year("tcerj_contratos", "ITAPERUNA", 2024)
    assert classify_error(caught.value) == SOURCE_DOWN


def test_empty_year_is_kept_as_empty_list():
    session = FakeSession({("contratos_municipio", 2024, 0): [row()]})
    result = make_extractor(session).extract("ITAPERUNA", [2024, 2025])
    assert result["tcerj_contratos"] == {2024: [row()], 2025: []}
    assert result["tcerj_licitacoes"] == {2024: [], 2025: []}


def test_years_before_the_minimum_are_not_requested():
    session = FakeSession({("contratos_municipio", 2021, 0): [row()]})
    result = make_extractor(session).extract("ITAPERUNA", [2019, 2020, 2021])
    assert set(result["tcerj_contratos"]) == {2021}
    assert {call[2] for call in session.calls} == {2021}


def test_entity_without_any_record_is_not_matched():
    with pytest.raises(SourceEntityError) as caught:
        make_extractor(FakeSession({})).extract("CIDADE INEXISTENTE", [2024])
    assert caught.value.code == ENTITY_NOT_MATCHED
    assert classify_error(caught.value) == ENTITY_NOT_MATCHED


def test_entity_returning_other_entities_is_ambiguous():
    session = FakeSession({("contratos_municipio", 2024, 0): [row("ITAPERUNA"), row("OUTRO ENTE")]})
    with pytest.raises(SourceEntityError) as caught:
        make_extractor(session).extract("ITAPERUNA", [2024])
    assert caught.value.code == ENTITY_AMBIGUOUS


def test_entity_comparison_ignores_case_and_accents():
    session = FakeSession({("contratos_municipio", 2024, 0): [row("Porciúncula")]})
    result = make_extractor(session).extract("PORCIUNCULA", [2024])
    assert len(result["tcerj_contratos"][2024]) == 1


def test_serves_only_configured_ufs():
    assert serves_uf("rj")
    assert not serves_uf("MG")


def test_client_error_fails_at_once_without_retry():
    session = FakeSession({}, failures=[FakeResponse(404), FakeResponse(404)])
    with pytest.raises(requests.HTTPError):
        make_extractor(session).fetch_year("tcerj_contratos", "ITAPERUNA", 2024)
    assert len(session.calls) == 1


def test_missing_list_key_is_a_format_change_not_an_empty_year():
    session = FakeSession({}, failures=[FakeResponse(200, {"Count": 0})])
    with pytest.raises(Exception) as caught:
        make_extractor(session).fetch_year("tcerj_contratos", "ITAPERUNA", 2024)
    assert classify_error(caught.value) == FORMAT_CHANGED


def test_non_object_payload_is_a_format_change():
    session = FakeSession({}, failures=[FakeResponse(200, ["inesperado"])])
    with pytest.raises(Exception) as caught:
        make_extractor(session).fetch_year("tcerj_licitacoes", "ITAPERUNA", 2024)
    assert classify_error(caught.value) == FORMAT_CHANGED
