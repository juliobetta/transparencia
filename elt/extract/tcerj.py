"""Extrator de contratos e licitações municipais da API aberta do TCE-RJ.

A API filtra pelo nome do ente (exato, sem diferença de caixa) e pagina por `inicio`/`limite`; o campo `Count` devolve
o tamanho da página, não o total, então a leitura segue até vir uma página menor que `limite`.
"""

from __future__ import annotations

import json
import logging
import time
import unicodedata
from collections.abc import Callable
from pathlib import Path
from typing import Any

import requests
import yaml

from elt.extract.errors import (
    ENTITY_AMBIGUOUS,
    ENTITY_NOT_MATCHED,
    SourceEntityError,
    SourceFormatError,
    SourceUnavailableError,
)

logger = logging.getLogger(__name__)

CONFIG_PATH = Path(__file__).resolve().parents[1] / "fontes" / "tcerj.yml"
BROWSER_USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/124.0.0.0 Safari/537.36"
)
# Pasta de saída, endpoint e chave da lista dentro da resposta.
DATASETS = {
    "tcerj_contratos": ("contratos_municipio", "Contratos"),
    "tcerj_licitacoes": ("licitacoes", "Licitacoes"),
}


class ResponseRowsRejected(Exception):
    """A API devolveu 422 porque a validação da própria resposta recusou registros da página.

    Corpo no formato `{"detail": [{"loc": ["response", "<Lista>", <posição>, "<Campo>"], "msg": ...}]}`. Não é problema
    do nome do ente nem do ano: um registro da fonte traz um campo nulo que o modelo de saída da API não aceita, e
    ela recusa a página inteira. A posição varia de consulta para consulta (a ordem depende de `limite`), então o
    registro não pode ser isolado por janela; a saída é pedir o ano inteiro com `jsonfull=true`.
    """

    def __init__(self, endpoint: str, rejected: list[tuple[int, str, str]]) -> None:
        super().__init__(f"{endpoint}: resposta recusada pela validação da API ({len(rejected)} registro(s))")
        self.endpoint = endpoint
        self.rejected = rejected  # (posição na página, campo, mensagem)


def _rejected_rows(response: Any) -> list[tuple[int, str, str]]:
    """Registros recusados no corpo de um 422 de validação de resposta; vazio quando o corpo é de outro tipo."""
    try:
        details = response.json()["detail"]
        rejected = [
            (int(item["loc"][2]), str(item["loc"][3]) if len(item["loc"]) > 3 else "", str(item.get("msg") or ""))
            for item in details
            if item["loc"][0] == "response" and isinstance(item["loc"][2], int)
        ]
    except (ValueError, KeyError, IndexError, TypeError, AttributeError):
        return []
    # Qualquer item de outro tipo (ex.: parâmetro inválido) torna o 422 um erro real, não um registro recusado.
    return rejected if details and len(rejected) == len(details) else []


def _json_body(response: Any) -> Any:
    """Corpo JSON; o `jsonfull` vem com BOM UTF-8, que o `json()` do requests não aceita."""
    try:
        return response.json()
    except ValueError:
        content = getattr(response, "content", b"")
        if not content.startswith(b"\xef\xbb\xbf"):
            raise
        return json.loads(content.decode("utf-8-sig"))


def load_config() -> dict[str, Any]:
    return yaml.safe_load(CONFIG_PATH.read_text(encoding="utf-8"))


def serves_uf(uf: str) -> bool:
    return uf.upper() in {value.upper() for value in load_config()["ufs"]}


def _normalize_entity(name: str) -> str:
    decomposed = unicodedata.normalize("NFKD", name)
    return "".join(char for char in decomposed if not unicodedata.combining(char)).strip().upper()


