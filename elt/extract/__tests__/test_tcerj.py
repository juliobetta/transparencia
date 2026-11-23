import pytest
import requests
from elt.extract.errors import (
    ENTITY_AMBIGUOUS,
    ENTITY_NOT_MATCHED,
    FORMAT_CHANGED,
    SOURCE_DOWN,
    SourceEntityError,
    SourceFormatError,
    classify_error,
)
from elt.extract.tcerj import ResponseRowsRejected, TcerjExtractor, serves_uf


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


# --- 422 de validação da resposta: a API recusa a página por um registro com campo nulo ---


class FullYearFakeResponse(FakeResponse):
    def __init__(self, status_code=200, payload=None, content=b""):
        super().__init__(status_code, payload)
        self._payload = payload  # None = corpo que não é JSON (o json() levanta ValueError)
        self.content = content

    def json(self):
        if self._payload is None:
            raise ValueError("Unexpected UTF-8 BOM")
        return self._payload


def rejection_body(position=93, field="CNPJCPFContratado", list_key="Contratos"):
    return {
        "detail": [
            {
                "loc": ["response", list_key, position, field],
                "msg": "none is not an allowed value",
                "type": "type_error.none.not_allowed",
            }
        ]
    }


class RejectingApi:
    """Páginas ok ou 422 por (inicio); o pedido `jsonfull` devolve o ano inteiro."""

    def __init__(self, paginated, full, jsonfull_response=None):
        self.paginated = paginated  # inicio -> FakeResponse
        self.full = full
        self.jsonfull_response = jsonfull_response
        self.calls = []

    def get(self, url, params, headers, timeout):
        self.calls.append(dict(params))
        if params.get("jsonfull"):
            return self.jsonfull_response or FullYearFakeResponse(payload=self.full)
        return self.paginated[params["inicio"]]


def rows_of(*numbers, entity="ITAOCARA"):
    return [row(entity, n) for n in numbers]


def test_pagina_recusada_pela_api_le_o_ano_inteiro_com_jsonfull_e_registra_o_fallback():
    api = RejectingApi({0: FakeResponse(422, rejection_body())}, full=rows_of("1", "2", "3"), jsonfull_response=None)
    extractor = make_extractor(api, page_size=1000)

    rows = extractor.fetch_year("tcerj_contratos", "ITAOCARA", 2024)

    assert [r["NumeroContrato"] for r in rows] == ["1", "2", "3"]
    assert extractor.full_year_fallbacks == [("tcerj_contratos", "ITAOCARA", 2024)]
    assert api.calls[-1] == {"municipio": "ITAOCARA", "ano": 2024, "jsonfull": "true"}
    assert len(api.calls) == 2  # a paginada (sem repetir o 4xx) e o ano inteiro


def test_recusa_na_segunda_pagina_descarta_o_parcial_e_usa_so_o_ano_inteiro():
    api = RejectingApi(
        {
            0: FakeResponse(payload={"Contratos": rows_of("a", "b"), "Count": 2}),
            2: FakeResponse(422, rejection_body(position=1)),
        },
        full=rows_of("a", "b", "c", "d"),
    )

    rows = make_extractor(api, page_size=2).fetch_year("tcerj_contratos", "ITAOCARA", 2024)

    assert [r["NumeroContrato"] for r in rows] == ["a", "b", "c", "d"]  # sem repetir a e b


def test_o_registro_com_campo_nulo_chega_inteiro_pelo_ano_inteiro():
    ruim = {**row("ITAOCARA", "9"), "CNPJCPFContratado": None}
    api = RejectingApi({0: FakeResponse(422, rejection_body())}, full=[row("ITAOCARA", "1"), ruim])

    rows = make_extractor(api, page_size=1000).fetch_year("tcerj_contratos", "ITAOCARA", 2024)

    assert rows[-1]["CNPJCPFContratado"] is None and len(rows) == 2


def test_ano_sem_recusa_nao_usa_jsonfull():
    api = RejectingApi({0: FakeResponse(payload={"Contratos": rows_of("1"), "Count": 1})}, full=[])
    extractor = make_extractor(api, page_size=1000)

    extractor.fetch_year("tcerj_contratos", "ITAOCARA", 2024)

    assert len(api.calls) == 1 and extractor.full_year_fallbacks == []


