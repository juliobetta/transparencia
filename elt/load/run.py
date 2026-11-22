"""CLI: load raw JSON files from a run directory into the raw_<slug> PostgreSQL schema."""

import argparse
import csv
import importlib
import json
import logging
import re
import sys
import time
from collections import Counter
from datetime import datetime
from pathlib import Path
from typing import cast

from dotenv import load_dotenv
from sqlalchemy import MetaData, Table, text
from sqlalchemy.dialects.postgresql import insert as pg_insert

from elt.core.config import PortalConfig, resolve_key_cols, resolve_raw_schema, tag_rows_with_portal
from elt.core.db import get_engine
from elt.extract.base import EndpointConfig
from elt.extract.errors import SUSPICIOUS_EMPTY, UNEXPECTED_ERROR
from elt.load.coletas import (
    MUNICIPAL_PORTAL_SOURCE,
    empty_response_is_suspicious,
    last_successful_total_rows,
    record_collections,
    record_failures,
)
from elt.load.scale_monitor import log_scale_report

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger(__name__)

_MONTH_MAP = {
    "Janeiro": "01",
    "Fevereiro": "02",
    "Março": "03",
    "Abril": "04",
    "Maio": "05",
    "Junho": "06",
    "Julho": "07",
    "Agosto": "08",
    "Setembro": "09",
    "Outubro": "10",
    "Novembro": "11",
    "Dezembro": "12",
}


