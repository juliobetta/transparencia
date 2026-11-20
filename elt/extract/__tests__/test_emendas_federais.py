import io
import zipfile
from datetime import date

import pytest
import requests
import yaml
from elt.extract.emendas_federais import CONFIG_PATH, download_zip, extract, fetch_zip
from elt.extract.errors import (
    ENTITY_NOT_MATCHED,
    FORMAT_CHANGED,
    SOURCE_DOWN,
    SourceEntityError,
    classify_error,
)

SPEC = yaml.safe_load(CONFIG_PATH.read_text(encoding="utf-8"))["arquivos"]
IBGE = "1111111"


def _csv(dataset, rows, drop=None):
    columns = [c for c in SPEC[dataset]["colunas"] if c != drop]
    lines = [";".join(f'"{c}"' for c in columns)]
    lines += [";".join(f'"{row.get(c, "")}"' for c in columns) for row in rows]
    return "\r\n".join(lines).encode("latin1")


def _principal(code, ibge, year="2025", empenhado="100,00", pago="50,00"):
    return {
        "Código da Emenda": code,
        "Ano da Emenda": year,
        "Tipo de Emenda": "Emenda Individual - Transferências Especiais",
        "Código Município IBGE": ibge,
        "Município": "CIDADE",
        "Valor Empenhado": empenhado,
        "Valor Pago": pago,
    }


def _beneficiary(code, city="CIDADE", state="RJ", kind="Pessoa Jurídica", month="202503", value="10,00"):
    return {
        "Código da Emenda": code,
        "Ano/Mês": month,
        "Favorecido": "FUNDO MUNICIPAL DE SAÚDE",
        "Natureza Jurídica": "Fundo Público da Administração Direta Municipal",
        "Tipo Favorecido": kind,
        "UF Favorecido": state,
        "Município Favorecido": city,
        "Valor Recebido": value,
    }


def _plan(code, city="CIDADE", state="RJ"):
    return {"Emenda Parlamentar": code, "Beneficiário": city, "UF do Beneficiário": state, "Valor": "10,00"}


def build_zip(tmp_path, principal=(), beneficiaries=(), plans=(), drop=None):
    path = tmp_path / "emendas.zip"
    contents = {
        "principal": _csv("principal", principal, drop),
        "por_favorecido": _csv("por_favorecido", beneficiaries),
        "plano_transferencia_especial": _csv("plano_transferencia_especial", plans),
    }
    with zipfile.ZipFile(path, "w") as archive:
        for dataset, content in contents.items():
            archive.writestr(zipfile.ZipInfo(SPEC[dataset]["nome"], date_time=(2026, 11, 19, 13, 0, 0)), content)
    return path


def test_keeps_the_municipality_rows_and_filters_payments_by_payment_year(tmp_path):
    path = build_zip(
        tmp_path,
        principal=[
            _principal("202511110001", IBGE),
            _principal("202511110002", "2222222"),
            _principal("201911110003", IBGE, year="2019"),
        ],
        beneficiaries=[
            _beneficiary("202511110001"),
            _beneficiary("202511110001", city="OUTRA"),
            _beneficiary("202511110001", state="SP"),
            _beneficiary("202011110001", month="202012"),
        ],
        plans=[_plan("202511110001"), _plan("202511110001", city="OUTRA")],
    )

    result = extract(path, "RJ", "Cidade", IBGE)

    # O principal não é filtrado pelo ano da emenda: emenda antiga paga no período precisa chegar ao mart.
    assert [row["Código da Emenda"] for row in result["principal"]] == ["202511110001", "201911110003"]
    assert len(result["por_favorecido"]) == 1
    assert len(result["plano_transferencia_especial"]) == 1
    assert result["data_arquivo"] == "2026-11-19"


def test_individual_beneficiaries_stay_out_and_are_counted(tmp_path):
    path = build_zip(
        tmp_path,
        beneficiaries=[_beneficiary("202511110001"), _beneficiary("202511110001", kind="Pessoa Fisica")],
    )

    result = extract(path, "RJ", "Cidade", IBGE)

    assert [row["Tipo Favorecido"] for row in result["por_favorecido"]] == ["Pessoa Jurídica"]
    assert result["favorecidos_fora_do_raw"] == 1


def test_multiple_municipality_total_is_never_taken_from_the_main_file(tmp_path):
    path = build_zip(
        tmp_path,
        principal=[_principal("202511110001", "")],
        beneficiaries=[_beneficiary("202511110001", value="396000,00")],
    )

    result = extract(path, "RJ", "Cidade", IBGE)

    assert result["principal"] == []
    assert result["por_favorecido"][0]["Valor Recebido"] == "396000,00"


