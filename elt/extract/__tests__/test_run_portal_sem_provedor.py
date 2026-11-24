"""extract/run.py: portal without a municipal provider runs only the national sources."""

import json
import sys
from types import SimpleNamespace

import pytest
from elt.core.config import PortalConfig
from elt.extract import run as extract_run


@pytest.fixture
def harness(monkeypatch, tmp_path):
    monkeypatch.chdir(tmp_path)
    portal = PortalConfig(
        slug="cidade-uf",
        display_name="Prefeitura",
        uf="UF",
        portal_url="",
        base_host="",
        cidade_clean="CIDADE",
        ano_inicial=2024,
        empresa_padrao="",
        assets={},
        cod_ibge=3302205,
        provider="",
    )
    monkeypatch.setattr(extract_run.PortalConfig, "load", lambda slug: portal)
    calls: list[str] = []

    class FakeFarmacia:
        last_error_code = None
        last_error_message = None

        def extract(self, **kwargs):
            calls.append(f"farmacia_sus:{kwargs['cod_ibge']}")
            return {"coletas": [{"status_coleta": "sucesso"}]}

    class FakeObras:
        def extract(self, **kwargs):
            calls.append("obrasgov")
            return {"projetos": []}

    class FakeSiconfi:
        def extract_ano(self, cod_ibge, year):
            calls.append(f"siconfi:{cod_ibge}:{year}")
            return []

    monkeypatch.setattr("elt.extract.farmacia_sus.FarmaciaSusExtractor", FakeFarmacia)
    monkeypatch.setattr("elt.extract.obrasgov.ObrasGovExtractor", FakeObras)
    monkeypatch.setattr("elt.extract.siconfi_msc.SiconfiMscExtractor", FakeSiconfi)
    monkeypatch.setattr("elt.extract.siconfi_rgf.SiconfiRgfExtractor", FakeSiconfi)
    monkeypatch.setattr("elt.extract.siope.extrair_siope", lambda p, years: calls.append("siope") or [])
    monkeypatch.setattr("elt.extract.siops.extrair_siops", lambda ps, years, ex: calls.append("siops") or [])

    def run(*args):
        monkeypatch.setattr(sys, "argv", ["run", "--portal", "cidade-uf", "--years", "2024", *args])
        extract_run.main()
        return calls

    return SimpleNamespace(run=run, portal=portal)


def test_load_orgaos_is_empty_without_provider(harness):
    assert harness.portal.has_municipal_provider is False
    assert harness.portal.load_orgaos() == {}


def test_only_farmacia_runs_without_seed_or_provider_module(harness):
    assert harness.run("--only", "farmacia_sus") == ["farmacia_sus:3302205"]


@pytest.mark.parametrize("source,marker", [("siope", "siope"), ("siops", "siops"), ("obrasgov", "obrasgov")])
def test_only_national_source_runs_alone(harness, source, marker):
    assert harness.run("--only", source) == [marker]


def test_siconfi_runs_msc_and_rgf_by_ibge(harness):
    calls = harness.run("--only", "siconfi")

    assert calls == ["siconfi:3302205:2024", "siconfi:3302205:2024"]


def test_without_only_skips_municipal_and_runs_national_sources(harness):
    calls = harness.run()

    assert "farmacia_sus:3302205" in calls
    assert "obrasgov" in calls


def test_portal_municipal_key_is_a_noop_without_provider(harness):
    assert harness.run("--only", "portal_municipal") == []


def test_uf_collection_failure_is_logged_as_its_own_source(harness, monkeypatch, tmp_path):
    def fail(extractor, cod_ibge):
        raise RuntimeError("fora do ar")

    monkeypatch.setattr("elt.extract.farmacia_sus.extract_municipios_por_sistema", fail)

    harness.run("--only", "farmacia_sus_uf")

    registros = [linha.split(",") for linha in next(tmp_path.rglob("failed_requests.csv")).read_text().splitlines()[1:]]
    assert [(linha[1], linha[-2]) for linha in registros] == [("farmacia_sus_uf", "farmacia_sus_uf")]


def test_uf_collection_success_writes_its_own_folder_apart_from_the_portal_pharmacy(harness, monkeypatch, tmp_path):
    uf_rows = [{"codigo_uf": "33", "codigo_ibge6": "330220", "sigla_sistema_origem": "HORUS", "data_coleta": "x"}]
    monkeypatch.setattr("elt.extract.farmacia_sus.extract_municipios_por_sistema", lambda extractor, cod_ibge: uf_rows)

    harness.run("--only", "farmacia_sus_uf")

    arquivo = next(tmp_path.rglob("municipios_por_sistema.json"))
    assert arquivo.parent.name == "farmacia_sus_uf"
    assert json.loads(arquivo.read_text()) == uf_rows


