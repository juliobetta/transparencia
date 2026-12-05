"""Extrai compras, itens e resultados do repositório mensal do ComprasGov (PNCP) e carrega em `raw_comprasgov`.

Fonte: https://repositorio.dados.gov.br/seges/comprasgov/pncp/{ano}/{mes}/{arquivo}_{ano}_{mes}.csv.zip, regerada aos
domingos. Cada execução faz HEAD de todos os meses do intervalo e só baixa o que mudou; cada mês entra em uma única
transação. Só entram órgãos municipais (esfera `M`) sediados nos municípios do cadastro, pelo `cod_ibge` da unidade do
órgão (autarquia, fundo, câmara e consórcio ficam no município da unidade; `unidade_subrogada` é ignorada).
"""

import argparse
import csv
import hashlib
import io
import logging
import sys
import tempfile
import zipfile
from collections.abc import Callable, Iterator
from dataclasses import dataclass
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any

import requests
import yaml
from sqlalchemy.engine import Engine

from elt.load.comprasgov import SCHEMA, ensure_comprasgov_tables, read_loaded_files, replace_month

logger = logging.getLogger(__name__)

BASE_URL = "https://repositorio.dados.gov.br/seges/comprasgov/pncp"
USER_AGENT = "Mozilla/5.0 (compatible; transparencia-etl)"
FIRST_YEAR = 2021  # anos antes de 2021 não importam (mart filtra ano >= 2021)
REQUEST_TIMEOUT_SECONDS = 120
DOWNLOAD_CHUNK_BYTES = 1024 * 1024

ROOT = Path(__file__).resolve().parent.parent.parent
PORTALS_DIR = ROOT / "elt" / "portals"
SEEDS_DIR = ROOT / "elt" / "transform" / "seeds"

FILE_KINDS = ("compra", "compra_item", "item_resultado")

csv.field_size_limit(sys.maxsize)


@dataclass(frozen=True)
class RemoteFile:
    last_modified: str | None
    content_length: str | None


HeadFn = Callable[[str], RemoteFile | None]
DownloadFn = Callable[[str, Path], str]


def filter_signature(cod_ibges: set[str]) -> str:
    return hashlib.sha256(",".join(sorted(cod_ibges)).encode()).hexdigest()


def _digits(value: Any) -> str:
    return "".join(ch for ch in str(value or "") if ch.isdigit())


def source_url(kind: str, year: int, month: int) -> str:
    return f"{BASE_URL}/{year}/{month:02d}/{kind}_{year}_{month:02d}.csv.zip"


