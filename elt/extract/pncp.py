import argparse
import json
import logging
import os
import time
from collections import Counter
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import requests

from elt.core.db import Connectable
from elt.core.host_rate_limit import SharedHostRateLimiter

logger = logging.getLogger(__name__)

# A consulta por município é outra base da API do PNCP, separada da base de contratações por órgão.
CONSULTA_BASE_URL = "https://pncp.gov.br/api/consulta"
DEFAULT_USER_AGENT = "TransparenciaPublica/1.0"
PNCP_HOST = "pncp.gov.br"
# Medido em 2026-11 (spike): 4 requisições em voo já provocam HTTP 429 sem `Retry-After`; o limite oficial NÃO foi
# verificado. A rodada é serial, com 1 requisição por segundo para a máquina inteira (limitador compartilhado).
DEFAULT_CONSULTA_MIN_INTERVAL_SECONDS = 1.0
CONSULTA_TIMEOUT_SECONDS = 90
CONSULTA_PAGE_SIZE = 50
RATE_LIMIT_WAIT_SECONDS = 30
# A consulta exige modalidade e aceita no máximo 365 dias por janela.
MODALIDADES = tuple(range(1, 14))
MAX_WINDOW_DAYS = 365
INCREMENTAL_OVERLAP_DAYS = 2

MODE_FULL = "completo"
MODE_INCREMENTAL = "incremental"
ENDPOINT_BY_MODE = {MODE_FULL: "v1/contratacoes/publicacao", MODE_INCREMENTAL: "v1/contratacoes/atualizacao"}

# Motivos gravados em `requests.json` quando a cidade termina sem nenhuma compra da Prefeitura.
REASON_NO_PUBLICATION = "sem_publicacao_no_periodo"
REASON_CNPJ_MISMATCH = "cnpj_cadastro_nao_confere"
REASON_NO_IBGE_CODE = "sem_cod_ibge"
REASON_NO_CNPJ = "sem_cnpj"


class PncpRateLimited(RuntimeError):
    """Segundo HTTP 429 seguido na mesma requisição: a rodada do PNCP deve pausar."""

    def __init__(self, wait_seconds: int = RATE_LIMIT_WAIT_SECONDS) -> None:
        super().__init__(f"PNCP respondeu HTTP 429 duas vezes seguidas; pausar a rodada (esperar ~{wait_seconds}s+)")
        self.wait_seconds = wait_seconds


class PncpRequestError(RuntimeError):
    """A requisição falhou depois de todas as tentativas; a cidade não pode ser dada como carregada."""


@dataclass
class RequestLog:
    """Contadores da cidade: espera imposta (limitador, 429, recuo) fica separada do tempo de servidor."""

    requests: int = 0
    retries: int = 0
    responses_429: int = 0
    timeouts: int = 0
    imposed_wait_seconds: float = 0.0
    server_seconds: float = 0.0
    discarded_other_organ: Counter = field(default_factory=Counter)

    def as_dict(self) -> dict[str, Any]:
        return {
            "requests": self.requests,
            "retries": self.retries,
            "responses_429": self.responses_429,
            "timeouts": self.timeouts,
            "imposed_wait_seconds": round(self.imposed_wait_seconds, 3),
            "server_seconds": round(self.server_seconds, 3),
            "discarded_other_organ": dict(sorted(self.discarded_other_organ.items())),
        }


def _digits(value: Any) -> str:
    return "".join(ch for ch in str(value or "") if ch.isdigit())


def _text_or_none(value: Any) -> str | None:
    cleaned = str(value).strip() if value is not None else ""
    return cleaned or None