def test_tcerj_runs_for_portal_without_provider_when_the_uf_is_served(harness, monkeypatch, tmp_path):
    calls = []

    class FakeTcerj:
        def extract(self, entity, years):
            calls.append((entity, years))
            return {"tcerj_contratos": {2024: [{"Ente": entity}]}, "tcerj_licitacoes": {2024: []}}

    monkeypatch.setattr("elt.extract.tcerj.serves_uf", lambda uf: True)
    monkeypatch.setattr("elt.extract.tcerj.TcerjExtractor", FakeTcerj)

    harness.run("--only", "tce_estadual")

    assert calls == [("CIDADE", [2024])]
    assert next(tmp_path.rglob("tcerj_contratos/2024.json")).read_text().count("CIDADE") == 1
    assert next(tmp_path.rglob("tcerj_licitacoes/2024.json")).read_text() == "[]"


def test_tcerj_is_skipped_when_the_uf_is_not_served(harness, monkeypatch, tmp_path):
    monkeypatch.setattr("elt.extract.tcerj.serves_uf", lambda uf: False)

    harness.run("--only", "tce_estadual")

    assert not list(tmp_path.rglob("tcerj_contratos"))


def test_tcerj_failure_is_logged_as_the_tce_estadual_source(harness, monkeypatch, tmp_path):
    from elt.extract.errors import ENTITY_NOT_MATCHED, SourceEntityError

    class FailingTcerj:
        def extract(self, entity, years):
            raise SourceEntityError(ENTITY_NOT_MATCHED, "sem registros")

    monkeypatch.setattr("elt.extract.tcerj.serves_uf", lambda uf: True)
    monkeypatch.setattr("elt.extract.tcerj.TcerjExtractor", FailingTcerj)

    harness.run("--only", "tce_estadual")

    rows = next(tmp_path.rglob("failed_requests.csv")).read_text().splitlines()[1:]
    assert [(row.split(",")[-2], row.split(",")[-1]) for row in rows] == [("tce_estadual", ENTITY_NOT_MATCHED)]


def test_tcerj_is_skipped_for_a_portal_with_municipal_provider(harness, monkeypatch, tmp_path):
    calls = []
    harness.portal.provider = "fiorilli"
    monkeypatch.setattr(PortalConfig, "load_orgaos", lambda self: {})
    monkeypatch.setattr(
        extract_run, "importlib", SimpleNamespace(import_module=lambda name: SimpleNamespace(ENDPOINT_CONFIGS=[]))
    )
    monkeypatch.setattr("elt.extract.tcerj.serves_uf", lambda uf: True)
    monkeypatch.setattr(
        "elt.extract.tcerj.TcerjExtractor",
        lambda: SimpleNamespace(extract=lambda entity, years: calls.append(entity) or {}),
    )

    harness.run("--only", "tce_estadual")

    assert calls == []
    assert not list(tmp_path.rglob("tcerj_contratos"))
    assert not list(tmp_path.rglob("failed_requests.csv"))


# --- --months: atualização mensal da MSC ---


def test_months_extrai_so_os_meses_pedidos_da_msc_com_um_arquivo_por_mes(harness, monkeypatch, tmp_path):
    chamadas: list[tuple[int, int, int]] = []

    class FakeMsc:
        def extract_competencias(self, cod_ibge, competencias):
            chamadas.extend((cod_ibge, ano, mes) for ano, mes in competencias)
            return [{"mes_referencia": competencias[0][1]}]

        def extract_ano(self, cod_ibge, year):
            raise AssertionError("com --months o ano inteiro não deve ser extraído")

    monkeypatch.setattr("elt.extract.siconfi_msc.SiconfiMscExtractor", FakeMsc)

    harness.run("--only", "siconfi_msc", "--months", "202511", "202510")

    assert chamadas == [(3302205, 2025, 10), (3302205, 2025, 11)]
    arquivos = sorted(p.name for p in tmp_path.rglob("siconfi_msc_patrimonial/*.json"))
    assert arquivos == ["3302205_2025_10.json", "3302205_2025_11.json"]


def test_sem_months_a_msc_continua_extraindo_o_ano_inteiro(harness, tmp_path):
    harness.run("--only", "siconfi_msc")

    assert [p.name for p in tmp_path.rglob("siconfi_msc_patrimonial/*.json")] == ["3302205_2024.json"]


@pytest.mark.parametrize("only", [["siops"], ["siconfi_rgf"], ["siconfi"], ["siconfi_msc", "siops"]])
def test_months_recusa_fonte_sem_janela_mensal(harness, only):
    with pytest.raises(SystemExit):
        harness.run("--only", *only, "--months", "202510")


def test_months_exige_only_para_nao_rodar_as_outras_fontes_por_engano(harness):
    with pytest.raises(SystemExit):
        harness.run("--months", "202510")


def test_months_com_competencia_invalida_sai_com_mensagem_curta_sem_extrair(harness, capsys):
    with pytest.raises(SystemExit) as saida:
        harness.run("--only", "siconfi_msc", "--months", "202513")

    assert saida.value.code == 2
    erro = capsys.readouterr().err
    assert "AAAAMM" in erro and "Traceback" not in erro
