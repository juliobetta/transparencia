"""Extrai e carrega o SIOPS de várias cidades de uma vez: um TABNET por ano para o lote, falha só da cidade.

Uso: `python elt/extract/siops_lote.py --portais <slug> ... [--years AAAA ...]`. Cada cidade completa ganha a sua
pasta de rodada em `data/raw_runs/<slug>/` e é carregada por `elt/load/run.py`; cidade com lacuna não grava nada.
A última linha da saída é um JSON `{"siops_por_cidade": {slug: {status, rows, error}}}` lido por
`elt/scripts/run_national_sources.py`. Sai com código ≠ 0 só quando o lote inteiro não pôde ser extraído (TABNET fora
do ar).
"""

import argparse
import json
import logging
import subprocess
import sys
from collections.abc import Callable
from datetime import datetime
from pathlib import Path
from typing import Any

from elt.core.config import PortalConfig
from elt.extract.siops import SiopsError, SiopsExtractor, extrair_siops_por_cidade

logger = logging.getLogger(__name__)

RAW_RUNS_DIR = Path("data/raw_runs")
STATUS_OK = "ok"
STATUS_NO_DATA = "no_data"
STATUS_FAILED = "failed"

Loader = Callable[[str, Path], str | None]


def load_run_dir(portal_slug: str, run_dir: Path) -> str | None:
    """Carrega a pasta da rodada pelo loader padrão; devolve o motivo da falha ou `None`. Nunca levanta."""
    try:
        result = subprocess.run(
            [
                "uv",
                "run",
                "--project",
                "elt",
                "python",
                "elt/load/run.py",
                "--portal",
                portal_slug,
                "--dir",
                str(run_dir),
            ],
            capture_output=True,
            text=True,
        )
    except OSError as err:
        return f"{type(err).__name__}: {err}"
    if result.returncode == 0:
        return None
    lines = (result.stderr or result.stdout or "").strip().splitlines()
    return lines[-1] if lines else f"código de saída {result.returncode}"


def run_batch(
    portais: list[PortalConfig],
    years: list[int] | None,
    *,
    extractor: SiopsExtractor | None = None,
    loader: Loader = load_run_dir,
    raw_runs_dir: Path = RAW_RUNS_DIR,
    timestamp: str | None = None,
) -> dict[str, dict[str, Any]]:
    """Extrai o lote e carrega cada cidade completa; devolve `{slug: {status, rows, error}}`."""
    result = extrair_siops_por_cidade(portais, years, extractor)
    run_stamp = timestamp or datetime.now().strftime("%Y%m%d_%H%M%S")

    def safe_load(slug: str, run_dir: Path) -> str | None:
        try:
            return loader(slug, run_dir)
        except OSError as err:
            return f"{type(err).__name__}: {err}"

    def load_city(slug: str, rows: list[dict[str, Any]]) -> dict[str, Any]:
        if not rows:
            return {"status": STATUS_NO_DATA, "rows": 0, "error": None}
        rows_file = raw_runs_dir / slug / run_stamp / "siops_indicadores" / "indicadores.json"
        rows_file.parent.mkdir(parents=True, exist_ok=True)
        rows_file.write_text(json.dumps(rows, ensure_ascii=False, indent=2, default=str))
        error = safe_load(slug, rows_file.parent.parent)
        return {"status": STATUS_OK if error is None else STATUS_FAILED, "rows": len(rows), "error": error}

    return {
        **{slug: load_city(slug, rows) for slug, rows in result.linhas.items()},
        **{slug: {"status": STATUS_FAILED, "rows": 0, "error": error} for slug, error in result.erros.items()},
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--portais", nargs="+", required=True, help="slugs das cidades do lote")
    parser.add_argument("--years", nargs="+", type=int, help="anos (default: desde o ano inicial de cada cidade)")
    args = parser.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    try:
        per_city = run_batch([PortalConfig.load(slug) for slug in args.portais], args.years)
    except SiopsError as err:
        print(f"erro: {err}", file=sys.stderr)
        return 1
    print(json.dumps({"siops_por_cidade": per_city}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
