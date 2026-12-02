import io
import json
import shutil
import time
import zipfile
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path
from types import SimpleNamespace

import pytest
import requests
import yaml
from elt.core.file_lock import LockTimeoutError, file_lock
from elt.extract import emendas_federais
from elt.extract import emendas_federais_lote as lote
from elt.extract.emendas_federais import CACHE_DIR, CONFIG_PATH, download_zip, extract, extract_to_directory, fetch_zip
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


def _agreement(code, location="CIDADE - RJ", published="05/10/2025", convenente="MUNICIPIO DE CIDADE"):
    return {
        "Código da Emenda": code,
        "Localidade do gasto": location,
        "Data Publicação Convênio": published,
        "Convenente": convenente,
        "Objeto Convênio": "Pavimentacao de ruas",
        "Número Convênio": "123456",
        "Valor Convênio": "100,00",
    }


def _partnership(code, city="CIDADE", state="RJ", start="23/07/2025"):
    return {
        "Emenda Parlamentar": code,
        "Código da Parceria": "202500011573",
        "Beneficiário (Ente Recebedor)": "FUNDO MUNICIPAL DE SAUDE",
        "UF": state,
        "Município": city,
        "Objeto": "INCREMENTO DA MEDIA E ALTA COMPLEXIDADE (MAC)",
        "Início Período Execução": start,
        "Valor (R$)": "600000,00",
    }


