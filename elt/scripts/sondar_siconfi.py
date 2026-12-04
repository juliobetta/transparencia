"""Sondagem de volume da API SICONFI/MSC (Story 28.21b): passos 0 a 3 e 5 do plano aprovado, só leitura.

Passo 0: 3 GETs de documentação (5 s entre pedidos). Passo 1: MSC serial de uma cidade do cadastro, 12 meses
fechados consecutivos, uma página por mês (2 s entre pedidos). Parada imediata e definitiva no dia em HTTP 429, 403,
queda de conexão, 2 timeouts seguidos ou 2º 5xx no passo (um 5xx isolado repete uma vez após 30 s).
Passos 2 e 3: MSC com 3 e 5 simultâneas (5 rodadas, 5 s entre rodadas), cidade-mês nunca repetido. Passo 5: só
documentação e metadados do SIOPE (Olinda) e do BNAFAR, 10 s entre pedidos. O passo 4 (acima de 8) não existe aqui.
"""

import argparse
import json
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor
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
ROUND_PAUSE_SECONDS = 5
ROUND_COUNT = 5
CONCURRENT_STEPS = {"2": 3, "3": 5}
METADATA_PAUSE_SECONDS = 10
METADATA_URLS = (
    "https://www.gov.br/fnde/pt-br/acesso-a-informacao/dados-abertos/tutorial-sistema-olinda",
    "https://www.fnde.gov.br/olinda-ide/servico/DADOS_ABERTOS_SIOPE/versao/v1/",
    "https://www.fnde.gov.br/olinda-ide/servico/DADOS_ABERTOS_SIOPE/versao/v1/odata/$metadata",
    "https://apidadosabertos.saude.gov.br/",
    "https://apidadosabertos.saude.gov.br/v1/swagger.json",
    "https://dadosabertos.saude.gov.br/api/3/action/package_search?q=bnafar&rows=1",
)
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


def msc_params(ibge: int, year: int, month: int) -> dict[str, Any]:
    return {
        "id_ente": ibge,
        "an_referencia": str(year),
        "me_referencia": str(month),
        "co_tipo_matriz": "MSCC",
        "classe_conta": 1,
        "id_tv": "ending_balance",
        "offset": 0,
        "limit": PAGE_LIMIT,
    }


def plan_city_months(cities: list[int], months: list[tuple[int, int]], count: int) -> list[tuple[int, int, int]]:
    """`count` pedidos (cidade, ano, mês) com cidades todas distintas; meses alternados entre os disponíveis."""
    if len(cities) < count:
        raise ValueError(f"faltam cidades: {len(cities)} para {count} pedidos")
    return [(city, *months[position % len(months)]) for position, city in enumerate(cities[:count])]


