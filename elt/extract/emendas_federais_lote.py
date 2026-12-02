"""Extrai e carrega as emendas federais de várias cidades de uma vez: um download e uma leitura de cada CSV.

Uso: `python elt/extract/emendas_federais_lote.py --portais <slug> ...`. Cada cidade com linhas ganha a sua pasta de
rodada em `data/raw_runs/<slug>/` (mesmo formato do extrator por cidade) e é carregada por `elt/load/run.py`; cidade
sem linha na fonte fica `no_data` e as demais seguem. A última linha da saída é um JSON
`{"por_cidade": {slug: {status, rows, error}}}` lido por `elt/scripts/run_national_sources.py`. Sai com código ≠ 0
só quando o lote inteiro não pôde ser extraído (fonte fora do ar ou zip inválido).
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
from elt.extract.emendas_federais import City, extract_all, fetch_zip
from elt.extract.errors import SourceFormatError, SourceUnavailableError
from elt.extract.siops_lote import load_run_dir

logger = logging.getLogger(__name__)

RAW_RUNS_DIR = Path("data/raw_runs")
STATUS_OK = "ok"
STATUS_NO_DATA = "no_data"
STATUS_FAILED = "failed"
DATASETS = ("principal", "por_favorecido", "plano_transferencia_especial", "convenios", "parcerias")

Loader = Callable[[str, Path], str | None]


def run_batch(
    portais: list[PortalConfig],
    *,
    zip_path: Path | None = None,
    loader: Loader = load_run_dir,
    raw_runs_dir: Path = RAW_RUNS_DIR,
    timestamp: str | None = None,
) -> dict[str, dict[str, Any]]:
    """Baixa o zip do dia uma vez, lê cada CSV uma vez e carrega cada cidade; devolve `{slug: {status, rows, error}}`."""
    path = zip_path or fetch_zip()
    results = extract_all(path, [City(str(portal.cod_ibge), portal.cidade_clean, portal.uf) for portal in portais])
    run_stamp = timestamp or datetime.now().strftime("%Y%m%d_%H%M%S_%f")

    def load_city(portal: PortalConfig) -> dict[str, Any]:
        data = results[str(portal.cod_ibge)]
        if data is None:
            return {"status": STATUS_NO_DATA, "rows": 0, "error": None}
        run_dir = raw_runs_dir / portal.slug / f"{run_stamp}_emendas_federais"
        for dataset in DATASETS:
            rows_file = run_dir / f"emendas_federais_{dataset}" / "rows.json"
            rows_file.parent.mkdir(parents=True, exist_ok=True)
            rows_file.write_text(json.dumps(data[dataset], ensure_ascii=False, indent=2, default=str))
        rows = sum(len(data[dataset]) for dataset in DATASETS)
        try:
            error = loader(portal.slug, run_dir)
        except OSError as err:
            error = f"{type(err).__name__}: {err}"
        return {"status": STATUS_OK if error is None else STATUS_FAILED, "rows": rows, "error": error}

    return {portal.slug: load_city(portal) for portal in portais}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--portais", nargs="+", required=True, help="slugs das cidades do lote")
    # O runner passa `--years` a todo script de lote; aqui o recorte de ano vem de `ano_minimo` no yml da fonte.
    parser.add_argument("--years", nargs="+", type=int, help="ignorado")
    args = parser.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    try:
        per_city = run_batch([PortalConfig.load(slug) for slug in args.portais])
    except (SourceFormatError, SourceUnavailableError) as err:
        print(f"erro: {err}", file=sys.stderr)
        return 1
    print(json.dumps({"por_cidade": per_city}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