def build_zip(tmp_path, principal=(), beneficiaries=(), plans=(), agreements=(), partnerships=(), drop=None):
    path = tmp_path / "emendas.zip"
    contents = {
        "principal": _csv("principal", principal, drop),
        "por_favorecido": _csv("por_favorecido", beneficiaries),
        "plano_transferencia_especial": _csv("plano_transferencia_especial", plans),
        "convenios": _csv("convenios", agreements),
        "parcerias": _csv("parcerias", partnerships),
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


def _valid_zip_bytes(content=b"x"):
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as archive:
        archive.writestr("a.csv", content)
    return buffer.getvalue()


def test_zip_is_downloaded_once_per_day_and_reused_by_the_next_portal(tmp_path):
    session = FakeSession([FakeResponse(200, _valid_zip_bytes()), FakeResponse(200, _valid_zip_bytes(b"novo"))])
    cache = tmp_path / "cache"
    first = fetch_zip(cache, today=date(2026, 11, 20), url="https://x.test/z", session=session)
    second = fetch_zip(cache, today=date(2026, 11, 20), url="https://x.test/z", session=session)

    assert first == second
    assert len(session.calls) == 1


def test_zip_from_a_previous_day_and_orphan_partials_are_removed(tmp_path):
    cache = tmp_path / "cache"
    cache.mkdir()
    (cache / "emendas_2026-11-18.zip.123.part").write_bytes(b"resto")
    session = FakeSession(
        [FakeResponse(200, _valid_zip_bytes(b"antigo")), FakeResponse(200, _valid_zip_bytes(b"novo"))]
    )
    fetch_zip(cache, today=date(2026, 11, 19), url="https://x.test/z", session=session)
    current = fetch_zip(cache, today=date(2026, 11, 20), url="https://x.test/z", session=session)

    assert [path.name for path in cache.iterdir() if path.suffix != ".lock"] == [current.name]


def test_truncated_download_is_a_format_change_and_leaves_nothing_in_the_cache(tmp_path):
    cache = tmp_path / "cache"
    truncated = _valid_zip_bytes()[:-10]
    session = FakeSession([FakeResponse(200, truncated)])

    with pytest.raises(Exception) as caught:
        fetch_zip(cache, today=date(2026, 11, 20), url="https://x.test/z", session=session)

    assert classify_error(caught.value) == FORMAT_CHANGED
    assert [path for path in cache.iterdir() if path.suffix != ".lock"] == []


def test_invalid_cached_zip_is_discarded_and_downloaded_again(tmp_path):
    cache = tmp_path / "cache"
    cache.mkdir()
    (cache / "emendas_2026-11-20.zip").write_bytes(b"truncado")
    session = FakeSession([FakeResponse(200, _valid_zip_bytes(b"novo"))])

    path = fetch_zip(cache, today=date(2026, 11, 20), url="https://x.test/z", session=session)

    assert zipfile.is_zipfile(path)
    assert len(session.calls) == 1


def test_cache_dir_is_anchored_at_the_repository_root():
    assert CACHE_DIR.is_absolute()
    assert CACHE_DIR.parts[-3:] == ("data", "cache", "emendas_federais")
    assert (CACHE_DIR.parents[2] / "elt").is_dir()


def test_cached_zip_that_fails_to_open_is_downloaded_once_more(tmp_path, monkeypatch):
    broken = tmp_path / "quebrado.zip"
    broken.write_bytes(b"nao e um zip")
    good = build_zip(tmp_path, beneficiaries=[_beneficiary("202511110001")])
    paths = iter([broken, good])
    monkeypatch.setattr("elt.extract.emendas_federais.fetch_zip", lambda: next(paths))

    result = extract_to_directory("RJ", "Cidade", IBGE)

    assert len(result["por_favorecido"]) == 1
    assert not broken.exists()


def test_zip_that_never_opens_is_a_format_change(tmp_path, monkeypatch):
    broken = tmp_path / "quebrado.zip"
    broken.write_bytes(b"nao e um zip")
    monkeypatch.setattr("elt.extract.emendas_federais.fetch_zip", lambda: broken)

    with pytest.raises(Exception) as caught:
        extract_to_directory("RJ", "Cidade", IBGE)

    assert classify_error(caught.value) == FORMAT_CHANGED


def test_agreements_and_partnerships_are_cut_by_municipality_and_year(tmp_path):
    path = build_zip(
        tmp_path,
        principal=[_principal("202511110001", IBGE)],
        agreements=[
            _agreement("202511110001"),
            _agreement("202511110001", location="OUTRA - RJ"),
            _agreement("202511110001", location="Nacional"),
            _agreement("202511110001", published="05/10/2019"),
        ],
        partnerships=[
            _partnership("202511110001"),
            _partnership("202511110001", city="OUTRA"),
            _partnership("202511110001", state="SP"),
            _partnership("202511110001", start="23/07/2019"),
        ],
    )

    result = extract(path, "RJ", "Cidade", IBGE)

    assert [row["Localidade do gasto"] for row in result["convenios"]] == ["CIDADE - RJ"]
    assert [row["Município"] for row in result["parcerias"]] == ["CIDADE"]
    assert result["convenios"][0]["data_arquivo"] == "2026-11-19"


# --- fonte em lote: uma leitura e um download para qualquer número de cidades ---


def _cities(count):
    return [
        SimpleNamespace(slug=f"cidade{n}-xx", cod_ibge=1000000 + n, cidade_clean=f"CIDADE {n}", uf="RJ")
        for n in range(count)
    ]


def _batch_zip(tmp_path, cities):
    return build_zip(
        tmp_path,
        principal=[_principal(f"2025111100{index:02d}", str(city.cod_ibge)) for index, city in enumerate(cities)],
        beneficiaries=[
            _beneficiary(f"2025111100{index:02d}", city=city.cidade_clean) for index, city in enumerate(cities)
        ],
    )


@pytest.mark.parametrize("city_count", [1, 3, 10])
def test_batch_reads_each_csv_once_and_downloads_once_whatever_the_city_count(tmp_path, monkeypatch, city_count):
    cities = _cities(city_count)
    zip_path = _batch_zip(tmp_path, cities)
    reads: list[str] = []
    downloads: list[Path] = []
    original_scan = emendas_federais._scan_rows

    def counting_scan(archive, dataset, route):
        reads.append(dataset)
        return original_scan(archive, dataset, route)

    def counting_download(destination, **_):
        downloads.append(destination)
        shutil.copy(zip_path, destination)
        return destination

    monkeypatch.setattr(emendas_federais, "_scan_rows", counting_scan)
    monkeypatch.setattr(emendas_federais, "download_zip", counting_download)
    cache = tmp_path / "cache"
    monkeypatch.setattr(lote, "fetch_zip", lambda: fetch_zip(cache, today=date(2026, 11, 20)))

    report = lote.run_batch(cities, loader=lambda slug, run_dir: None, raw_runs_dir=tmp_path / "runs")

    assert sorted(reads) == sorted(SPEC)
    assert len(downloads) == 1
    assert {slug: entry["status"] for slug, entry in report.items()} == {city.slug: "ok" for city in cities}
    assert all(entry["rows"] == 2 for entry in report.values())


def test_batch_city_missing_from_the_source_is_no_data_and_the_others_go_on(tmp_path):
    cities = _cities(3)
    zip_path = _batch_zip(tmp_path, cities[:2])
    loaded: list[str] = []

    report = lote.run_batch(
        cities,
        zip_path=zip_path,
        loader=lambda slug, run_dir: loaded.append(slug),
        raw_runs_dir=tmp_path / "runs",
    )

    assert report[cities[2].slug] == {"status": "no_data", "rows": 0, "error": None}
    assert [report[city.slug]["status"] for city in cities[:2]] == ["ok", "ok"]
    assert sorted(loaded) == sorted(city.slug for city in cities[:2])


def test_batch_run_dir_has_the_same_layout_as_the_per_city_extractor(tmp_path):
    city = _cities(1)[0]
    lote.run_batch(
        [city],
        zip_path=_batch_zip(tmp_path, [city]),
        loader=lambda slug, run_dir: None,
        raw_runs_dir=tmp_path / "runs",
        timestamp="20261120_100000",
    )

    rows_file = (
        tmp_path / "runs" / city.slug / "20261120_100000_emendas_federais" / "emendas_federais_principal" / "rows.json"
    )
    assert json.loads(rows_file.read_text())[0]["Código Município IBGE"] == str(city.cod_ibge)


def test_two_workers_asking_for_the_zip_of_the_day_download_it_only_once(tmp_path, monkeypatch):
    source = _batch_zip(tmp_path, _cities(1))
    downloads: list[int] = []

    def slow_download(destination, **_):
        downloads.append(1)
        time.sleep(0.3)
        shutil.copy(source, destination)
        return destination

    monkeypatch.setattr(emendas_federais, "download_zip", slow_download)
    cache = tmp_path / "cache"
    with ThreadPoolExecutor(max_workers=2) as pool:
        paths = list(pool.map(lambda _: fetch_zip(cache, today=date(2026, 11, 20)), range(2)))

    assert len(downloads) == 1
    assert paths[0] == paths[1] and paths[0].exists()


def test_file_lock_is_released_when_the_holder_fails(tmp_path):
    target = tmp_path / "alvo.zip"
    with pytest.raises(RuntimeError), file_lock(target):
        raise RuntimeError("falhou com a trava")

    with file_lock(target, timeout=1):
        pass


def test_file_lock_times_out_while_another_holder_keeps_it(tmp_path):
    target = tmp_path / "alvo.zip"
    with file_lock(target), pytest.raises(LockTimeoutError):
        # flock é por descritor aberto: uma segunda abertura no mesmo processo disputa a mesma trava.
        with file_lock(target, timeout=0.3):
            pass