class TcerjExtractor:
    def __init__(
        self,
        base_url: str | None = None,
        page_size: int = 1000,
        max_retries: int = 4,
        timeout: int = 180,
        sleep: Callable[[float], None] = time.sleep,
        session: requests.Session | None = None,
    ) -> None:
        self.base_url = (base_url or load_config()["base_url"]).rstrip("/")
        self.page_size = page_size
        self.max_retries = max_retries
        self.timeout = timeout
        self._sleep = sleep
        self._http = session or requests
        # (conjunto, ente, ano) lidos pelo ano inteiro porque a API recusou a página: o relatório lista cada um.
        self.full_year_fallbacks: list[tuple[str, str, int]] = []

    def _get_page(self, endpoint: str, params: dict[str, Any]) -> Any:
        url = f"{self.base_url}/{endpoint}"
        headers = {"User-Agent": BROWSER_USER_AGENT, "Accept": "application/json"}
        last_error: Exception | None = None
        for attempt in range(1, self.max_retries + 1):
            try:
                response = self._http.get(url, params=params, headers=headers, timeout=self.timeout)
                if response.status_code == 200:
                    return _json_body(response)
                if response.status_code == 429 or response.status_code >= 500:
                    last_error = SourceUnavailableError(f"HTTP {response.status_code} em {endpoint}")
                else:
                    if response.status_code == 422 and (rejected := _rejected_rows(response)):
                        raise ResponseRowsRejected(endpoint, rejected)
                    # 4xx (exceto 429) não melhora com nova tentativa.
                    response.raise_for_status()
                    raise SourceUnavailableError(f"HTTP {response.status_code} inesperado em {endpoint}")
            except (requests.ConnectionError, requests.Timeout) as exc:
                last_error = exc
            wait = 2**attempt
            logger.warning(
                "Attempt %d/%d failed for %s (%s); waiting %ds", attempt, self.max_retries, url, last_error, wait
            )
            self._sleep(wait)
        raise SourceUnavailableError(f"{endpoint} sem resposta após {self.max_retries} tentativas") from last_error

    def _fetch_paginated(self, dataset: str, entity: str, year: int) -> list[dict[str, Any]]:
        endpoint, list_key = DATASETS[dataset]
        rows: list[dict[str, Any]] = []
        offset = 0
        while True:
            payload = self._get_page(
                endpoint, {"municipio": entity, "ano": year, "inicio": offset, "limite": self.page_size}
            )
            if not isinstance(payload, dict) or not isinstance(payload.get(list_key), list):
                raise SourceFormatError(f"resposta de {endpoint} sem a lista {list_key!r}")
            page = payload[list_key]
            rows.extend(page)
            if len(page) < self.page_size:
                return rows
            offset += self.page_size

    def _fetch_full_year(self, dataset: str, entity: str, year: int) -> list[dict[str, Any]]:
        """O ano inteiro numa chamada (`jsonfull=true`: sem paginação e sem a validação que recusa a página)."""
        endpoint, list_key = DATASETS[dataset]
        payload = self._get_page(endpoint, {"municipio": entity, "ano": year, "jsonfull": "true"})
        rows = payload.get(list_key) if isinstance(payload, dict) else payload
        if not isinstance(rows, list) or not all(isinstance(row, dict) for row in rows):
            raise SourceFormatError(f"resposta de {endpoint} (jsonfull) sem a lista de registros")
        return rows

    def fetch_year(self, dataset: str, entity: str, year: int) -> list[dict[str, Any]]:
        try:
            return self._fetch_paginated(dataset, entity, year)
        except ResponseRowsRejected as err:
            logger.warning(
                "%s / %s / %d: a API recusou a página por campo nulo (%s); lendo o ano inteiro com jsonfull",
                err.endpoint,
                entity,
                year,
                ", ".join(sorted({field or "?" for _, field, _ in err.rejected})),
            )
            self.full_year_fallbacks.append((dataset, entity, year))
            return self._fetch_full_year(dataset, entity, year)

    def extract(self, entity: str, years: list[int]) -> dict[str, dict[int, list[dict[str, Any]]]]:
        """Linhas por conjunto e ano (ano vazio vira lista vazia). Ente ambíguo ou sem correspondência não devolve nada."""
        minimum_year = int(load_config()["ano_minimo"])
        eligible_years = [year for year in years if year >= minimum_year]
        expected = _normalize_entity(entity)
        result = {
            dataset: {year: self.fetch_year(dataset, entity, year) for year in eligible_years} for dataset in DATASETS
        }
        returned = {
            _normalize_entity(str(row.get("Ente") or ""))
            for by_year in result.values()
            for rows in by_year.values()
            for row in rows
        }
        if not returned:
            raise SourceEntityError(
                ENTITY_NOT_MATCHED, f"nenhum registro para o ente {entity!r} nos anos {eligible_years}"
            )
        if returned != {expected}:
            raise SourceEntityError(
                ENTITY_AMBIGUOUS, f"o ente {entity!r} devolveu registros de outros entes: {sorted(returned)}"
            )
        return result