class PncpExtractor:
    """Extrator dos cabeçalhos de compras do PNCP pela consulta por município (sem itens e sem resultados)."""

    def __init__(
        self,
        base_url: str = CONSULTA_BASE_URL,
        user_agent: str = DEFAULT_USER_AGENT,
        min_interval_seconds: float | None = None,
        max_retries: int = 4,
        timeout: int = CONSULTA_TIMEOUT_SECONDS,
    ) -> None:
        self.base_url = base_url.rstrip("/")
        self.user_agent = user_agent
        if min_interval_seconds is None:
            min_interval_seconds = float(
                os.environ.get("PNCP_CONSULTA_MIN_INTERVAL_SECONDS", DEFAULT_CONSULTA_MIN_INTERVAL_SECONDS)
            )
        self.min_interval_seconds = min_interval_seconds
        self._limiter = SharedHostRateLimiter(PNCP_HOST, min_interval_seconds)
        self.max_retries = max_retries
        self.timeout = timeout
        self.log = RequestLog()

    def reset_log(self) -> RequestLog:
        self.log = RequestLog()
        return self.log

    def _sleep(self, seconds: float) -> None:
        self.log.imposed_wait_seconds += seconds
        time.sleep(seconds)

    def _request(self, endpoint: str, params: dict[str, Any], session: requests.Session | None = None) -> Any:
        """GET com 204 = vazio (`None`). 429: espera 30 s e repete; o segundo seguido levanta `PncpRateLimited`."""
        url = f"{self.base_url}/{endpoint.lstrip('/')}"
        headers = {"User-Agent": self.user_agent, "Accept": "application/json"}
        http = session or requests
        last_error: Exception | None = None
        consecutive_429 = 0

        for attempt in range(1, self.max_retries + 1):
            waited_from = time.monotonic()
            self._limiter.wait()
            self.log.imposed_wait_seconds += time.monotonic() - waited_from
            self.log.requests += 1
            if attempt > 1:
                self.log.retries += 1
            started = time.monotonic()
            try:
                resp = http.get(url, params=params, headers=headers, timeout=self.timeout)
                self.log.server_seconds += time.monotonic() - started
                if resp.status_code == 200:
                    return resp.json()
                if resp.status_code in (204, 404):
                    return None
                if resp.status_code == 429:
                    self.log.responses_429 += 1
                    consecutive_429 += 1
                    if consecutive_429 >= 2:
                        raise PncpRateLimited()
                    logger.warning("PNCP HTTP 429 em %s; aguardando %ds antes de repetir", url, RATE_LIMIT_WAIT_SECONDS)
                    self._sleep(RATE_LIMIT_WAIT_SECONDS)
                    continue
                consecutive_429 = 0
                if resp.status_code >= 500:
                    last_error = RuntimeError(f"HTTP {resp.status_code}")
                    self._sleep(2**attempt)
                    continue
                resp.raise_for_status()
            except (requests.RequestException, json.JSONDecodeError) as err:
                self.log.server_seconds += time.monotonic() - started
                consecutive_429 = 0
                last_error = err
                if isinstance(err, requests.Timeout):
                    self.log.timeouts += 1
                logger.warning("Tentativa %d/%d falhou (%s) para %s", attempt, self.max_retries, err, url)
                self._sleep(2**attempt)

        raise PncpRequestError(f"{self.max_retries} tentativas falharam para {url}: {last_error}")

    def fetch_consulta(
        self,
        endpoint: str,
        codigo_municipio_ibge: str,
        codigo_modalidade: int,
        janela: tuple[date, date],
        pagina: int = 1,
        session: requests.Session | None = None,
    ) -> dict[str, Any] | None:
        """Uma página da consulta por município (`janela` = datas inicial e final); 204 devolve `None`."""
        params = {
            "dataInicial": janela[0].strftime("%Y%m%d"),
            "dataFinal": janela[1].strftime("%Y%m%d"),
            "codigoModalidadeContratacao": codigo_modalidade,
            "codigoMunicipioIbge": codigo_municipio_ibge,
            "pagina": pagina,
            "tamanhoPagina": CONSULTA_PAGE_SIZE,
        }
        return self._request(endpoint, params=params, session=session)

    def fetch_consulta_todas_paginas(
        self,
        endpoint: str,
        codigo_municipio_ibge: str,
        codigo_modalidade: int,
        janela: tuple[date, date],
        session: requests.Session | None = None,
    ) -> list[dict[str, Any]]:
        """Todas as páginas de uma modalidade, seguindo `totalPaginas`."""
        records: list[dict[str, Any]] = []
        pagina = 1
        while True:
            res = self.fetch_consulta(
                endpoint, codigo_municipio_ibge, codigo_modalidade, janela, pagina=pagina, session=session
            )
            if not isinstance(res, dict):
                break
            records.extend(res.get("data") or [])
            if pagina >= int(res.get("totalPaginas") or 0):
                break
            pagina += 1
        return records

    @staticmethod
    def normalize_compra_consulta(compra: dict[str, Any], extracted_at: str | None = None) -> dict[str, str | None]:
        """Mapeia o cabeçalho da consulta para `raw_pncp.compras`; vazio vira nulo."""
        orgao = compra.get("orgaoEntidade") or {}
        unidade = compra.get("unidadeOrgao") or {}
        return {
            "numero_controle_pncp": _text_or_none(compra.get("numeroControlePNCP")),
            "cnpj_orgao": _digits(orgao.get("cnpj")) or None,
            "ano_compra": _text_or_none(compra.get("anoCompra")),
            "sequencial_compra": _text_or_none(compra.get("sequencialCompra")),
            "numero_compra": _text_or_none(compra.get("numeroCompra")),
            "processo": _text_or_none(compra.get("processo")),
            "objeto_compra": _text_or_none(compra.get("objetoCompra")),
            "link_sistema_origem": _text_or_none(compra.get("linkSistemaOrigem")),
            "modalidade_id": _text_or_none(compra.get("modalidadeId")),
            "modalidade_nome": _text_or_none(compra.get("modalidadeNome")),
            "situacao_compra_id": _text_or_none(compra.get("situacaoCompraId")),
            "situacao_compra_nome": _text_or_none(compra.get("situacaoCompraNome")),
            "data_publicacao_pncp": _text_or_none(compra.get("dataPublicacaoPncp")),
            "data_abertura_proposta": _text_or_none(compra.get("dataAberturaProposta")),
            "valor_total_estimado": _text_or_none(compra.get("valorTotalEstimado")),
            "valor_total_homologado": _text_or_none(compra.get("valorTotalHomologado")),
            "informacao_complementar": _text_or_none(compra.get("informacaoComplementar")),
            "srp": _text_or_none(compra.get("srp")),
            "razao_social_orgao": _text_or_none(orgao.get("razaoSocial")),
            "nome_unidade_orgao": _text_or_none(unidade.get("nomeUnidade")),
            "data_atualizacao_global": _text_or_none(compra.get("dataAtualizacaoGlobal")),
            "data_extracao": extracted_at or datetime.now(timezone.utc).isoformat(),
        }


