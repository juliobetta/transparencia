import json
from pathlib import Path
from unittest.mock import MagicMock

from elt.extract import siops_lote
from elt.extract.__tests__.test_siops import PORTAL_ALFA, PORTAL_BETA
from elt.extract.siops import ResultadoSiops


def _extrator(linhas: dict, erros: dict) -> MagicMock:
    extrator = MagicMock()
    extrator.extrair_por_cidade.return_value = ResultadoSiops(linhas=linhas, erros=erros)
    return extrator


def test_lote_grava_a_pasta_da_rodada_e_carrega_so_a_cidade_completa(tmp_path: Path):
    loaded: list[tuple[str, Path]] = []
    extrator = _extrator({"alfa-zz": [{"portal_slug": "alfa-zz", "valor": 1}]}, {"beta-zz": "indicador ausente"})

    resultado = siops_lote.run_batch(
        [PORTAL_ALFA, PORTAL_BETA],
        [2024],
        extractor=extrator,
        loader=lambda slug, pasta: loaded.append((slug, pasta)),
        raw_runs_dir=tmp_path,
        timestamp="20260101_000000",
    )

    assert resultado == {
        "alfa-zz": {"status": "ok", "rows": 1, "error": None},
        "beta-zz": {"status": "failed", "rows": 0, "error": "indicador ausente"},
    }
    assert loaded == [("alfa-zz", tmp_path / "alfa-zz" / "20260101_000000")]
    arquivo = tmp_path / "alfa-zz" / "20260101_000000" / "siops_indicadores" / "indicadores.json"
    assert json.loads(arquivo.read_text())[0]["portal_slug"] == "alfa-zz"
    assert not (tmp_path / "beta-zz").exists()


def test_lote_falha_do_loader_marca_so_aquela_cidade(tmp_path: Path):
    extrator = _extrator({"alfa-zz": [{"valor": 1}], "beta-zz": [{"valor": 2}]}, {})

    resultado = siops_lote.run_batch(
        [PORTAL_ALFA, PORTAL_BETA],
        None,
        extractor=extrator,
        loader=lambda slug, _pasta: "load quebrou" if slug == "beta-zz" else None,
        raw_runs_dir=tmp_path,
    )

    assert resultado["alfa-zz"]["status"] == "ok"
    assert resultado["beta-zz"] == {"status": "failed", "rows": 1, "error": "load quebrou"}


def test_lote_cidade_sem_linhas_vira_no_data_sem_carregar(tmp_path: Path):
    loaded: list[str] = []
    extrator = _extrator({"alfa-zz": []}, {})

    resultado = siops_lote.run_batch(
        [PORTAL_ALFA],
        [2024],
        extractor=extrator,
        loader=lambda slug, _p: loaded.append(slug),
        raw_runs_dir=tmp_path,
    )

    assert resultado["alfa-zz"]["status"] == "no_data"
    assert loaded == []


def test_lote_loader_com_oserror_marca_so_a_cidade_e_segue(tmp_path: Path):
    extrator = _extrator({"alfa-zz": [{"valor": 1}], "beta-zz": [{"valor": 2}]}, {})

    def loader(slug, _pasta):
        if slug == "alfa-zz":
            raise FileNotFoundError("uv")
        return None

    resultado = siops_lote.run_batch(
        [PORTAL_ALFA, PORTAL_BETA], None, extractor=extrator, loader=loader, raw_runs_dir=tmp_path
    )

    assert resultado["alfa-zz"]["status"] == "failed" and "FileNotFoundError" in resultado["alfa-zz"]["error"]
    assert resultado["beta-zz"]["status"] == "ok"


def test_load_run_dir_sem_uv_instalado_devolve_o_motivo(monkeypatch, tmp_path: Path):
    def sem_uv(*_args, **_kwargs):
        raise FileNotFoundError("uv")

    monkeypatch.setattr(siops_lote.subprocess, "run", sem_uv)

    motivo = siops_lote.load_run_dir("alfa-zz", tmp_path)

    assert motivo is not None and "FileNotFoundError" in motivo
