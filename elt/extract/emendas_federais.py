"""Extrator das emendas parlamentares federais: zip aberto da CGU com vários CSV (latin1, `;`, decimal com vírgula).

A parcela do município vem de `PorFavorecido` (só tem UF e nome do município, sem código IBGE); o arquivo principal
só entra quando a localidade da emenda é o município pelo código IBGE do cadastro. O filtro roda na leitura: o raw
nunca guarda o arquivo nacional nem favorecido pessoa física.
"""

from __future__ import annotations

import csv
import io
import logging
import os
import time
import unicodedata
import zipfile
from collections.abc import Callable
from datetime import date
from pathlib import Path
from typing import Any

import requests
import yaml

from elt.extract.errors import (
    ENTITY_NOT_MATCHED,
    SourceEntityError,
    SourceFormatError,
    SourceUnavailableError,
)

logger = logging.getLogger(__name__)

CONFIG_PATH = Path(__file__).resolve().parents[1] / "fontes" / "emendas_federais.yml"
BROWSER_USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/124.0.0.0 Safari/537.36"
)
ENCODING = "latin1"
DELIMITER = ";"
CHUNK_SIZE = 1024 * 1024
EMENDA_CODE_LENGTH = 12
CACHE_DIR = Path(__file__).resolve().parents[2] / "data" / "cache" / "emendas_federais"


def load_config() -> dict[str, Any]:
    return yaml.safe_load(CONFIG_PATH.read_text(encoding="utf-8"))


def normalize_name(name: str) -> str:
    decomposed = unicodedata.normalize("NFKD", name)
    return " ".join("".join(char for char in decomposed if not unicodedata.combining(char)).upper().split())


def download_zip(
    destination: Path,
    url: str | None = None,
    max_retries: int = 4,
    timeout: int = 300,
    sleep: Callable[[float], None] = time.sleep,
    session: requests.Session | None = None,
) -> Path:
    """Baixa o zip em disco (cerca de 50 MB). 4xx falha direto; 429, 5xx e rede têm nova tentativa com espera."""
    target_url = url or load_config()["url_zip"]
    http = session or requests
    last_error: Exception | None = None
    for attempt in range(1, max_retries + 1):
        try:
            response = http.get(target_url, headers={"User-Agent": BROWSER_USER_AGENT}, timeout=timeout, stream=True)
            if response.status_code == 200:
                with destination.open("wb") as handle:
                    for chunk in response.iter_content(CHUNK_SIZE):
                        handle.write(chunk)
                return destination
            if response.status_code == 429 or response.status_code >= 500:
                last_error = SourceUnavailableError(f"HTTP {response.status_code} no zip de emendas")
            else:
                response.raise_for_status()
                raise SourceUnavailableError(f"HTTP {response.status_code} inesperado no zip de emendas")
        except (requests.ConnectionError, requests.Timeout) as exc:
            last_error = exc
        wait = 2**attempt
        logger.warning(
            "Attempt %d/%d failed for %s (%s); waiting %ds", attempt, max_retries, target_url, last_error, wait
        )
        sleep(wait)
    raise SourceUnavailableError(f"zip de emendas sem resposta após {max_retries} tentativas") from last_error


def _filtered_rows(
    archive: zipfile.ZipFile, dataset: str, keep: Callable[[dict[str, str]], bool]
) -> tuple[list[dict[str, str]], str]:
    """Linhas do CSV que passam em `keep`, lidas em streaming (o arquivo nacional não cabe em lista), e a data do arquivo.

    Coluna ou arquivo ausente é formato_mudou.
    """
    spec = load_config()["arquivos"][dataset]
    try:
        info = archive.getinfo(spec["nome"])
    except KeyError as exc:
        raise SourceFormatError(f"arquivo {spec['nome']!r} ausente do zip de emendas") from exc
    with archive.open(info) as raw:
        reader = csv.DictReader(io.TextIOWrapper(raw, encoding=ENCODING, newline=""), delimiter=DELIMITER)
        missing = [column for column in spec["colunas"] if column not in (reader.fieldnames or [])]
        if missing:
            raise SourceFormatError(f"{spec['nome']} sem as colunas {missing}")
        rows = [row for row in reader if keep(row)]
    year, month, day = info.date_time[:3]
    return rows, f"{year:04d}-{month:02d}-{day:02d}"


def _leading_year(text: str) -> int:
    """Ano nos 4 primeiros dígitos ("202503", "202511110001"); texto livre como "Sem informação" vira 0."""
    head = text.strip()[:4]
    return int(head) if head.isdigit() and len(head) == 4 else 0


def _trailing_year(date_text: str) -> int:
    """Ano de uma data dd/mm/aaaa; texto que não é data vira 0."""
    tail = date_text.strip()[-4:]
    return int(tail) if tail.isdigit() and len(tail) == 4 else 0


def _has_emenda_code(code: str) -> bool:
    return len(code.strip()) == EMENDA_CODE_LENGTH and code.strip().isdigit()