def test_name_comparison_ignores_case_and_accents(tmp_path):
    path = build_zip(tmp_path, beneficiaries=[_beneficiary("202511110001", city="são joão")])

    assert len(extract(path, "rj", "SAO JOAO", IBGE)["por_favorecido"]) == 1


def test_city_without_any_row_is_not_matched(tmp_path):
    path = build_zip(tmp_path, principal=[_principal("202511110002", "2222222")])

    with pytest.raises(SourceEntityError) as caught:
        extract(path, "RJ", "Cidade", IBGE)

    assert classify_error(caught.value) == ENTITY_NOT_MATCHED


def test_missing_column_is_a_format_change(tmp_path):
    path = build_zip(tmp_path, principal=[_principal("202511110001", IBGE)], drop="Valor Pago")

    with pytest.raises(Exception) as caught:
        extract(path, "RJ", "Cidade", IBGE)

    assert classify_error(caught.value) == FORMAT_CHANGED


def test_missing_file_is_a_format_change(tmp_path):
    path = tmp_path / "vazio.zip"
    with zipfile.ZipFile(path, "w") as archive:
        archive.writestr("outro.csv", b"")

    with pytest.raises(Exception) as caught:
        extract(path, "RJ", "Cidade", IBGE)

    assert classify_error(caught.value) == FORMAT_CHANGED


class FakeResponse:
    def __init__(self, status_code=200, content=b""):
        self.status_code = status_code
        self._content = content

    def iter_content(self, size):
        yield io.BytesIO(self._content).read()

    def raise_for_status(self):
        if self.status_code >= 400:
            raise requests.HTTPError(f"HTTP {self.status_code}")


class FakeSession:
    def __init__(self, responses):
        self.responses = list(responses)
        self.calls = []

    def get(self, url, headers, timeout, stream):
        self.calls.append(headers)
        return self.responses.pop(0)


def test_download_sends_browser_user_agent_and_retries_5xx(tmp_path):
    session = FakeSession([FakeResponse(503), FakeResponse(200, b"zip")])

    path = download_zip(tmp_path / "z.zip", url="https://x.test/z", sleep=lambda _: None, session=session)

    assert path.read_bytes() == b"zip"
    assert all(headers["User-Agent"].startswith("Mozilla/5.0") for headers in session.calls)


def test_persistent_5xx_is_source_down(tmp_path):
    session = FakeSession([FakeResponse(503)] * 4)

    with pytest.raises(Exception) as caught:
        download_zip(tmp_path / "z.zip", url="https://x.test/z", sleep=lambda _: None, session=session)

    assert classify_error(caught.value) == SOURCE_DOWN


def test_client_error_fails_at_once_without_retry(tmp_path):
    session = FakeSession([FakeResponse(404), FakeResponse(200, b"zip")])

    with pytest.raises(requests.HTTPError):
        download_zip(tmp_path / "z.zip", url="https://x.test/z", sleep=lambda _: None, session=session)

    assert len(session.calls) == 1


def test_free_text_codes_and_years_do_not_break_the_filter_and_are_counted(tmp_path):
    path = build_zip(
        tmp_path,
        principal=[{**_principal("Sem informação", IBGE), "Ano da Emenda": "S/I"}, _principal("202511110001", IBGE)],
        beneficiaries=[_beneficiary("Sem informação"), _beneficiary("202511110001", month="S/I")],
        plans=[_plan("Sem informação")],
    )

    result = extract(path, "RJ", "Cidade", IBGE)

    assert [row["Código da Emenda"] for row in result["principal"]] == ["Sem informação", "202511110001"]
    assert [row["Código da Emenda"] for row in result["por_favorecido"]] == ["Sem informação"]
    assert result["linhas_sem_codigo_de_emenda"] == 2


def test_zip_is_downloaded_once_per_day_and_reused_by_the_next_portal(tmp_path):
    session = FakeSession([FakeResponse(200, b"zip"), FakeResponse(200, b"zip-novo")])
    cache = tmp_path / "cache"
    first = fetch_zip(cache, today=date(2026, 11, 20), url="https://x.test/z", session=session)
    second = fetch_zip(cache, today=date(2026, 11, 20), url="https://x.test/z", session=session)

    assert first == second
    assert len(session.calls) == 1


def test_zip_from_a_previous_day_is_replaced(tmp_path):
    session = FakeSession([FakeResponse(200, b"antigo"), FakeResponse(200, b"novo")])
    cache = tmp_path / "cache"
    fetch_zip(cache, today=date(2026, 11, 19), url="https://x.test/z", session=session)
    current = fetch_zip(cache, today=date(2026, 11, 20), url="https://x.test/z", session=session)

    assert [path.name for path in cache.iterdir()] == [current.name]
    assert current.read_bytes() == b"novo"
