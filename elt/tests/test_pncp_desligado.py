"""Com a API do PNCP desligada (padrão), as compras vêm só do repositório do ComprasGov."""

import json
from pathlib import Path

import pytest

from elt.conftest import _run_dbt

STAGING_MODELS = ("stg_pncp__compras", "stg_pncp__itens", "stg_pncp__itens_resultados")


def _compiled(pg, target_path: Path, model: str, **variables: bool) -> str:
    _run_dbt(
        pg.url(),
        "compile",
        "--select",
        model,
        "--target-path",
        str(target_path),
        "--vars",
        json.dumps({"test_mode": True, **variables}),
    )
    return next(target_path.rglob(f"{model}.sql")).read_text(encoding="utf-8")


@pytest.mark.usefixtures("engine")
@pytest.mark.parametrize("model", STAGING_MODELS)
def test_default_staging_never_reads_raw_pncp(pg, tmp_path, model):
    sql = _compiled(pg, tmp_path, model)

    assert "raw_pncp" not in sql
    assert "raw_comprasgov" in sql


@pytest.mark.usefixtures("engine")
@pytest.mark.parametrize("model", STAGING_MODELS)
def test_turning_the_api_on_brings_raw_pncp_back(pg, tmp_path, model):
    sql = _compiled(pg, tmp_path, model, usar_api_pncp=True)

    assert "raw_pncp" in sql
    assert "raw_comprasgov" in sql


def test_the_rounds_leave_pncp_out_by_default():
    from elt.scripts import atualizar_fontes_nacionais as update
    from elt.scripts import run_national_sources as national

    assert "pncp" not in national.DEFAULT_SOURCE_KEYS
    assert "pncp" in national.SOURCE_KEYS
    assert "pncp" not in update.DEFAULT_SOURCES
    assert "pncp" in update.ALL_SOURCES
