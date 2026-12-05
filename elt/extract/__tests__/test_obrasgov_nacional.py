import json
from datetime import date
from typing import Any

import pytest
from elt.extract import obrasgov_lote
from elt.extract.obrasgov_nacional import PAGE_SIZE, scan_national

TODAY = date(2026, 12, 2)
PAGES_PER_ENDPOINT = 3
ENDPOINTS = (
    "geometria",
    "projeto-investimento",
    "execucao-fisica",
    "historico-situacao-cancelada-paralisada",
    "empenho",
)


class FakeExtractor:
    """API nacional falsa: `PAGES_PER_ENDPOINT` páginas por endpoint; cada cidade tem um projeto numa página."""

    def __init__(self, city_count: int, fail_at: tuple[str, int] | None = None) -> None:
        self.city_count = city_count
        self.fail_at = fail_at
        self.requests: list[tuple[str, int]] = []

    def _items(self, endpoint: str, page: int) -> list[dict[str, Any]]:
        # Projeto `P<n>` pertence ao município 100000<n>; ele aparece na página `1 + n % 3` de cada endpoint.
        # Projetos de município fora do cadastro (`X<n>`) enchem as páginas e têm de ser descartados.
        items: list[dict[str, Any]] = []
        for n in range(self.city_count + 2):
            if 1 + n % PAGES_PER_ENDPOINT != page:
                continue
            pid, ibge = (f"P{n}", 1000000 + n) if n < self.city_count else (f"X{n}", 9000000 + n)
            if endpoint == "geometria":
                items.append({"id_projeto_investimento": pid, "id_geometria": f"g{n}", "cod_ibge": ibge})
            elif endpoint == "projeto-investimento":
                items.append({"id_projeto_investimento": pid, "desc_nome": f"Obra {n}", "situacao": "Em execução"})
            elif endpoint == "execucao-fisica":
                items.append(
                    {"id_projeto_investimento": pid, "id_execucao_fisica": f"e{n}", "percentual_execucao_fisica": 10.5}
                )
            elif endpoint == "empenho":
                items.append({"id_projeto_investimento": pid, "nr_empenho": f"2026NE{n}", "valor_empenho": 100.5})
            else:
                items.append({"id_projeto_investimento": pid, "id_historico_situacao_investimento": f"h{n}"})
        return items

    def fetch_page(self, endpoint: str, page: int, page_size: int, session=None):
        assert page_size == PAGE_SIZE
        if self.fail_at == (endpoint, page):
            self.fail_at = None
            raise RuntimeError("API caiu")
        self.requests.append((endpoint, page))
        return {"data": self._items(endpoint, page), "total_pages": PAGES_PER_ENDPOINT}


def _cities(count: int) -> dict[str, str]:
    return {str(1000000 + n): f"cidade{n}-xx" for n in range(count)}


@pytest.mark.parametrize("city_count", [1, 3, 10])
def test_national_scan_reads_each_page_once_whatever_the_city_count(tmp_path, city_count):
    extractor = FakeExtractor(city_count)

    rows = scan_national(_cities(city_count), extractor=extractor, state_root=tmp_path, today=TODAY)

    assert sorted(extractor.requests) == sorted((e, p) for e in ENDPOINTS for p in range(1, PAGES_PER_ENDPOINT + 1))
    assert rows is not None
    assert all(len(city["projetos"]) == 1 for city in rows.values())
    assert sorted(rows) == sorted(_cities(city_count).values())


def test_national_scan_keeps_only_the_cadastro_cities_and_their_projects(tmp_path):
    rows = scan_national(_cities(2), extractor=FakeExtractor(2), state_root=tmp_path, today=TODAY)

    assert rows is not None
    flat = [row for city in rows.values() for table in city.values() for row in table]
    assert {row["id_projeto_investimento"] for row in flat} == {"P0", "P1"}
    assert rows["cidade0-xx"]["empenhos"][0]["valor_empenho"] == "100.5"
    assert rows["cidade0-xx"]["execucoes_fisicas"][0]["percentual_execucao_fisica"] == "10.5"
    assert rows["cidade1-xx"]["geometrias"][0]["id_geometria"] == "g1"


