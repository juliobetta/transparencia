"""Extrai e carrega o ObrasGov de várias cidades de uma vez: uma varredura nacional paginada e retomável.

Uso: `python elt/extract/obrasgov_lote.py --portais <slug> ...`. Cada cidade com obras ganha a sua pasta de rodada em
`data/raw_runs/<slug>/` (mesmo formato do extrator por cidade, `obrasgov/<tabela>.json`) e é carregada por
`elt/load/run.py`; cidade sem obra fica `no_data`. A última linha da saída é um JSON
`{"por_cidade": {slug: {status, rows, error}}}` lido por `elt/scripts/run_national_sources.py`. Se a varredura cair no
meio, rodar de novo retoma da última página gravada.
"""

import argparse
import json
import logging
import sys
from collections.abc import Callable
from datetime import datetime
from pathlib import Path
from typing import Any

from elt.core.config import PortalConfig
from elt.extract.obrasgov import OBRASGOV_TABLES
from elt.extract.obrasgov_nacional import scan_national
from elt.extract.siops_lote import load_run_dir

logger = logging.getLogger(__name__)

RAW_RUNS_DIR = Path("data/raw_runs")
STATUS_OK = "ok"
STATUS_NO_DATA = "no_data"
STATUS_FAILED = "failed"

Loader = Callable[[str, Path], str | None]
Scanner = Callable[[dict[str, str]], dict[str, dict[str, list[dict[str, Any]]]] | None]


def run_batch(
    portais: list[PortalConfig],
    *,
    scanner: Scanner = lambda cities: scan_national(cities),
    loader: Loader = load_run_dir,
    raw_runs_dir: Path = RAW_RUNS_DIR,
    timestamp: str | None = None,
) -> dict[str, dict[str, Any]]:
    """Varre a API uma vez e carrega cada cidade; devolve `{slug: {status, rows, error}}`."""
    result = scanner({str(portal.cod_ibge): portal.slug for portal in portais})
    if result is None:
        raise RuntimeError("varredura do ObrasGov incompleta")
    run_stamp = timestamp or datetime.now().strftime("%Y%m%d_%H%M%S_%f")

    def load_city(portal: PortalConfig) -> dict[str, Any]:
        tables = result.get(portal.slug) or {}
        rows = sum(len(tables.get(table, [])) for table in OBRASGOV_TABLES)
        if not rows:
            return {"status": STATUS_NO_DATA, "rows": 0, "error": None}
        run_dir = raw_runs_dir / portal.slug / f"{run_stamp}_obrasgov"
        (run_dir / "obrasgov").mkdir(parents=True, exist_ok=True)
        for table in OBRASGOV_TABLES:
            (run_dir / "obrasgov" / f"{table}.json").write_text(
                json.dumps(tables.get(table, []), ensure_ascii=False, indent=2)
            )
        try:
            error = loader(portal.slug, run_dir)
        except OSError as err:
            error = f"{type(err).__name__}: {err}"
        return {"status": STATUS_OK if error is None else STATUS_FAILED, "rows": rows, "error": error}

    return {portal.slug: load_city(portal) for portal in portais}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--portais", nargs="+", required=True, help="slugs das cidades do lote")
    # O runner passa `--years` a todo script de lote; o ObrasGov não tem recorte de ano.
    parser.add_argument("--years", nargs="+", type=int, help="ignorado")
    args = parser.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    try:
        per_city = run_batch([PortalConfig.load(slug) for slug in args.portais])
    except Exception as err:  # API fora do ar ou varredura interrompida: o lote inteiro falha e a retomada continua
        print(f"erro: {type(err).__name__}: {err}", file=sys.stderr)
        return 1
    print(json.dumps({"por_cidade": per_city}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
