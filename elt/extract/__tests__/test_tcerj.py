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
    def __init__(self, status_code=200, payload=None, content=b""):
        self.status_code = status_code
        self._payload = payload  # None = corpo que não é JSON (o json() levanta ValueError)
        self.content = content

    def json(self):
        if self._payload is None:
            raise ValueError("Expecting value")
        return self._payload

    def raise_for_status(self):
        if self.status_code >= 400:
            raise requests.HTTPError(f"HTTP {self.status_code}")


class FakeSession:
    """Responde o ano inteiro por (endpoint, ano); falhas são consumidas na ordem em que foram enfileiradas."""

    def __init__(self, years, failures=None):
        self.years = years  # (endpoint, ano) -> linhas (ou resposta pronta)
        self.failures = list(failures or [])
        self.calls = []

    def get(self, url, params, headers, timeout):
        endpoint = url.rsplit("/", 1)[-1]
        self.calls.append((endpoint, params["municipio"], params["ano"], dict(params), headers))
        if self.failures:
            failure = self.failures.pop(0)
            if isinstance(failure, Exception):
                raise failure
            return failure
        answer = self.years.get((endpoint, params["ano"]), [])
        return answer if isinstance(answer, FakeResponse) else FakeResponse(payload=answer)


def make_extractor(session):
    return TcerjExtractor(base_url="https://api.test/v1", sleep=lambda _: None, session=session)


def row(entity="ITAPERUNA", number="1"):
    return {"Ente": entity, "NumeroContrato": number}


def test_reads_the_whole_year_in_one_call_with_jsonfull_and_no_pagination_parameters():
    session = FakeSession({("contratos_municipio", 2024): [row(number="1"), row(number="2"), row(number="3")]})

    rows = make_extractor(session).fetch_year("tcerj_contratos", "ITAPERUNA", 2024)

    assert [r["NumeroContrato"] for r in rows] == ["1", "2", "3"]
    assert len(session.calls) == 1
    assert session.calls[0][3] == {"municipio": "ITAPERUNA", "ano": 2024, "jsonfull": "true"}


def test_a_year_with_more_than_a_thousand_rows_still_takes_a_single_call():
    big_year = [row(number=str(n)) for n in range(2500)]
    session = FakeSession({("contratos_municipio", 2023): big_year})

    rows = make_extractor(session).fetch_year("tcerj_contratos", "ITAPERUNA", 2023)

    assert len(rows) == 2500
    assert len(session.calls) == 1


def test_a_row_with_a_null_field_is_kept_whole():
    bad_row = {**row(number="9"), "CNPJCPFContratado": None}
    session = FakeSession({("contratos_municipio", 2024): [row(number="1"), bad_row]})

    rows = make_extractor(session).fetch_year("tcerj_contratos", "ITAPERUNA", 2024)

    assert rows[-1]["CNPJCPFContratado"] is None
    assert len(rows) == 2


def test_accepts_the_list_inside_the_dataset_key_too():
    session = FakeSession({("licitacoes", 2024): {"Licitacoes": [row()], "Count": 1}})

    assert len(make_extractor(session).fetch_year("tcerj_licitacoes", "ITAPERUNA", 2024)) == 1


def test_reads_a_body_with_utf8_bom():
    body = "﻿".encode() + b'[{"Ente": "ITAPERUNA", "NumeroContrato": "7"}]'
    session = FakeSession({("contratos_municipio", 2024): FakeResponse(payload=None, content=body)})

    rows = make_extractor(session).fetch_year("tcerj_contratos", "ITAPERUNA", 2024)

    assert rows == [{"Ente": "ITAPERUNA", "NumeroContrato": "7"}]


def test_a_body_that_is_not_json_is_an_error_not_an_empty_year():
    session = FakeSession({("contratos_municipio", 2024): FakeResponse(payload=None, content=b"<html>erro</html>")})

    with pytest.raises(ValueError):
        make_extractor(session).fetch_year("tcerj_contratos", "ITAPERUNA", 2024)


