"""Varredura nacional do ObrasGov: cada endpoint é paginado uma vez e filtrado pelo conjunto de cidades do cadastro.

A API nacional tem cerca de 2.900 páginas de 200 linhas (1 hora). Em vez de consultar por `cod_ibge` e por projeto
(milhares de chamadas por cidade), a geometria é varrida filtrando por `cod_ibge`, e os outros quatro endpoints,
filtrando por `id_projeto_investimento` dos projetos achados. A varredura é retomável: cada página aceita é gravada em
disco junto do ponteiro da próxima página, e uma rodada interrompida recomeça dali. O estado vale um dia e um
conjunto de cidades; mudou um dos dois, recomeça do zero.
"""

from __future__ import annotations

import hashlib
import json
import logging
import shutil
from collections.abc import Callable, Mapping
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any

from elt.core.file_lock import file_lock
from elt.extract.obrasgov import ObrasGovExtractor, build_project_rows, empty_obrasgov_rows

logger = logging.getLogger(__name__)

PAGE_SIZE = 200
ENDPOINT_GEOMETRIES = "geometria"
ENDPOINT_PROJECTS = "projeto-investimento"
ENDPOINT_EXECUTIONS = "execucao-fisica"
ENDPOINT_HISTORY = "historico-situacao-cancelada-paralisada"
ENDPOINT_COMMITMENTS = "empenho"
DEPENDENT_ENDPOINTS = (ENDPOINT_PROJECTS, ENDPOINT_EXECUTIONS, ENDPOINT_HISTORY, ENDPOINT_COMMITMENTS)
STATE_ROOT = Path(__file__).resolve().parents[2] / "data" / "cache" / "obrasgov"
STATE_FILE = "estado.json"


def _fingerprint(ibge_codes: list[str]) -> str:
    return hashlib.sha1(",".join(sorted(ibge_codes)).encode()).hexdigest()


