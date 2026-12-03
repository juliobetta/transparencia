"""Sondagem de volume da API SICONFI/MSC (Story 28.21b): passos 0 e 1 do plano aprovado, só leitura.

Passo 0: 3 GETs de documentação (5 s entre pedidos). Passo 1: MSC serial de uma cidade do cadastro, 12 meses
fechados consecutivos, uma página por mês (2 s entre pedidos). Parada imediata e definitiva no dia em HTTP 429, 403,
queda de conexão, 2 timeouts seguidos ou 2º 5xx no passo (um 5xx isolado repete uma vez após 30 s).
Os passos 2 a 4 (concorrência) não existem aqui: exigem aprovação própria.
"""

import json
import sys
import time
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any

import requests
from elt.extract.siconfi_msc import SICONFI_BASE_URL

BROWSER_USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/124.0.0.0 Safari/537.36"
)
DOCUMENTATION_URLS = (
    "https://apidatalake.tesouro.gov.br/docs/siconfi/",
    "https://apidatalake.tesouro.gov.br/ords/siconfi/tt/",
    "https://apidatalake.tesouro.gov.br/ords/siconfi/open-api-catalog/",
)
DOCUMENTATION_PAUSE_SECONDS = 5
MSC_PAUSE_SECONDS = 2
BETWEEN_STEPS_SECONDS = 60
SERVER_ERROR_RETRY_SECONDS = 30
MSC_REQUEST_COUNT = 12
PAGE_LIMIT = 5000
TIMEOUT_SECONDS = 60
BLOCKING_STATUSES = (403, 429)
LIMIT_HEADER_HINTS = ("ratelimit", "rate-limit", "retry-after", "x-rate", "limit", "remaining")


class ProbeStopped(Exception):
    """Bloqueio ou erro que encerra a sondagem no dia."""


def closed_months(today: date, count: int) -> list[tuple[int, int]]:
    """Os `count` meses fechados antes do mês corrente, do mais antigo para o mais novo."""
    index = today.year * 12 + today.month - 1
    positions = [divmod(index - offset, 12) for offset in range(count, 0, -1)]
    return [(year, month_zero + 1) for year, month_zero in positions]


def limit_headers(headers: Any) -> dict[str, str]:
    return {k: v for k, v in headers.items() if any(hint in k.lower() for hint in LIMIT_HEADER_HINTS)}