@pytest.mark.parametrize(
    "body",
    [
        {"detail": "ente inexistente"},
        {"detail": []},
        {},
        {"detail": [{"loc": ["query", "ano"], "msg": "valor inválido"}]},
        # O 422 de "campo nulo" da paginação não acontece mais; se vier, é erro real, sem esconder nada.
        {
            "detail": [
                {"loc": ["response", "Contratos", 93, "CNPJCPFContratado"], "msg": "none is not an allowed value"}
            ]
        },
    ],
)
def test_422_is_a_real_error_and_is_not_retried(body):
    session = FakeSession({}, failures=[FakeResponse(422, body)])

    with pytest.raises(requests.HTTPError):
        make_extractor(session).fetch_year("tcerj_contratos", "ITAPERUNA", 2024)

    assert len(session.calls) == 1


def test_sends_browser_user_agent():
    session = FakeSession({})
    make_extractor(session).fetch_year("tcerj_licitacoes", "ITAPERUNA", 2024)
    assert session.calls[0][4]["User-Agent"].startswith("Mozilla/5.0")


def test_retries_5xx_then_succeeds():
    session = FakeSession(
        {("contratos_municipio", 2024): [row()]}, failures=[FakeResponse(503), requests.Timeout("lento")]
    )
    assert len(make_extractor(session).fetch_year("tcerj_contratos", "ITAPERUNA", 2024)) == 1
    assert len(session.calls) == 3


def test_persistent_failure_is_source_down_and_never_an_empty_year():
    session = FakeSession({}, failures=[FakeResponse(500)] * 4)
    with pytest.raises(Exception) as caught:
        make_extractor(session).fetch_year("tcerj_contratos", "ITAPERUNA", 2024)
    assert classify_error(caught.value) == SOURCE_DOWN


def test_empty_year_is_kept_as_empty_list():
    session = FakeSession({("contratos_municipio", 2024): [row()]})
    result = make_extractor(session).extract("ITAPERUNA", [2024, 2025])
    assert result["tcerj_contratos"] == {2024: [row()], 2025: []}
    assert result["tcerj_licitacoes"] == {2024: [], 2025: []}


def test_years_before_the_minimum_are_not_requested():
    session = FakeSession({("contratos_municipio", 2021): [row()]})
    result = make_extractor(session).extract("ITAPERUNA", [2019, 2020, 2021])
    assert set(result["tcerj_contratos"]) == {2021}
    assert {call[2] for call in session.calls} == {2021}


def test_extract_makes_one_call_per_year_and_dataset():
    session = FakeSession({("contratos_municipio", 2024): [row()]})

    make_extractor(session).extract("ITAPERUNA", [2024, 2025, 2026])

    assert len(session.calls) == 6  # 3 anos x 2 conjuntos


def test_entity_without_any_record_is_not_matched():
    with pytest.raises(SourceEntityError) as caught:
        make_extractor(FakeSession({})).extract("CIDADE INEXISTENTE", [2024])
    assert caught.value.code == ENTITY_NOT_MATCHED
    assert classify_error(caught.value) == ENTITY_NOT_MATCHED


def test_entity_returning_other_entities_is_ambiguous():
    session = FakeSession({("contratos_municipio", 2024): [row("ITAPERUNA"), row("OUTRO ENTE")]})
    with pytest.raises(SourceEntityError) as caught:
        make_extractor(session).extract("ITAPERUNA", [2024])
    assert caught.value.code == ENTITY_AMBIGUOUS


def test_entity_comparison_ignores_case_and_accents():
    session = FakeSession({("contratos_municipio", 2024): [row("Porciúncula")]})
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


def test_non_object_rows_are_a_format_change():
    session = FakeSession({}, failures=[FakeResponse(200, ["inesperado"])])
    with pytest.raises(Exception) as caught:
        make_extractor(session).fetch_year("tcerj_licitacoes", "ITAPERUNA", 2024)
    assert classify_error(caught.value) == FORMAT_CHANGED