def month_range(since: date, until: date) -> list[tuple[int, int]]:
    start = since.year * 12 + since.month - 1
    end = until.year * 12 + until.month - 1
    return [(index // 12, index % 12 + 1) for index in range(start, end + 1)]


def http_head(url: str) -> RemoteFile | None:
    response = requests.head(
        url, headers={"User-Agent": USER_AGENT}, timeout=REQUEST_TIMEOUT_SECONDS, allow_redirects=True
    )
    if response.status_code == 404:
        return None
    response.raise_for_status()
    return RemoteFile(response.headers.get("Last-Modified"), response.headers.get("Content-Length"))


def http_download(url: str, destination: Path) -> str:
    """Baixa em streaming para `destination` e devolve o sha256; erro HTTP ou corte no meio levanta exceção."""
    digest = hashlib.sha256()
    written = 0
    with requests.get(
        url, headers={"User-Agent": USER_AGENT}, timeout=REQUEST_TIMEOUT_SECONDS, stream=True
    ) as response:
        response.raise_for_status()
        expected = response.headers.get("Content-Length")
        with destination.open("wb") as handle:
            for chunk in response.iter_content(DOWNLOAD_CHUNK_BYTES):
                handle.write(chunk)
                digest.update(chunk)
                written += len(chunk)
    if expected and int(expected) != written:
        raise OSError(f"download truncado: {written} de {expected} bytes em {url}")
    return digest.hexdigest()


def iter_zip_csv(path: Path) -> Iterator[dict[str, str]]:
    """Linhas do primeiro CSV do zip, em streaming (UTF-8 com BOM, separador `;`)."""
    with zipfile.ZipFile(path) as archive:
        with archive.open(archive.namelist()[0]) as raw:
            yield from csv.DictReader(io.TextIOWrapper(raw, encoding="utf-8-sig", newline=""), delimiter=";")


def _clean(row: dict[str, str], name: str) -> str | None:
    value = (row.get(name) or "").strip()
    return value or None


def _is_true(value: str | None) -> bool:
    return (value or "").strip().lower() in ("true", "t", "1", "sim")


def map_compra(row: dict[str, str], extracted_at: str) -> dict[str, str | None]:
    return {
        "numero_controle_pncp": _clean(row, "numero_controle_PNCP"),
        "cnpj_orgao": _digits(row.get("orgao_entidade_cnpj")) or None,
        "ano_compra": _clean(row, "ano_compra_pncp"),
        "sequencial_compra": _clean(row, "sequencial_compra_pncp"),
        "numero_compra": _clean(row, "numero_compra"),
        "processo": _clean(row, "processo"),
        "objeto_compra": _clean(row, "objeto_compra"),
        "link_sistema_origem": _clean(row, "link_sistema_origem"),
        "modalidade_id": _clean(row, "modalidade_id_pncp"),
        "modalidade_nome": _clean(row, "modalidade_nome"),
        "situacao_compra_id": _clean(row, "situacao_compra_id_pncp"),
        "situacao_compra_nome": _clean(row, "situacao_compra_nome_pncp"),
        "data_publicacao_pncp": _clean(row, "data_publicacao_pncp"),
        "data_abertura_proposta": _clean(row, "data_abertura_proposta_pncp"),
        "valor_total_estimado": _clean(row, "valor_total_estimado"),
        "valor_total_homologado": _clean(row, "valor_total_homologado"),
        "informacao_complementar": _clean(row, "informacao_complementar"),
        "srp": _clean(row, "srp"),
        "razao_social_orgao": _clean(row, "orgao_entidade_razao_social"),
        "nome_unidade_orgao": _clean(row, "unidade_orgao_nome_unidade"),
        "data_atualizacao_global": _clean(row, "data_atualizacao_pncp"),
        "cod_ibge": _clean(row, "unidade_orgao_codigo_ibge"),
        "data_extracao": extracted_at,
    }


def map_item(row: dict[str, str], extracted_at: str) -> dict[str, str | None]:
    return {
        "numero_controle_pncp": _clean(row, "numero_controle_PNCP_compra"),
        "cnpj_orgao": _digits(row.get("orgao_entidade_cnpj")) or None,
        "ano_compra": _clean(row, "ano_compra"),
        "sequencial_compra": _clean(row, "sequencial_compra"),
        "numero_compra": None,
        "cod_ibge": None,
        "numero_item": _clean(row, "numero_item_pncp"),
        "descricao": _clean(row, "descricao_detalhada") or _clean(row, "descricao_resumida"),
        "material_ou_servico": _clean(row, "material_ou_servico"),
        "quantidade": _clean(row, "quantidade"),
        "unidade_medida": _clean(row, "unidade_medida"),
        "valor_unitario_estimado": _clean(row, "valor_unitario_estimado"),
        "valor_total_estimado": _clean(row, "valor_total"),
        "situacao_item": _clean(row, "situacao_compra_item"),
        "criterio_julgamento": _clean(row, "criterio_julgamento_nome"),
        "data_extracao": extracted_at,
    }


def map_resultado(row: dict[str, str], extracted_at: str) -> dict[str, str | None]:
    return {
        "numero_controle_pncp": _clean(row, "numero_controle_PNCP_compra"),
        "cnpj_orgao": _digits(row.get("orgao_entidade_cnpj")) or None,
        "ano_compra": _clean(row, "ano_compra"),
        "sequencial_compra": _clean(row, "sequencial_compra"),
        "numero_item": _clean(row, "numero_item_pncp"),
        "sequencial_resultado": _clean(row, "sequencial_resultado"),
        "fornecedor_cnpj_cpf": _clean(row, "ni_fornecedor"),
        "fornecedor_nome": _clean(row, "nome_razao_social_fornecedor"),
        "valor_unitario_homologado": _clean(row, "valor_unitario_homologado"),
        "valor_total_homologado": _clean(row, "valor_total_homologado"),
        "percentual_desconto": _clean(row, "percentual_desconto"),
        "situacao_resultado": _clean(row, "situacao_compra_item_resultado_nome"),
        "data_resultado": _clean(row, "data_resultado_pncp"),
        "cod_ibge": None,
        "data_extracao": extracted_at,
    }


def read_cod_ibges(portals_dir: Path = PORTALS_DIR) -> set[str]:
    """`cod_ibge` (7 dígitos) dos municípios do cadastro: o filtro da carga (a unidade do órgão é que localiza a compra)."""
    codes = {
        _digits((yaml.safe_load(path.read_text(encoding="utf-8")) or {}).get("cod_ibge"))
        for path in sorted(portals_dir.glob("*.yml"))
    }
    return {code for code in codes if len(code) == 7}


def read_first_year(portals_dir: Path = PORTALS_DIR) -> int:
    years = [
        int((yaml.safe_load(path.read_text(encoding="utf-8")) or {}).get("ano_inicial") or FIRST_YEAR)
        for path in sorted(portals_dir.glob("*.yml"))
    ]
    return max(FIRST_YEAR, min(years, default=FIRST_YEAR))


def _prefer_current(
    rows: dict[str, dict[str, str | None]], key: str, row: dict[str, str | None], current: bool
) -> None:
    if key not in rows or current:
        rows[key] = row


def load_month(
    engine: Engine,
    year: int,
    month: int,
    cod_ibges: set[str],
    heads: dict[str, RemoteFile | None],
    download: DownloadFn,
    work_dir: Path,
    schema: str = SCHEMA,
    now: Callable[[], datetime] = lambda: datetime.now(timezone.utc),
) -> dict[str, int]:
    """Baixa os três arquivos do mês, filtra cedo por cod_ibge do município e esfera municipal (`M`) e troca o mês em uma transação."""
    arquivo_origem = f"{year}_{month:02d}"
    extracted_at = now().isoformat()
    paths: dict[str, Path] = {}
    hashes: dict[str, str] = {}
    for kind in FILE_KINDS:
        url = source_url(kind, year, month)
        if heads.get(url) is None:
            continue
        paths[kind] = work_dir / f"{kind}_{arquivo_origem}.csv.zip"
        hashes[url] = download(url, paths[kind])

    kept: dict[str, dict[str, str | None]] = {}
    excluded: set[str] = set()
    invalid_ibge = 0
    for row in iter_zip_csv(paths["compra"]) if "compra" in paths else ():
        key = _clean(row, "numero_controle_PNCP")
        if not key or _clean(row, "orgao_entidade_esfera_id") != "M":
            continue
        ibge = _clean(row, "unidade_orgao_codigo_ibge")
        if ibge is None or len(ibge) != 7:
            invalid_ibge += 1
            continue
        if ibge not in cod_ibges:
            continue
        if _is_true(row.get("contratacao_excluida")):
            excluded.add(key)
            continue
        _prefer_current(kept, key, map_compra(row, extracted_at), _is_true(row.get("ind_atual")))
    excluded -= kept.keys()

    items: dict[tuple[str | None, str | None], dict[str, str | None]] = {}
    for row in iter_zip_csv(paths["compra_item"]) if "compra_item" in paths else ():
        parent = kept.get(_clean(row, "numero_controle_PNCP_compra") or "")
        if parent is not None:
            mapped = {**map_item(row, extracted_at), "cod_ibge": parent["cod_ibge"]}
            items[(mapped["numero_controle_pncp"], mapped["numero_item"])] = mapped

    results: dict[tuple[str | None, str | None, str | None], dict[str, str | None]] = {}
    for row in iter_zip_csv(paths["item_resultado"]) if "item_resultado" in paths else ():
        # resultado cancelado não conta como fornecedor vencedor
        parent = kept.get(_clean(row, "numero_controle_PNCP_compra") or "")
        if parent is not None and not _clean(row, "data_cancelamento_pncp"):
            mapped = {**map_resultado(row, extracted_at), "cod_ibge": parent["cod_ibge"]}
            results[(mapped["numero_controle_pncp"], mapped["numero_item"], mapped["sequencial_resultado"])] = mapped

    counts = {
        "compras": len(kept),
        "itens": len(items),
        "itens_resultados": len(results),
        "excluidas": len(excluded),
        "ibge_invalido": invalid_ibge,
    }
    controls = [
        {
            "url": url,
            "last_modified": head.last_modified if head else None,
            "content_length": head.content_length if head else None,
            "sha256": hashes.get(url),
            "linhas": str(
                counts[{"compra": "compras", "compra_item": "itens", "item_resultado": "itens_resultados"}[kind]]
            ),
            "carregado_em": extracted_at,
            "filtro": filter_signature(cod_ibges),
        }
        for kind in FILE_KINDS
        for url in [source_url(kind, year, month)]
        for head in [heads.get(url)]
        if head is not None
    ]
    replace_month(
        engine,
        arquivo_origem=arquivo_origem,
        compras=list(kept.values()),
        itens=list(items.values()),
        resultados=list(results.values()),
        excluded_keys=excluded,
        cod_ibges=cod_ibges,
        controls=controls,
        schema=schema,
    )
    return counts


def sync(
    engine: Engine,
    since: date,
    until: date,
    cod_ibges: set[str],
    head: HeadFn = http_head,
    download: DownloadFn = http_download,
    schema: str = SCHEMA,
    dry_run: bool = False,
    now: Callable[[], datetime] = lambda: datetime.now(timezone.utc),
) -> dict[str, Any]:
    """Atualiza o intervalo: HEAD de todos os meses, baixa só o que mudou. Falha de um mês não derruba os demais."""
    ensure_comprasgov_tables(engine, schema=schema)
    loaded = read_loaded_files(engine, schema=schema)
    signature = filter_signature(cod_ibges)
    summary: dict[str, Any] = {"baixados": [], "sem_mudanca": [], "indisponiveis": [], "falhas": [], "linhas": {}}
    with tempfile.TemporaryDirectory(prefix="comprasgov_") as tmp:
        for year, month in month_range(since, until):
            label = f"{year}_{month:02d}"
            try:
                heads = {source_url(kind, year, month): head(source_url(kind, year, month)) for kind in FILE_KINDS}
            except Exception as err:  # rede ou 5xx no HEAD: o mês fica para a próxima execução, os demais seguem
                logger.error("ComprasGov %s: HEAD falhou: %s", label, err)
                summary["falhas"].append(label)
                continue
            if heads[source_url("compra", year, month)] is None:
                summary["indisponiveis"].append(label)
                continue
            unchanged = all(
                remote is None or loaded.get(url) == (remote.last_modified, remote.content_length, signature)
                for url, remote in heads.items()
            )
            if unchanged:
                summary["sem_mudanca"].append(label)
                continue
            if dry_run:
                summary["baixados"].append(label)
                continue
            try:
                summary["linhas"][label] = load_month(
                    engine, year, month, cod_ibges, heads, download, Path(tmp), schema, now
                )
                summary["baixados"].append(label)
                logger.info("ComprasGov %s: %s", label, summary["linhas"][label])
            except Exception as err:  # transação do mês não confirmou; a próxima execução repete
                logger.error("ComprasGov %s falhou: %s", label, err)
                summary["falhas"].append(label)
            for leftover in Path(tmp).glob("*.zip"):
                leftover.unlink()
    return summary


def _parse_month(value: str) -> date:
    return datetime.strptime(value, "%Y-%m").date().replace(day=1)


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    parser = argparse.ArgumentParser(description="Carrega o repositório mensal do ComprasGov (PNCP) em raw_comprasgov")
    parser.add_argument("--desde", type=_parse_month, help="Primeiro mês (AAAA-MM); padrão: ano_inicial do cadastro")
    parser.add_argument("--ate", type=_parse_month, help="Último mês (AAAA-MM); padrão: mês corrente")
    parser.add_argument("--cod-ibge", help="Restringe a um município (código IBGE de 7 dígitos)")
    parser.add_argument("--dry-run", action="store_true", help="Só faz HEAD e lista os meses que seriam baixados")
    args = parser.parse_args()

    from elt.core.db import get_engine

    today = date.today()
    since = args.desde or date(read_first_year(), 1, 1)
    until = args.ate or today.replace(day=1)
    cod_ibges = {_digits(args.cod_ibge)} if args.cod_ibge else read_cod_ibges()
    logger.info(
        "ComprasGov: %d municípios, %s a %s%s", len(cod_ibges), since, until, " (dry-run)" if args.dry_run else ""
    )
    summary = sync(get_engine(), since, until, cod_ibges, dry_run=args.dry_run)
    logger.info(
        "ComprasGov resumo: %s",
        {key: (len(value) if isinstance(value, list) else value) for key, value in summary.items()},
    )
    if summary["falhas"]:
        raise SystemExit(f"meses com falha: {', '.join(summary['falhas'])}")


if __name__ == "__main__":
    main()