def compute_window(modo: str, desde: datetime | None, hoje: date | None = None) -> tuple[tuple[date, date], str]:
    """Janela da consulta: completo = 365 dias até hoje; incremental = desde a última carga menos 2 dias (máx. 365).

    Incremental sem carga anterior vira completo. Devolve a janela e o modo efetivo.
    """
    today = hoje or datetime.now(timezone.utc).date()
    oldest = today - timedelta(days=MAX_WINDOW_DAYS - 1)
    if modo == MODE_INCREMENTAL and desde is not None:
        start = max(desde.date() - timedelta(days=INCREMENTAL_OVERLAP_DAYS), oldest)
        return (min(start, today), today), MODE_INCREMENTAL
    return (oldest, today), MODE_FULL


def extract_compras_por_municipio(
    cnpj: str,
    cod_ibge: str | int | None,
    modo: str = MODE_FULL,
    desde: datetime | None = None,
    db: Connectable | None = None,
    extractor: PncpExtractor | None = None,
    run_dir: Path | None = None,
    hoje: date | None = None,
) -> dict[str, Any]:
    """Cabeçalhos de compras do município; só entram as da Prefeitura (CNPJ do cadastro). Nunca atribui a outro tenant.

    Outros órgãos do município viram contagem por (esfera, poder) no log. Sem CNPJ ou sem código IBGE nada é chamado.
    Em `PncpRateLimited` nada da cidade é gravado (o log, sim): a retomada recomeça nela. Devolve contagens e `reason`
    (vazio quando há compras).
    """
    cnpj_digits = _digits(cnpj)
    ibge = _digits(cod_ibge)
    extractor = extractor or PncpExtractor()
    log = extractor.reset_log()
    counts: dict[str, Any] = {"compras": 0, "modo": modo, "reason": None, "rate_limited": False}

    def write_log() -> None:
        if run_dir:
            pncp_dir = run_dir / "pncp"
            pncp_dir.mkdir(parents=True, exist_ok=True)
            (pncp_dir / "requests.json").write_text(
                json.dumps({**log.as_dict(), **counts}, ensure_ascii=False, indent=2)
            )

    if not cnpj_digits or not ibge:
        counts["reason"] = REASON_NO_CNPJ if not cnpj_digits else REASON_NO_IBGE_CODE
        write_log()
        return counts

    window, effective_mode = compute_window(modo, desde, hoje)
    counts["modo"] = effective_mode
    endpoint = ENDPOINT_BY_MODE[effective_mode]
    extracted_at = datetime.now(timezone.utc).isoformat()
    kept: dict[str, dict[str, Any]] = {}
    try:
        for modalidade in MODALIDADES:
            logger.info("PNCP %s: modalidade %d, janela %s a %s", ibge, modalidade, *window)
            for record in extractor.fetch_consulta_todas_paginas(endpoint, ibge, modalidade, window):
                orgao = record.get("orgaoEntidade") or {}
                if _digits(orgao.get("cnpj")) != cnpj_digits:
                    log.discarded_other_organ[f"esfera_{orgao.get('esferaId')}_poder_{orgao.get('poderId')}"] += 1
                    continue
                row = extractor.normalize_compra_consulta(record, extracted_at)
                if row["numero_controle_pncp"]:
                    kept[row["numero_controle_pncp"]] = row
    except PncpRateLimited:
        counts["rate_limited"] = True
        counts["retry_after_seconds"] = RATE_LIMIT_WAIT_SECONDS
        write_log()
        raise

    rows = list(kept.values())
    if not rows:
        counts["reason"] = REASON_CNPJ_MISMATCH if log.discarded_other_organ else REASON_NO_PUBLICATION
    if run_dir:
        pncp_dir = run_dir / "pncp"
        pncp_dir.mkdir(parents=True, exist_ok=True)
        (pncp_dir / "compras.json").write_text(json.dumps(rows, ensure_ascii=False, indent=2))
    if db is not None:
        from elt.load.pncp import ensure_pncp_tables, load_pncp_compras

        ensure_pncp_tables(db)
        if rows:
            counts["compras"] = load_pncp_compras(db, rows)
    else:
        counts["compras"] = len(rows)
    write_log()
    return counts


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    parser = argparse.ArgumentParser(description="Extrai os cabeçalhos de compras do PNCP por município")
    parser.add_argument("--cnpj", required=True, help="CNPJ da Prefeitura (obrigatório; sem padrão)")
    parser.add_argument("--cod-ibge", required=True, help="Código IBGE do município")
    parser.add_argument("--modo", choices=[MODE_FULL, MODE_INCREMENTAL], default=MODE_FULL)
    parser.add_argument(
        "--with-db",
        action="store_true",
        help="Também carrega no banco de dados após a extração (desaconselhado; prefira elt.load.run)",
    )
    parser.add_argument("--dir", help="Diretório de saída para raw JSON")
    args = parser.parse_args()

    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    run_dir = Path(args.dir) if args.dir else Path(f"data/raw_runs/pncp/{timestamp}")
    run_dir.mkdir(parents=True, exist_ok=True)

    engine = None
    since = None
    if args.with_db or args.modo == MODE_INCREMENTAL:
        from elt.core.db import get_engine

        engine = get_engine()
        if args.modo == MODE_INCREMENTAL:
            from elt.load.pncp import read_last_extraction

            since = read_last_extraction(engine, _digits(args.cnpj))
    counts = extract_compras_por_municipio(
        cnpj=args.cnpj,
        cod_ibge=args.cod_ibge,
        modo=args.modo,
        desde=since,
        db=engine if args.with_db else None,
        run_dir=run_dir,
    )
    logger.info("Processamento finalizado: %s", counts)


if __name__ == "__main__":
    main()