class Prober:
    def __init__(self, log_path: Path, sleep=time.sleep) -> None:
        self.log_path = log_path
        self.sleep = sleep
        self.session_headers = {"User-Agent": BROWSER_USER_AGENT, "Accept": "application/json, text/html"}
        self.step = ""
        self.consecutive_timeouts = 0
        self.server_errors = 0

    def log(self, record: dict[str, Any]) -> None:
        record = {"timestamp": datetime.now(timezone.utc).isoformat(), "step": self.step, **record}
        with self.log_path.open("a", encoding="utf-8") as handle:
            handle.write(json.dumps(record, ensure_ascii=False) + "\n")

    def get(self, url: str, params: dict[str, Any] | None = None) -> dict[str, Any]:
        """Um GET com log; aplica as regras de parada. Devolve o registro (status, latência, corpo json se houver)."""
        attempt = 0
        while True:
            attempt += 1
            started = time.monotonic()
            try:
                response = requests.get(url, params=params, headers=self.session_headers, timeout=TIMEOUT_SECONDS)
            except requests.Timeout:
                self.consecutive_timeouts += 1
                self.log({"url": url, "status": "timeout", "latency_seconds": round(time.monotonic() - started, 3)})
                if self.consecutive_timeouts >= 2:
                    raise ProbeStopped("2 timeouts seguidos") from None
                return {"status": "timeout"}
            except requests.RequestException as err:
                self.log({"url": url, "status": "000", "error": type(err).__name__})
                raise ProbeStopped(f"000: conexão recusada ou cortada ({type(err).__name__})") from err
            self.consecutive_timeouts = 0
            latency = round(time.monotonic() - started, 3)
            record: dict[str, Any] = {
                "url": url,
                "params": params,
                "status": response.status_code,
                "latency_seconds": latency,
                "bytes": len(response.content),
                "limit_headers": limit_headers(response.headers),
                "retry_after": response.headers.get("Retry-After"),
                "attempt": attempt,
            }
            self.log(record)
            if response.status_code in BLOCKING_STATUSES:
                raise ProbeStopped(f"HTTP {response.status_code}")
            if response.status_code >= 500:
                self.server_errors += 1
                if self.server_errors >= 2:
                    raise ProbeStopped(f"2º HTTP {response.status_code} no passo")
                self.sleep(SERVER_ERROR_RETRY_SECONDS)
                continue
            if response.status_code >= 400 and response.status_code != 404:
                raise ProbeStopped(f"HTTP {response.status_code} inesperado")
            body: dict[str, Any] = {}
            if "json" in response.headers.get("Content-Type", ""):
                body = response.json()
            return {**record, "body": body}

    def start_step(self, name: str) -> None:
        self.step = name
        self.consecutive_timeouts = 0
        self.server_errors = 0

    def step_documentation(self) -> None:
        self.start_step("0")
        for position, url in enumerate(DOCUMENTATION_URLS):
            if position:
                self.sleep(DOCUMENTATION_PAUSE_SECONDS)
            self.get(url)

    def step_msc_serial(self, ibge: int, months: list[tuple[int, int]]) -> dict[str, Any]:
        self.start_step("1")
        started = time.monotonic()
        total_rows = 0
        latencies: list[float] = []
        for position, (year, month) in enumerate(months):
            if position:
                self.sleep(MSC_PAUSE_SECONDS)
            params = {
                "id_ente": ibge,
                "an_referencia": str(year),
                "me_referencia": str(month),
                "co_tipo_matriz": "MSCC",
                "classe_conta": 1,
                "id_tv": "ending_balance",
                "offset": 0,
                "limit": PAGE_LIMIT,
            }
            result = self.get(SICONFI_BASE_URL, params)
            items = (result.get("body") or {}).get("items", [])
            total_rows += len(items)
            if "latency_seconds" in result:
                latencies.append(result["latency_seconds"])
            self.log(
                {
                    "event": "month",
                    "year": year,
                    "month": month,
                    "rows": len(items),
                    "has_more": (result.get("body") or {}).get("hasMore"),
                }
            )
        summary = {
            "event": "summary",
            "ibge": ibge,
            "requests": len(months),
            "rows": total_rows,
            "wall_seconds": round(time.monotonic() - started, 1),
            "mean_latency_seconds": round(sum(latencies) / len(latencies), 2) if latencies else None,
            "max_latency_seconds": max(latencies, default=None),
        }
        self.log(summary)
        return summary


def main(argv: list[str]) -> int:
    if len(argv) != 2 or not argv[1].isdigit():
        print("uso: sondar_siconfi.py <cod_ibge da cidade>", file=sys.stderr)
        return 2
    ibge = int(argv[1])
    today = date.today()
    log_path = Path("data/rodadas") / f"sondagem-siconfi-{today:%Y%m%d}.jsonl"
    stop_marker = log_path.with_suffix(".parada")
    if stop_marker.exists():
        print(f"sondagem já parou hoje ({stop_marker.read_text().strip()}); sem nova tentativa no dia", file=sys.stderr)
        return 3
    log_path.parent.mkdir(parents=True, exist_ok=True)
    prober = Prober(log_path)
    try:
        prober.step_documentation()
        prober.sleep(BETWEEN_STEPS_SECONDS)
        summary = prober.step_msc_serial(ibge, closed_months(today, MSC_REQUEST_COUNT))
    except ProbeStopped as stop:
        reason = f"passo {prober.step}: {stop}"
        prober.log({"event": "stopped", "reason": reason})
        stop_marker.write_text(reason + "\n")
        print(f"PARADA: {reason}", file=sys.stderr)
        return 1
    print(json.dumps(summary, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