def extract(
    zip_path: Path, state: str, city: str, ibge_code: int | str, minimum_year: int | None = None
) -> dict[str, Any]:
    """Linhas do município por conjunto, mais `data_arquivo` e a contagem de favorecidos fora do raw.

    O ano do pagamento (`Ano/Mês` em PorFavorecido) decide o recorte; o principal vem por código IBGE e os planos por
    UF e nome, sem filtro de ano da emenda (o mart descarta emenda antiga sem pagamento no período).
    Sem nenhuma linha do município nos dois conjuntos principais, o nome do cadastro não casa com a fonte.
    """
    config = load_config()
    first_year = int(minimum_year if minimum_year is not None else config["ano_minimo"])
    accepted_types = set(config["tipos_favorecido_aceitos"])
    expected_name = normalize_name(city)
    expected_state = state.upper()
    try:
        archive_context = zipfile.ZipFile(zip_path)
    except zipfile.BadZipFile as exc:
        raise SourceFormatError(f"o zip de emendas não abre: {exc}") from exc
    with archive_context as archive:
        principal_rows, file_date = _filtered_rows(
            archive, "principal", lambda row: row["Código Município IBGE"].strip() == str(ibge_code)
        )
        in_city, _ = _filtered_rows(
            archive,
            "por_favorecido",
            lambda row: (
                row["UF Favorecido"].strip().upper() == expected_state
                and normalize_name(row["Município Favorecido"]) == expected_name
                and _leading_year(row["Ano/Mês"]) >= first_year
            ),
        )
        plan_rows, _ = _filtered_rows(
            archive,
            "plano_transferencia_especial",
            lambda row: (
                row["UF do Beneficiário"].strip().upper() == expected_state
                and normalize_name(row["Beneficiário"]) == expected_name
            ),
        )
        # Convênios e parcerias (objeto do repasse): arquivos nacionais, recortados pelo município e pelo ano.
        expected_location = f"{expected_name} - {expected_state}"
        agreement_rows, _ = _filtered_rows(
            archive,
            "convenios",
            lambda row: (
                normalize_name(row["Localidade do gasto"]) == expected_location
                and _trailing_year(row["Data Publicação Convênio"]) >= first_year
            ),
        )
        partnership_rows, _ = _filtered_rows(
            archive,
            "parcerias",
            lambda row: (
                row["UF"].strip().upper() == expected_state
                and normalize_name(row["Município"]) == expected_name
                and _trailing_year(row["Início Período Execução"]) >= first_year
            ),
        )

    principal = [{**row, "data_arquivo": file_date} for row in principal_rows]
    favorecido = [{**row, "data_arquivo": file_date} for row in in_city if row["Tipo Favorecido"] in accepted_types]
    plans = [{**row, "data_arquivo": file_date} for row in plan_rows]
    agreements = [{**row, "data_arquivo": file_date} for row in agreement_rows]
    partnerships = [{**row, "data_arquivo": file_date} for row in partnership_rows]
    if not principal and not in_city:
        raise SourceEntityError(
            ENTITY_NOT_MATCHED, f"nenhuma emenda para {city!r}/{expected_state} (IBGE {ibge_code}) desde {first_year}"
        )
    return {
        "principal": principal,
        "por_favorecido": favorecido,
        "plano_transferencia_especial": plans,
        "convenios": agreements,
        "parcerias": partnerships,
        "data_arquivo": file_date,
        "favorecidos_fora_do_raw": len(in_city) - len(favorecido),
        "linhas_sem_codigo_de_emenda": sum(
            not _has_emenda_code(row["Código da Emenda"]) for row in [*principal, *favorecido]
        ),
    }


def _is_valid_zip(path: Path) -> bool:
    return path.exists() and path.stat().st_size > 0 and zipfile.is_zipfile(path)


def fetch_zip(cache_dir: Path = CACHE_DIR, today: date | None = None, **download_options: Any) -> Path:
    """Zip do dia em disco: a primeira execução baixa e as seguintes (outros portais) reaproveitam.

    A fonte é semanal, então um arquivo por dia basta; os de dias anteriores (e `.part` órfão) são apagados. O
    download vai para um `.part` com nome único do processo e só vira o zip do dia depois de validado, então um corpo
    truncado nunca fica no cache. Cache do dia inválido é descartado e baixado de novo; zip baixado inválido é
    formato_mudou. Para forçar novo download no mesmo dia, apague o arquivo do dia.
    """
    cache_dir.mkdir(parents=True, exist_ok=True)
    target = cache_dir / f"emendas_{(today or date.today()).isoformat()}.zip"
    if target.exists() and not _is_valid_zip(target):
        logger.warning("Cached zip %s is not a valid zip; downloading again", target.name)
        target.unlink()
    if not target.exists():
        partial = cache_dir / f"{target.name}.{os.getpid()}.part"
        try:
            download_zip(partial, **download_options)
            if not _is_valid_zip(partial):
                raise SourceFormatError(
                    "o zip de emendas baixado não é um zip válido (corpo truncado ou outro formato)"
                )
            os.replace(partial, target)
        finally:
            partial.unlink(missing_ok=True)
    for old in [*cache_dir.glob("emendas_*.zip"), *cache_dir.glob("emendas_*.zip.*.part")]:
        if not old.name.startswith(target.name):
            old.unlink(missing_ok=True)
    return target


def extract_to_directory(state: str, city: str, ibge_code: int | str) -> dict[str, Any]:
    """Extrai do zip do dia; se o zip em cache não abrir, descarta e baixa de novo uma única vez."""
    path = fetch_zip()
    try:
        return extract(path, state, city, ibge_code)
    except SourceFormatError as exc:
        if not isinstance(exc.__cause__, zipfile.BadZipFile):
            raise
        path.unlink(missing_ok=True)
        return extract(fetch_zip(), state, city, ibge_code)