@pytest.mark.parametrize(
    "corpo",
    [
        {"detail": "ente inexistente"},
        {"detail": []},
        {},
        {"detail": [{"loc": ["query", "ano"], "msg": "valor inválido"}]},
        {
            "detail": [
                {"loc": ["response", "Contratos", 1, "CNPJCPFContratado"], "msg": "x"},
                {"loc": ["query", "ano"], "msg": "valor inválido"},
            ]
        },
    ],
)
def test_422_que_nao_e_de_validacao_da_resposta_continua_sendo_erro_real_e_nao_cai_no_jsonfull(corpo):
    api = RejectingApi({0: FakeResponse(422, corpo)}, full=rows_of("1"))

    with pytest.raises(requests.HTTPError):
        make_extractor(api, page_size=1000).fetch_year("tcerj_contratos", "ITAOCARA", 2024)

    assert len(api.calls) == 1


def test_erro_no_proprio_jsonfull_nao_e_escondido():
    api = RejectingApi(
        {0: FakeResponse(422, rejection_body())}, full=[], jsonfull_response=FakeResponse(422, rejection_body())
    )

    with pytest.raises(ResponseRowsRejected):
        make_extractor(api, page_size=1000).fetch_year("tcerj_contratos", "ITAOCARA", 2024)


def test_jsonfull_com_formato_inesperado_falha_em_vez_de_virar_ano_vazio():
    api = RejectingApi(
        {0: FakeResponse(422, rejection_body())}, full=[], jsonfull_response=FullYearFakeResponse(payload={"x": 1})
    )

    with pytest.raises(SourceFormatError):
        make_extractor(api, page_size=1000).fetch_year("tcerj_contratos", "ITAOCARA", 2024)


def test_jsonfull_aceita_a_lista_dentro_da_chave_do_conjunto():
    api = RejectingApi(
        {0: FakeResponse(422, rejection_body())},
        full=[],
        jsonfull_response=FullYearFakeResponse(payload={"Contratos": rows_of("1")}),
    )

    rows = make_extractor(api, page_size=1000).fetch_year("tcerj_contratos", "ITAOCARA", 2024)

    assert len(rows) == 1


def test_jsonfull_com_bom_utf8_e_lido():
    corpo = "﻿".encode() + b'[{"Ente": "ITAOCARA", "NumeroContrato": "7"}]'
    api = RejectingApi(
        {0: FakeResponse(422, rejection_body())},
        full=[],
        jsonfull_response=FullYearFakeResponse(payload=None, content=corpo),
    )

    rows = make_extractor(api, page_size=1000).fetch_year("tcerj_contratos", "ITAOCARA", 2024)

    assert rows == [{"Ente": "ITAOCARA", "NumeroContrato": "7"}]


def test_corpo_que_nao_e_json_continua_sendo_erro():
    api = RejectingApi(
        {0: FakeResponse(payload={"Contratos": [], "Count": 0})},
        full=[],
    )
    api.paginated[0] = FullYearFakeResponse(payload=None, content=b"<html>erro</html>")

    with pytest.raises(ValueError):
        make_extractor(api, page_size=1000).fetch_year("tcerj_contratos", "ITAOCARA", 2024)


def test_extract_com_ano_recusado_confere_o_ente_do_ano_inteiro(monkeypatch):
    monkeypatch.setattr(
        "elt.extract.tcerj.load_config", lambda: {"ano_minimo": 2024, "base_url": "https://api.test/v1"}
    )

    class Api(RejectingApi):
        def get(self, url, params, headers, timeout):
            if url.endswith("/licitacoes"):
                return FakeResponse(payload={"Licitacoes": rows_of("L1"), "Count": 1})
            return super().get(url, params, headers, timeout)

    api = Api({0: FakeResponse(422, rejection_body())}, full=rows_of("1", "2"))
    extractor = make_extractor(api, page_size=1000)

    result = extractor.extract("ITAOCARA", [2024])

    assert len(result["tcerj_contratos"][2024]) == 2
    assert extractor.full_year_fallbacks == [("tcerj_contratos", "ITAOCARA", 2024)]