def _sanitize_key(k: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", k.lower()).strip("_")


def _extract_month(row: dict) -> str | None:
    if "referencia_nome" in row and row["referencia_nome"]:
        parts = row["referencia_nome"].split(" - ")
        if len(parts) > 1:
            mes = _MONTH_MAP.get(parts[1].strip())
            if mes:
                return mes
    for field in ["dtassi", "datae", "dtpublic", "dataadmissao"]:
        if field in row and row[field]:
            try:
                return datetime.strptime(row[field], "%d/%m/%Y %H:%M:%S").strftime("%m")
            except ValueError:
                continue
    return None


def _normalize(rows: list[dict], ano: int, empresa: str, post_process=None) -> list[dict]:
    out = []
    for r in rows:
        normalised = {_sanitize_key(k): v for k, v in r.items()}
        if not normalised.get("ano"):
            normalised["ano"] = ano
        if not normalised.get("empresa"):
            normalised["empresa"] = empresa
        raw_ano = int(normalised["ano"])
        if raw_ano < 100:
            normalised["ano"] = 2000 + raw_ano
        if post_process:
            normalised = post_process(normalised)
        mes = _extract_month(normalised)
        if mes:
            normalised["mes"] = mes
        out.append(normalised)
    return out


def _ensure_table(engine, schema: str, table: str, cols: list[str], key_cols: list[str]) -> None:
    """Create schema and table with TEXT columns; add missing columns to existing tables."""
    valid_keys = [k for k in key_cols if k in cols]
    if not valid_keys:
        valid_keys = [cols[0]] if cols else []

    pk_def = ", ".join(f'"{k}"' for k in valid_keys)
    col_defs = ",\n    ".join(f'"{c}" TEXT' for c in cols)

    with engine.begin() as conn:
        conn.execute(text(f'CREATE SCHEMA IF NOT EXISTS "{schema}"'))
        if pk_def:
            conn.execute(
                text(
                    f'CREATE TABLE IF NOT EXISTS "{schema}"."{table}" (\n    {col_defs},\n    PRIMARY KEY ({pk_def})\n)'
                )
            )
        else:
            conn.execute(text(f'CREATE TABLE IF NOT EXISTS "{schema}"."{table}" (\n    {col_defs}\n)'))
        for col in cols:
            conn.execute(text(f'ALTER TABLE "{schema}"."{table}" ADD COLUMN IF NOT EXISTS "{col}" TEXT'))


def _upsert_raw(engine, schema: str, table: str, rows: list[dict], key_cols: list[str]) -> int:
    if not rows:
        return 0

    all_cols = sorted({k for row in rows for k in row.keys()})
    valid_keys = [k for k in key_cols if k in all_cols]
    non_pk_cols = [c for c in all_cols if c not in valid_keys]

    _ensure_table(engine, schema, table, all_cols, key_cols)

    meta = MetaData()
    tbl = Table(table, meta, schema=schema, autoload_with=engine)

    # Normalise all rows to same key set; cast values to str for the raw TEXT schema
    normalised = [{c: str(row[c]) if row.get(c) is not None else None for c in all_cols} for row in rows]
    # Deduplicate by PK within batch (last row wins)
    seen: dict[tuple, dict] = {}
    for row in normalised:
        seen[tuple(row.get(k) for k in valid_keys)] = row
    deduped = list(seen.values())

    stmt = pg_insert(tbl).values(deduped)
    if valid_keys and non_pk_cols:
        stmt = stmt.on_conflict_do_update(
            index_elements=valid_keys,
            set_={c: stmt.excluded[c] for c in non_pk_cols},
        )
    elif valid_keys:
        stmt = stmt.on_conflict_do_nothing(index_elements=valid_keys)

    with engine.begin() as conn:
        conn.execute(stmt)

    return len(deduped)


def _farmacia_collection_succeeded(directory: Path) -> bool:
    """Coleta com falha da Farmácia SUS também gera arquivos; só sucesso e sem_dado contam como coleta da fonte."""
    coletas_file = directory / "coletas.json"
    if not coletas_file.exists():
        return False
    rows = json.loads(coletas_file.read_text(encoding="utf-8"))
    return any(row.get("status_coleta") in {"sucesso", "sem_dado"} for row in rows)


def _farmacia_sem_dado(files: list[Path]) -> bool:
    """API da farmácia sem registro de estoque (`sem_dado`): resposta vazia legítima, não apagão."""
    return any(
        row.get("status_coleta") == "sem_dado"
        for coletas_file in {file.parent / _FARMACIA_HISTORY_FILE for file in files}
        if coletas_file.exists()
        for row in json.loads(coletas_file.read_text(encoding="utf-8"))
    )


def _farmacia_stock_rows(directory: Path) -> int:
    stock_file = directory / "estoque_medicamentos.json"
    return len(json.loads(stock_file.read_text(encoding="utf-8"))) if stock_file.exists() else 0


# Pasta de cada fonte fora do portal municipal -> código do catálogo (seed_fontes_coleta).
_SOURCE_BY_TABLE = {
    "siconfi_msc_patrimonial": "siconfi_msc",
    "siconfi_rgf": "siconfi_rgf",
    "siope_indicadores": "siope",
    "siops_indicadores": "siops",
    "pncp": "pncp",
    "obrasgov": "obrasgov",
    "tcerj_contratos": "tce_estadual",
    "tcerj_licitacoes": "tce_estadual",
    "emendas_federais_principal": "emendas_federais",
    "emendas_federais_por_favorecido": "emendas_federais",
    "emendas_federais_plano_transferencia_especial": "emendas_federais",
    "emendas_federais_convenios": "emendas_federais",
    "emendas_federais_parcerias": "emendas_federais",
    "farmacia_sus": "farmacia_sus",
    "farmacia_sus_uf": "farmacia_sus_uf",
}
_FARMACIA_HISTORY_FILE = "coletas.json"


def _source_of(table: str) -> str:
    return _SOURCE_BY_TABLE.get(table, MUNICIPAL_PORTAL_SOURCE)


def _read_failures(run_dir: Path) -> dict[str, str]:
    """Falhas registradas pelo extrator: fonte -> primeiro `erro_codigo`. Sem o arquivo, não houve falha."""
    failed_file = run_dir / "failed_requests.csv"
    if not failed_file.exists():
        return {}
    with failed_file.open(newline="", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    return {
        fonte: erro_codigo
        for fonte, erro_codigo in reversed(
            [
                (
                    row.get("fonte") or _source_of(row.get("listagem") or ""),
                    row.get("erro_codigo") or UNEXPECTED_ERROR,
                )
                for row in rows
            ]
        )
    }


def _count_rows(json_files: list[Path]) -> int:
    return sum(
        len(data)
        for data in (json.loads(file.read_text(encoding="utf-8")) for file in json_files)
        if isinstance(data, list)
    )


def _suspicious_empty_sources(engine, portal_slug: str, files_by_source: dict[str, list[Path]]) -> dict[str, str]:
    """Fontes marcadas no catálogo que vieram sem nenhuma linha depois de uma coleta boa com linhas."""
    candidates = {
        fonte: [file for file in files if not (fonte == "farmacia_sus" and file.name == _FARMACIA_HISTORY_FILE)]
        for fonte, files in files_by_source.items()
        if empty_response_is_suspicious(fonte) and not (fonte == "farmacia_sus" and _farmacia_sem_dado(files))
    }
    return {
        fonte: SUSPICIOUS_EMPTY
        for fonte, files in candidates.items()
        if _count_rows(files) == 0 and (last_successful_total_rows(engine, portal_slug, fonte) or 0) > 0
    }


def main() -> None:
    load_dotenv()

    parser = argparse.ArgumentParser(description="Load raw JSON files into raw_<slug> PostgreSQL schema")
    parser.add_argument("--portal", required=True, help="Portal slug (e.g. porciuncula_prefeitura)")
    parser.add_argument("--dir", help="Raw run directory path (default: latest under data/raw_runs/)")
    args = parser.parse_args()

    started_at = time.monotonic()
    portal = PortalConfig.load(args.portal)
    if portal.provider:
        mod = importlib.import_module(f"elt.extract.{portal.provider}.{portal.slug}.api_endpoints")
        endpoint_configs = cast(list[EndpointConfig], mod.ENDPOINT_CONFIGS)
        schema = resolve_raw_schema(portal)
    else:
        logger.info("Portal %s has no municipal provider; loading national sources only", portal.slug)
        endpoint_configs = []
        schema = ""

    run_dir_path = args.dir
    if not run_dir_path:
        run_dirs = [d for d in Path(f"data/raw_runs/{args.portal}").iterdir() if d.is_dir()]
        if not run_dirs:
            raise ValueError("No raw run directories found under data/raw_runs")
        run_dir_path = str(max(run_dirs, key=lambda d: d.stat().st_mtime))

    run_dir = Path(run_dir_path)
    if not run_dir.exists():
        raise ValueError(f"Directory {run_dir_path} does not exist.")

    try:
        extraction_dt = datetime.strptime(run_dir.name, "%Y%m%d_%H%M%S")
        extraction_date = extraction_dt.isoformat(sep=" ")
    except ValueError:
        extraction_dt = None
        extraction_date = None

    engine = get_engine()

    json_files = sorted(run_dir.rglob("*.json"))
    files_by_source: dict[str, list[Path]] = {}
    for file in json_files:
        files_by_source.setdefault(_source_of(file.parent.name), []).append(file)
    extractor_failures = _read_failures(run_dir)
    # Decidido antes de carregar: depois seria tarde para fontes que substituem a tabela (replace=True).
    failures = {
        **_suspicious_empty_sources(
            engine, portal.slug, {k: v for k, v in files_by_source.items() if k not in extractor_failures}
        ),
        **extractor_failures,
    }
    for fonte, erro_codigo in sorted(failures.items()):
        logger.error("Fonte %s ignorada nesta carga (%s): dado anterior preservado", fonte, erro_codigo)

    farmacia_dirs_carregados: set[Path] = set()
    rows_loaded: Counter[str] = Counter()
    for json_file in json_files:
        table = json_file.parent.name
        file_source = _source_of(table)
        if file_source in failures:
            # Só o histórico de coletas da farmácia segue (falha do extrator): estoque e CNES não são tocados.
            if (
                file_source == "farmacia_sus"
                and json_file.name == _FARMACIA_HISTORY_FILE
                and file_source in extractor_failures
            ):
                from elt.load.farmacia_sus import load_farmacia_sus_coletas

                load_farmacia_sus_coletas(engine, json.loads(json_file.read_text(encoding="utf-8")), portal.slug)
            continue
        config = next((c for c in endpoint_configs if c.table == table), None)
        if not config:
            if table == "siconfi_msc_patrimonial":
                from elt.load.siconfi import SCHEMA as SICONFI_SCHEMA
                from elt.load.siconfi import ensure_siconfi_table, load_siconfi_msc

                ensure_siconfi_table(engine)
                rows = json.loads(json_file.read_text(encoding="utf-8"))
                count = load_siconfi_msc(engine, rows, portal.slug)
                logger.info(
                    "Loaded siconfi_msc_patrimonial (%s) → %d rows into %s.siconfi_msc_patrimonial",
                    json_file.name,
                    count,
                    SICONFI_SCHEMA,
                )
                rows_loaded["siconfi_msc"] += count
                continue
            if table == "siconfi_rgf":
                from elt.load.siconfi import SCHEMA as SICONFI_SCHEMA
                from elt.load.siconfi import ensure_siconfi_rgf_table, load_siconfi_rgf

                ensure_siconfi_rgf_table(engine)
                rows = json.loads(json_file.read_text(encoding="utf-8"))
                count = load_siconfi_rgf(engine, rows, portal.slug)
                logger.info(
                    "Loaded siconfi_rgf (%s) → %d rows into %s.siconfi_rgf", json_file.name, count, SICONFI_SCHEMA
                )
                rows_loaded["siconfi_rgf"] += count
                continue
            if table in ("siope_indicadores", "siops_indicadores"):
                source = table.removesuffix("_indicadores")
                if source == "siope":
                    from elt.load.siope import SCHEMA, ensure_siope_table, load_siope_indicadores

                    ensure_loader, row_loader = ensure_siope_table, load_siope_indicadores
                else:
                    from elt.load.siops import SCHEMA, ensure_siops_table, load_siops_indicadores

                    ensure_loader, row_loader = ensure_siops_table, load_siops_indicadores
                ensure_loader(engine, SCHEMA)
                rows = json.loads(json_file.read_text(encoding="utf-8"))
                count = row_loader(engine, rows, schema=SCHEMA)
                logger.info("Loaded %s (%s) → %d rows into %s.%s", table, json_file.name, count, SCHEMA, table)
                rows_loaded[source] += count
                continue
            if table == "pncp":
                from elt.load.pncp import (
                    ensure_pncp_tables,
                    load_pncp_compras,
                    load_pncp_itens,
                    load_pncp_itens_resultados,
                )

                ensure_pncp_tables(engine)
                raw_data = json.loads(json_file.read_text(encoding="utf-8"))
                count = 0
                is_known_file = json_file.name in {"compras.json", "itens.json", "itens_resultados.json"}
                if json_file.name == "compras.json":
                    count = load_pncp_compras(engine, raw_data)
                    logger.info("Loaded pncp/compras.json → %d rows into raw_pncp.compras", count)
                elif json_file.name == "itens.json":
                    count = load_pncp_itens(engine, raw_data)
                    logger.info("Loaded pncp/itens.json → %d rows into raw_pncp.itens", count)
                elif json_file.name == "itens_resultados.json":
                    count = load_pncp_itens_resultados(engine, raw_data)
                    logger.info("Loaded pncp/itens_resultados.json → %d rows into raw_pncp.itens_resultados", count)
                if is_known_file:
                    rows_loaded["pncp"] += count
                continue
            if table in ("tcerj_contratos", "tcerj_licitacoes"):
                from elt.load.tcerj import load_tcerj_year

                count = load_tcerj_year(
                    engine,
                    table.removeprefix("tcerj_"),
                    portal.slug,
                    int(json_file.stem),
                    json.loads(json_file.read_text(encoding="utf-8")),
                    extraction_dt.astimezone() if extraction_dt else datetime.now().astimezone(),
                )
                rows_loaded["tce_estadual"] += count
                continue
            if table.startswith("emendas_federais_"):
                from elt.load.emendas_federais import load_emendas_federais

                count = load_emendas_federais(
                    engine,
                    table.removeprefix("emendas_federais_"),
                    portal.slug,
                    json.loads(json_file.read_text(encoding="utf-8")),
                    extraction_dt.astimezone() if extraction_dt else datetime.now().astimezone(),
                )
                rows_loaded["emendas_federais"] += count
                continue
            if table == "obrasgov":
                from elt.load.obrasgov import (
                    ensure_obrasgov_tables,
                    load_obrasgov_empenhos,
                    load_obrasgov_execucoes_fisicas,
                    load_obrasgov_geometrias,
                    load_obrasgov_historico_paralisacoes,
                    load_obrasgov_projetos,
                )

                ensure_obrasgov_tables(engine, schema="raw_obrasgov")
                raw_data = json.loads(json_file.read_text(encoding="utf-8"))
                count = 0
                is_known_file = json_file.name in {
                    "projetos.json",
                    "geometrias.json",
                    "execucoes_fisicas.json",
                    "historico_paralisacoes.json",
                    "empenhos.json",
                }
                if json_file.name == "projetos.json":
                    count = load_obrasgov_projetos(engine, raw_data, schema="raw_obrasgov")
                    logger.info("Loaded obrasgov/projetos.json → %d rows into raw_obrasgov.projetos", count)
                elif json_file.name == "geometrias.json":
                    count = load_obrasgov_geometrias(engine, raw_data, schema="raw_obrasgov")
                    logger.info("Loaded obrasgov/geometrias.json → %d rows into raw_obrasgov.geometrias", count)
                elif json_file.name == "execucoes_fisicas.json":
                    count = load_obrasgov_execucoes_fisicas(engine, raw_data, schema="raw_obrasgov")
                    logger.info(
                        "Loaded obrasgov/execucoes_fisicas.json → %d rows into raw_obrasgov.execucoes_fisicas", count
                    )
                elif json_file.name == "historico_paralisacoes.json":
                    count = load_obrasgov_historico_paralisacoes(engine, raw_data, schema="raw_obrasgov")
                    logger.info(
                        "Loaded obrasgov/historico_paralisacoes.json → %d rows into raw_obrasgov.historico_paralisacoes",
                        count,
                    )
                elif json_file.name == "empenhos.json":
                    count = load_obrasgov_empenhos(engine, raw_data, schema="raw_obrasgov")
                    logger.info(
                        "Loaded obrasgov/empenhos.json → %d rows into raw_obrasgov.empenhos",
                        count,
                    )
                if is_known_file:
                    rows_loaded["obrasgov"] += count
                continue
            if table == "farmacia_sus_uf":
                from elt.load.farmacia_sus import load_municipios_por_sistema

                count = load_municipios_por_sistema(engine, json.loads(json_file.read_text(encoding="utf-8")))
                logger.info("Loaded farmacia_sus_uf (%s) → %d rows into raw_farmacia_sus", json_file.name, count)
                rows_loaded["farmacia_sus_uf"] += count
                continue
            if table == "farmacia_sus":
                if json_file.parent not in farmacia_dirs_carregados:
                    from elt.load.farmacia_sus import load_farmacia_sus_dir

                    farmacia_dirs_carregados.add(json_file.parent)
                    count = load_farmacia_sus_dir(engine, json_file.parent, portal.slug)
                    logger.info("Loaded farmacia_sus (%s) → %d rows into raw_farmacia_sus", json_file.parent, count)
                    if _farmacia_collection_succeeded(json_file.parent):
                        # Conta só o estoque: a API sem estoque (sem_dado) fica com zero linhas, mesmo com CNES.
                        rows_loaded["farmacia_sus"] += _farmacia_stock_rows(json_file.parent)
                continue
            logger.warning("No endpoint config for table: %s", table)
            continue

        key_cols = list(config.key_cols)
        parts = json_file.stem.split("_")
        empresa_id = parts[0]
        year = int(parts[1])

        # Both exigibilidade split-tables load into the same target table
        target_table = "despesas_por_exigibilidade" if "despesas_por_exigibilidade" in table else table

        rows = json.loads(json_file.read_text(encoding="utf-8"))
        normalised = _normalize(rows, year, empresa_id, config.post_process)
        target_schema = resolve_raw_schema(portal)
        count = _upsert_raw(
            engine,
            target_schema,
            target_table,
            tag_rows_with_portal(portal, normalised),
            resolve_key_cols(key_cols),
        )
        logger.info(
            "Loaded %s / %s / %d → %d rows into %s.%s", table, empresa_id, year, count, target_schema, target_table
        )
        rows_loaded[MUNICIPAL_PORTAL_SOURCE] += count

    if extraction_date and portal.provider:
        _upsert_raw(
            engine,
            resolve_raw_schema(portal),
            "metadata",
            [{"portal_slug": portal.slug, "key": "last_extracted_at", "value": extraction_date}],
            ["portal_slug", "key"],
        )
        logger.info("Set extraction date: %s", extraction_date)

    if extraction_dt:
        collected_at = extraction_dt.astimezone()
        count = record_collections(engine, portal.slug, rows_loaded, collected_at)
        logger.info("Recorded %d collection(s) in raw_coletas.registro_coletas: %s", count, sorted(rows_loaded))
        failed_count = record_failures(engine, portal.slug, failures, collected_at)
        logger.info("Recorded %d failure(s) in raw_coletas.registro_coletas: %s", failed_count, sorted(failures))
    else:
        logger.warning("Run directory %s has no timestamp; collections not recorded", run_dir.name)

    if portal.provider:
        log_scale_report(engine, schema, time.monotonic() - started_at)
    logger.info("Load complete → schema: %s", schema or "national sources only")
    if failures:
        logger.error("Load finished with failed source(s): %s", sorted(failures))
        sys.exit(1)


if __name__ == "__main__":
    main()