def _read_state(directory: Path) -> dict[str, Any]:
    try:
        return json.loads((directory / STATE_FILE).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def _write_state(directory: Path, state: dict[str, Any]) -> None:
    temporary = directory / f"{STATE_FILE}.tmp"
    temporary.write_text(json.dumps(state), encoding="utf-8")
    temporary.replace(directory / STATE_FILE)


def _read_rows(path: Path) -> list[dict[str, Any]]:
    """Linhas gravadas, sem repetição: página regravada após queda entre a gravação e o ponteiro vira linha idêntica."""
    if not path.exists():
        return []
    # Só `\n` separa linhas: `splitlines()` também corta em U+2028/U+2029/\x85, que `ensure_ascii=False` grava crus.
    unique = dict.fromkeys(line for line in path.read_text(encoding="utf-8").split("\n") if line)
    return [json.loads(line) for line in unique]


def _scan_endpoint(
    extractor: ObrasGovExtractor,
    endpoint: str,
    keep: Callable[[dict[str, Any]], bool],
    directory: Path,
    state: dict[str, Any],
    max_pages: int | None,
) -> bool:
    """Varre o endpoint a partir do ponteiro salvo; devolve `True` quando terminou (falso se parou em `max_pages`)."""
    progress = state["endpoints"].setdefault(endpoint, {"next_page": 1, "done": False})
    if progress["done"]:
        return True
    pages_read = 0
    while max_pages is None or pages_read < max_pages:
        page = progress["next_page"]
        payload = extractor.fetch_page(endpoint, page, PAGE_SIZE)
        items = (payload or {}).get("data") or []
        kept = [item for item in items if keep(item)]
        if kept:
            with (directory / f"{endpoint}.jsonl").open("a", encoding="utf-8") as handle:
                handle.writelines(json.dumps(item, ensure_ascii=False) + "\n" for item in kept)
        total_pages = int((payload or {}).get("total_pages") or page)
        progress.update(next_page=page + 1, total_pages=total_pages, done=not items or page >= total_pages)
        _write_state(directory, state)
        pages_read += 1
        if page % 50 == 0 or progress["done"]:
            logger.info("obrasgov / %s: página %d de %d", endpoint, page, total_pages)
        if progress["done"]:
            return True
    return False


def scan_national(
    cities: Mapping[str, str],
    *,
    extractor: ObrasGovExtractor | None = None,
    state_root: Path = STATE_ROOT,
    today: date | None = None,
    max_pages: int | None = None,
) -> dict[str, dict[str, list[dict[str, Any]]]] | None:
    """Linhas raw por cidade (`{slug: {tabela: linhas}}`) de uma varredura nacional; `cities` é `{cod_ibge: slug}`.

    Com `max_pages`, para depois dessa quantidade de páginas por endpoint e devolve `None` (o estado fica salvo e a
    próxima chamada retoma). Dois processos simultâneos esperam na trava e o segundo reaproveita o estado pronto.
    """
    client = extractor or ObrasGovExtractor()
    directory = state_root / f"obrasgov_{(today or date.today()).isoformat()}"
    directory.mkdir(parents=True, exist_ok=True)
    for old in state_root.glob("obrasgov_*"):
        if old != directory and old.is_dir():
            shutil.rmtree(old, ignore_errors=True)
    fingerprint = _fingerprint(list(cities))
    with file_lock(directory / "varredura"):
        state = _read_state(directory)
        if state.get("fingerprint") != fingerprint:
            for leftover in directory.glob("*.jsonl"):
                leftover.unlink()
            state = {"fingerprint": fingerprint, "endpoints": {}}
        if not _scan_endpoint(
            client, ENDPOINT_GEOMETRIES, lambda item: str(item.get("cod_ibge")) in cities, directory, state, max_pages
        ):
            return None
        points = _read_rows(directory / f"{ENDPOINT_GEOMETRIES}.jsonl")
        project_ids = {point["id_projeto_investimento"] for point in points if point.get("id_projeto_investimento")}
        for endpoint in DEPENDENT_ENDPOINTS:
            finished = _scan_endpoint(
                client,
                endpoint,
                lambda item: item.get("id_projeto_investimento") in project_ids,
                directory,
                state,
                max_pages,
            )
            if not finished:
                return None
        return _build_rows(cities, directory, points)


def _build_rows(
    cities: Mapping[str, str], directory: Path, points: list[dict[str, Any]]
) -> dict[str, dict[str, list[dict[str, Any]]]]:
    now_iso = datetime.now(timezone.utc).isoformat()
    by_endpoint = {endpoint: _read_rows(directory / f"{endpoint}.jsonl") for endpoint in DEPENDENT_ENDPOINTS}

    def group_by_project(rows: list[dict[str, Any]]) -> dict[str, list[dict[str, Any]]]:
        grouped: dict[str, list[dict[str, Any]]] = {}
        for row in rows:
            grouped.setdefault(row["id_projeto_investimento"], []).append(row)
        return grouped

    projects = {row["id_projeto_investimento"]: row for row in by_endpoint[ENDPOINT_PROJECTS]}
    executions = group_by_project(by_endpoint[ENDPOINT_EXECUTIONS])
    history = group_by_project(by_endpoint[ENDPOINT_HISTORY])
    commitments = group_by_project(by_endpoint[ENDPOINT_COMMITMENTS])

    def city_rows(ibge_code: str, slug: str) -> dict[str, list[dict[str, Any]]]:
        city_points: dict[str, list[dict[str, Any]]] = {}
        for point in points:
            if str(point.get("cod_ibge")) == ibge_code and point.get("id_projeto_investimento"):
                city_points.setdefault(point["id_projeto_investimento"], []).append(point)
        rows = empty_obrasgov_rows()
        for pid, project_points in city_points.items():
            if pid not in projects:
                continue
            built = build_project_rows(
                slug,
                pid,
                projects[pid],
                project_points,
                executions.get(pid, []),
                history.get(pid, []),
                commitments.get(pid, []),
                now_iso,
            )
            for table, table_rows in built.items():
                rows[table].extend(table_rows)
        return rows

    return {slug: city_rows(ibge_code, slug) for ibge_code, slug in cities.items()}