def test_interrupted_scan_resumes_from_the_last_saved_page_without_duplicating_rows(tmp_path):
    first = FakeExtractor(3, fail_at=("projeto-investimento", 2))
    with pytest.raises(RuntimeError):
        scan_national(_cities(3), extractor=first, state_root=tmp_path, today=TODAY)

    second = FakeExtractor(3)
    rows = scan_national(_cities(3), extractor=second, state_root=tmp_path, today=TODAY)

    assert ("geometria", 1) not in second.requests
    assert ("projeto-investimento", 1) not in second.requests
    assert ("projeto-investimento", 2) in second.requests
    assert rows is not None
    assert all(len(city["projetos"]) == 1 and len(city["empenhos"]) == 1 for city in rows.values())


def test_page_saved_twice_after_a_crash_does_not_duplicate_rows(tmp_path):
    scan_national(_cities(2), extractor=FakeExtractor(2), state_root=tmp_path, today=TODAY, max_pages=None)
    directory = tmp_path / f"obrasgov_{TODAY.isoformat()}"
    empenhos = directory / "empenho.jsonl"
    empenhos.write_text(empenhos.read_text() * 2)

    rows = scan_national(_cities(2), extractor=FakeExtractor(2), state_root=tmp_path, today=TODAY)

    assert rows is not None
    assert all(len(city["empenhos"]) == 1 for city in rows.values())


def test_scan_with_page_limit_stops_and_the_next_call_finishes(tmp_path):
    extractor = FakeExtractor(2)

    assert scan_national(_cities(2), extractor=extractor, state_root=tmp_path, today=TODAY, max_pages=1) is None
    assert len(extractor.requests) == 1
    assert scan_national(_cities(2), extractor=extractor, state_root=tmp_path, today=TODAY) is not None
    assert len(extractor.requests) == len(ENDPOINTS) * PAGES_PER_ENDPOINT


def test_changing_the_city_set_or_the_day_restarts_the_scan(tmp_path):
    scan_national(_cities(2), extractor=FakeExtractor(2), state_root=tmp_path, today=TODAY)

    other_cities = FakeExtractor(3)
    scan_national(_cities(3), extractor=other_cities, state_root=tmp_path, today=TODAY)
    next_day = FakeExtractor(3)
    scan_national(_cities(3), extractor=next_day, state_root=tmp_path, today=date(2026, 12, 3))

    assert len(other_cities.requests) == len(ENDPOINTS) * PAGES_PER_ENDPOINT
    assert len(next_day.requests) == len(ENDPOINTS) * PAGES_PER_ENDPOINT
    assert [path.name for path in tmp_path.iterdir()] == ["obrasgov_2026-12-03"]


@pytest.mark.parametrize("separator", ["\u2028", "\u2029", "\x85"])
def test_text_with_unicode_line_separators_survives_the_saved_scan(tmp_path, separator):
    class SeparatorExtractor(FakeExtractor):
        def _items(self, endpoint: str, page: int) -> list[dict[str, Any]]:
            items = super()._items(endpoint, page)
            return [
                {**item, "desc_nome": f"Obra{separator}com quebra"} if "desc_nome" in item else item for item in items
            ]

    rows = scan_national(_cities(3), extractor=SeparatorExtractor(3), state_root=tmp_path, today=TODAY)

    assert rows is not None
    assert all(city["projetos"][0]["desc_nome"] == f"Obra{separator}com quebra" for city in rows.values())
    saved = (tmp_path / f"obrasgov_{TODAY.isoformat()}" / "projeto-investimento.jsonl").read_text(encoding="utf-8")
    assert separator in saved


def test_batch_writes_the_same_layout_as_the_per_city_extractor_and_marks_empty_cities(tmp_path):
    from types import SimpleNamespace

    portais = [SimpleNamespace(slug=slug, cod_ibge=int(ibge)) for ibge, slug in _cities(2).items()]
    portais.append(SimpleNamespace(slug="vazia-xx", cod_ibge=7777777))
    loaded: list[str] = []

    report = obrasgov_lote.run_batch(
        portais,
        scanner=lambda cities: scan_national(
            cities, extractor=FakeExtractor(2), state_root=tmp_path / "state", today=TODAY
        ),
        loader=lambda slug, run_dir: loaded.append(slug),
        raw_runs_dir=tmp_path / "runs",
        timestamp="20261202_100000",
    )

    assert report["vazia-xx"] == {"status": "no_data", "rows": 0, "error": None}
    assert report["cidade0-xx"]["status"] == "ok" and sorted(loaded) == ["cidade0-xx", "cidade1-xx"]
    projetos = tmp_path / "runs" / "cidade0-xx" / "20261202_100000_obrasgov" / "obrasgov" / "projetos.json"
    assert json.loads(projetos.read_text())[0]["portal_slug"] == "cidade0-xx"
