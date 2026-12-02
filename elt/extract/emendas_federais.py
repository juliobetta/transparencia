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
from collections.abc import Callable, Hashable, Sequence
from dataclasses import dataclass
from datetime import date
from pathlib import Path
from typing import Any

import requests
import yaml

from elt.core.file_lock import file_lock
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


def _scan_rows(
    archive: zipfile.ZipFile, dataset: str, route: Callable[[dict[str, str]], Hashable | None]
) -> tuple[dict[Hashable, list[dict[str, str]]], str]:
    """Lê o CSV uma única vez, em streaming (o arquivo nacional não cabe em lista), agrupando por chave de `route`.

    `route` devolve a chave da cidade dona da linha, ou `None` para descartá-la. Devolve também a data do arquivo.
    Coluna ou arquivo ausente é formato_mudou.
    """
    spec = load_config()["arquivos"][dataset]
    try:
        info = archive.getinfo(spec["nome"])
    except KeyError as exc:
        raise SourceFormatError(f"arquivo {spec['nome']!r} ausente do zip de emendas") from exc
    grouped: dict[Hashable, list[dict[str, str]]] = {}
    with archive.open(info) as raw:
        reader = csv.DictReader(io.TextIOWrapper(raw, encoding=ENCODING, newline=""), delimiter=DELIMITER)
        missing = [column for column in spec["colunas"] if column not in (reader.fieldnames or [])]
        if missing:
            raise SourceFormatError(f"{spec['nome']} sem as colunas {missing}")
        for row in reader:
            key = route(row)
            if key is not None:
                grouped.setdefault(key, []).append(row)
    year, month, day = info.date_time[:3]
    return grouped, f"{year:04d}-{month:02d}-{day:02d}"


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


@dataclass(frozen=True)
class City:
    """Município do cadastro: o principal casa por código IBGE; os demais conjuntos, por UF e nome."""

    ibge_code: str
    name: str
    state: str


def extract_all(
    zip_path: Path, cities: Sequence[City], minimum_year: int | None = None
) -> dict[str, dict[str, Any] | None]:
    """Linhas de todas as cidades em uma única leitura de cada CSV; chave é o código IBGE.

    O ano do pagamento (`Ano/Mês` em PorFavorecido) decide o recorte; o principal vem por código IBGE e os planos por
    UF e nome, sem filtro de ano da emenda (o mart descarta emenda antiga sem pagamento no período).
    Cidade sem nenhuma linha nos dois conjuntos principais (nome do cadastro não casa com a fonte) vale `None`.
    """
    config = load_config()
    first_year = int(minimum_year if minimum_year is not None else config["ano_minimo"])
    accepted_types = set(config["tipos_favorecido_aceitos"])
    by_code = {str(city.ibge_code): city for city in cities}
    by_state_name = {(city.state.upper(), normalize_name(city.name)): str(city.ibge_code) for city in cities}
    by_location = {f"{normalize_name(city.name)} - {city.state.upper()}": str(city.ibge_code) for city in cities}
    try:
        archive_context = zipfile.ZipFile(zip_path)
    except zipfile.BadZipFile as exc:
        raise SourceFormatError(f"o zip de emendas não abre: {exc}") from exc
    with archive_context as archive:
        principal_rows, file_date = _scan_rows(
            archive,
            "principal",
            lambda row: code if (code := row["Código Município IBGE"].strip()) in by_code else None,
        )
        in_city, _ = _scan_rows(
            archive,
            "por_favorecido",
            lambda row: (
                by_state_name.get((row["UF Favorecido"].strip().upper(), normalize_name(row["Município Favorecido"])))
                if _leading_year(row["Ano/Mês"]) >= first_year
                else None
            ),
        )
        plan_rows, _ = _scan_rows(
            archive,
            "plano_transferencia_especial",
            lambda row: by_state_name.get(
                (row["UF do Beneficiário"].strip().upper(), normalize_name(row["Beneficiário"]))
            ),
        )
        # Convênios e parcerias (objeto do repasse): arquivos nacionais, recortados pelo município e pelo ano.
        agreement_rows, _ = _scan_rows(
            archive,
            "convenios",
            lambda row: (
                by_location.get(normalize_name(row["Localidade do gasto"]))
                if _trailing_year(row["Data Publicação Convênio"]) >= first_year
                else None
            ),
        )
        partnership_rows, _ = _scan_rows(
            archive,
            "parcerias",
            lambda row: (
                by_state_name.get((row["UF"].strip().upper(), normalize_name(row["Município"])))
                if _trailing_year(row["Início Período Execução"]) >= first_year
                else None
            ),
        )

    def stamped(rows: list[dict[str, str]]) -> list[dict[str, str]]:
        return [{**row, "data_arquivo": file_date} for row in rows]

    def result_of(code: str) -> dict[str, Any] | None:
        principal_city = principal_rows.get(code, [])
        favorecido_city = in_city.get(code, [])
        if not principal_city and not favorecido_city:
            return None
        principal = stamped(principal_city)
        favorecido = stamped([row for row in favorecido_city if row["Tipo Favorecido"] in accepted_types])
        return {
            "principal": principal,
            "por_favorecido": favorecido,
            "plano_transferencia_especial": stamped(plan_rows.get(code, [])),
            "convenios": stamped(agreement_rows.get(code, [])),
            "parcerias": stamped(partnership_rows.get(code, [])),
            "data_arquivo": file_date,
            "favorecidos_fora_do_raw": len(favorecido_city) - len(favorecido),
            "linhas_sem_codigo_de_emenda": sum(
                not _has_emenda_code(row["Código da Emenda"]) for row in [*principal, *favorecido]
            ),
        }

    return {code: result_of(code) for code in by_code}


def extract(
    zip_path: Path, state: str, city: str, ibge_code: int | str, minimum_year: int | None = None
) -> dict[str, Any]:
    """Linhas de um município: `extract_all` com uma cidade só. Sem linhas, o nome do cadastro não casa com a fonte."""
    result = extract_all(zip_path, [City(str(ibge_code), city, state)], minimum_year)[str(ibge_code)]
    if result is None:
        first_year = int(minimum_year if minimum_year is not None else load_config()["ano_minimo"])
        raise SourceEntityError(
            ENTITY_NOT_MATCHED, f"nenhuma emenda para {city!r}/{state.upper()} (IBGE {ibge_code}) desde {first_year}"
        )
    return result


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
    # Trava de arquivo: com dois processos pedindo o zip do dia, só um baixa; o outro espera e reaproveita.
    with file_lock(target):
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
    for old in [
        *cache_dir.glob("emendas_*.zip"),
        *cache_dir.glob("emendas_*.zip.*.part"),
        *cache_dir.glob("emendas_*.zip.lock"),
    ]:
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