class Prober:
    def __init__(self, log_path: Path, sleep=time.sleep) -> None:
        self.log_path = log_path
        self.sleep = sleep
        self.session_headers = {"User-Agent": BROWSER_USER_AGENT, "Accept": "application/json, text/html"}
        self.step = ""
        self.consecutive_timeouts = 0
        self.server_errors = 0
        self.lock = threading.Lock()
        self.stop_reason: str | None = None

    def log(self, record: dict[str, Any]) -> None:
        record = {"timestamp": datetime.now(timezone.utc).isoformat(), "step": self.step, **record}
        with self.lock:
            with self.log_path.open("a", encoding="utf-8") as handle:
                handle.write(json.dumps(record, ensure_ascii=False) + "\n")

    def halt(self, reason: str) -> ProbeStopped:
        """Registra a primeira causa de parada: pedidos em voo terminam, nenhum novo sai."""
        with self.lock:
            self.stop_reason = self.stop_reason or reason
        return ProbeStopped(reason)

    def get(self, url: str, params: dict[str, Any] | None = None) -> dict[str, Any]:
        """Um GET com log; aplica as regras de parada. Devolve o registro (status, latência, corpo json se houver)."""
        attempt = 0
        while True:
            if self.stop_reason:
                raise ProbeStopped(self.stop_reason)
            attempt += 1
            started = time.monotonic()
            try:
                response = requests.get(url, params=params, headers=self.session_headers, timeout=TIMEOUT_SECONDS)
            except requests.Timeout:
                with self.lock:
                    self.consecutive_timeouts += 1
                    consecutive = self.consecutive_timeouts
                self.log({"url": url, "status": "timeout", "latency_seconds": round(time.monotonic() - started, 3)})
                if consecutive >= 2:
                    raise self.halt("2 timeouts seguidos") from None
                return {"status": "timeout"}
            except requests.RequestException as err:
                self.log({"url": url, "status": "000", "error": type(err).__name__})
                raise self.halt(f"000: conexão recusada ou cortada ({type(err).__name__})") from err
            with self.lock:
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
                raise self.halt(f"HTTP {response.status_code}")
            if response.status_code >= 500:
                with self.lock:
                    self.server_errors += 1
                    server_errors = self.server_errors
                if server_errors >= 2:
                    raise self.halt(f"2º HTTP {response.status_code} no passo")
                self.sleep(SERVER_ERROR_RETRY_SECONDS)
                continue
            if response.status_code >= 400 and response.status_code != 404:
                raise self.halt(f"HTTP {response.status_code} inesperado")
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
            result = self.get(SICONFI_BASE_URL, msc_params(ibge, year, month))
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

    def step_msc_concurrent(
        self, name: str, requests_plan: list[tuple[int, int, int]], concurrency: int
    ) -> dict[str, Any]:
        """Rodadas de `concurrency` pedidos simultâneos; ao parar, a rodada em curso termina e nenhuma outra sai."""
        self.start_step(name)
        started = time.monotonic()
        rounds = [requests_plan[i : i + concurrency] for i in range(0, len(requests_plan), concurrency)]
        latencies: list[float] = []
        total_rows = 0

        def fetch(item: tuple[int, int, int]) -> dict[str, Any]:
            ibge, year, month = item
            result = self.get(SICONFI_BASE_URL, msc_params(ibge, year, month))
            items = (result.get("body") or {}).get("items", [])
            self.log({"event": "city_month", "ibge": ibge, "year": year, "month": month, "rows": len(items)})
            return {"rows": len(items), "latency": result.get("latency_seconds")}

        for position, round_items in enumerate(rounds):
            if position:
                self.sleep(ROUND_PAUSE_SECONDS)
            with ThreadPoolExecutor(max_workers=concurrency) as pool:
                futures = [pool.submit(fetch, item) for item in round_items]
            if self.stop_reason:
                raise ProbeStopped(self.stop_reason)
            for future in futures:
                future.result()
            for future in futures:
                total_rows += future.result()["rows"]
                if future.result()["latency"] is not None:
                    latencies.append(future.result()["latency"])
        summary = {
            "event": "summary",
            "concurrency": concurrency,
            "requests": len(requests_plan),
            "rows": total_rows,
            "wall_seconds": round(time.monotonic() - started, 1),
            "mean_latency_seconds": round(sum(latencies) / len(latencies), 2) if latencies else None,
            "max_latency_seconds": max(latencies, default=None),
        }
        self.log(summary)
        return summary

    def step_metadata(self) -> dict[str, Any]:
        self.start_step("5")
        statuses = []
        for position, url in enumerate(METADATA_URLS):
            if position:
                self.sleep(METADATA_PAUSE_SECONDS)
            statuses.append({"url": url, "status": self.get(url).get("status")})
        summary = {"event": "summary", "requests": len(METADATA_URLS), "statuses": statuses}
        self.log(summary)
        return summary


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--cidades", required=True, help="cod_ibge do cadastro com raw MSC, separados por vírgula")
    parser.add_argument("--passos", default="0,1", help="passos a rodar, ex.: 2,3,5")
    args = parser.parse_args(argv[1:])
    cities = [int(code) for code in args.cidades.split(",")]
    steps = args.passos.split(",")
    today = date.today()
    log_path = Path("data/rodadas") / f"sondagem-siconfi-{today:%Y%m%d}.jsonl"
    stop_marker = log_path.with_suffix(".parada")
    if stop_marker.exists():
        print(f"sondagem já parou hoje ({stop_marker.read_text().strip()}); sem nova tentativa no dia", file=sys.stderr)
        return 3
    log_path.parent.mkdir(parents=True, exist_ok=True)
    prober = Prober(log_path)
    months = closed_months(today, MSC_REQUEST_COUNT)
    # Cidades distintas por pedido e entre os passos: o passo 1 usa a primeira, os passos 2 e 3 as seguintes.
    pool = cities[1:]
    plans = {
        "2": plan_city_months(pool, months, CONCURRENT_STEPS["2"] * ROUND_COUNT),
        "3": plan_city_months(pool[CONCURRENT_STEPS["2"] * ROUND_COUNT :], months, CONCURRENT_STEPS["3"] * ROUND_COUNT),
    }
    runners = {
        "0": prober.step_documentation,
        "1": lambda: prober.step_msc_serial(cities[0], months),
        "2": lambda: prober.step_msc_concurrent("2", plans["2"], CONCURRENT_STEPS["2"]),
        "3": lambda: prober.step_msc_concurrent("3", plans["3"], CONCURRENT_STEPS["3"]),
        "5": prober.step_metadata,
    }
    summaries = []
    try:
        for position, step in enumerate(steps):
            if position:
                prober.sleep(BETWEEN_STEPS_SECONDS)
            summaries.append(runners[step]())
    except ProbeStopped as stop:
        reason = f"passo {prober.step}: {stop}"
        prober.log({"event": "stopped", "reason": reason})
        stop_marker.write_text(reason + "\n")
        print(f"PARADA: {reason}", file=sys.stderr)
        return 1
    print(json.dumps(summaries, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
