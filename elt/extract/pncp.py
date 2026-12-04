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
ORGAOS_BASE_URL = "https://pncp.gov.br/api/pncp/v1/orgaos"
DEFAULT_USER_AGENT = "TransparenciaPublica/1.0"
PNCP_HOST = "pncp.gov.br"
# Medido em 2026-11 (spike): 4 requisições em voo já provocam HTTP 429 sem `Retry-After`; o limite oficial NÃO foi
# verificado. A rodada é serial, com 1 requisição por segundo para a máquina inteira (limitador compartilhado).
DEFAULT_CONSULTA_MIN_INTERVAL_SECONDS = 1.0
CONSULTA_TIMEOUT_SECONDS = 90
CONSULTA_PAGE_SIZE = 50
RATE_LIMIT_WAIT_SECONDS = 30
# Espera sugerida à rodada depois do segundo 429 seguido (o spike viu recusa de requisição isolada por ~1,5 min).
DEFAULT_RATE_LIMIT_PAUSE_SECONDS = 90
# Datas do PNCP são de Brasília (sem horário de verão desde 2019); o servidor pode rodar em UTC.
BRASILIA = timezone(timedelta(hours=-3))
IBGE_CODE_LENGTH = 7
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
REASON_CNPJ_NOT_VERIFIED = "cnpj_nao_verificado"
REASON_NO_IBGE_CODE = "sem_cod_ibge"
REASON_INVALID_IBGE_CODE = "cod_ibge_invalido"
REASON_NO_CNPJ = "sem_cnpj"


def rate_limit_pause_seconds() -> int:
    """Espera sugerida após a pausa por 429 (`PNCP_RATE_LIMIT_PAUSE_SECONDS`; padrão 90 s)."""
    try:
        return max(0, int(os.environ.get("PNCP_RATE_LIMIT_PAUSE_SECONDS", DEFAULT_RATE_LIMIT_PAUSE_SECONDS)))
    except ValueError:
        return DEFAULT_RATE_LIMIT_PAUSE_SECONDS


class PncpRateLimited(RuntimeError):
    """Segundo HTTP 429 seguido na mesma requisição: a rodada do PNCP deve pausar."""

    def __init__(self, wait_seconds: int | None = None) -> None:
        self.wait_seconds = wait_seconds if wait_seconds is not None else rate_limit_pause_seconds()
        super().__init__(f"PNCP recusou com HTTP 429; pausar a rodada (esperar ~{self.wait_seconds}s+)")


class PncpRequestError(RuntimeError):
    """A requisição falhou (tentativas esgotadas, erro do cliente ou resposta incompleta): a cidade não vale como carregada."""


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
    without_control_number: int = 0

    def as_dict(self) -> dict[str, Any]:
        return {
            "requests": self.requests,
            "retries": self.retries,
            "responses_429": self.responses_429,
            "timeouts": self.timeouts,
            "imposed_wait_seconds": round(self.imposed_wait_seconds, 3),
            "server_seconds": round(self.server_seconds, 3),
            "discarded_other_organ": dict(sorted(self.discarded_other_organ.items())),
            "without_control_number": self.without_control_number,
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
        """GET: só 204 é vazio (`None`); 404 e demais 4xx são erro. 429: espera 30 s e repete; o segundo seguido, ou um
        429 na última tentativa, levanta `PncpRateLimited`. 5xx e falha de rede recuam e repetem.

        "Seguido" vale dentro da mesma requisição: um 429 isolado em cada uma de várias requisições não pausa a rodada.
        """
        url = f"{self.base_url}/{endpoint.lstrip('/')}"
        headers = {"User-Agent": self.user_agent, "Accept": "application/json"}
        http = session or requests
        last_error: Exception | None = None
        consecutive_429 = 0

        for attempt in range(1, self.max_retries + 1):
            is_last = attempt == self.max_retries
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
                if resp.status_code == 204:
                    return None
                if resp.status_code == 429:
                    self.log.responses_429 += 1
                    consecutive_429 += 1
                    if consecutive_429 >= 2 or is_last:
                        raise PncpRateLimited()
                    logger.warning("PNCP HTTP 429 em %s; aguardando %ds antes de repetir", url, RATE_LIMIT_WAIT_SECONDS)
                    self._sleep(RATE_LIMIT_WAIT_SECONDS)
                    continue
                consecutive_429 = 0
                if resp.status_code >= 500:
                    last_error = RuntimeError(f"HTTP {resp.status_code}")
                    if not is_last:
                        self._sleep(2**attempt)
                    continue
                # 4xx (inclusive 404) não melhora ao repetir: a cidade falha em vez de parecer vazia.
                raise PncpRequestError(f"HTTP {resp.status_code} para {url} (sem nova tentativa)")
            except (requests.RequestException, json.JSONDecodeError) as err:
                self.log.server_seconds += time.monotonic() - started
                consecutive_429 = 0
                last_error = err
                if isinstance(err, requests.Timeout):
                    self.log.timeouts += 1
                logger.warning("Tentativa %d/%d falhou (%s) para %s", attempt, self.max_retries, err, url)
                if not is_last:
                    self._sleep(2**attempt)

        raise PncpRequestError(f"{self.max_retries} tentativas falharam para {url}: {last_error}")

    def orgao_cadastrado(self, cnpj: str) -> bool | None:
        """O CNPJ está no cadastro de órgãos do PNCP? `None` quando a resposta não permite concluir (rede, 5xx, 429)."""
        self._limiter.wait()
        self.log.requests += 1
        try:
            resp = requests.get(
                f"{ORGAOS_BASE_URL}/{cnpj}",
                params={},
                headers={"User-Agent": self.user_agent, "Accept": "application/json"},
                timeout=self.timeout,
            )
            if resp.status_code == 404:
                return False
            return _digits(resp.json().get("cnpj")) == cnpj if resp.status_code == 200 else None
        except (requests.RequestException, ValueError, AttributeError):
            return None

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
        """Todas as páginas de uma modalidade, seguindo `totalPaginas`.

        204 na primeira página é modalidade sem compra. Página seguinte vazia, `totalPaginas` ausente com registros e
        total coletado menor que `totalRegistros` são resposta incompleta: levantam `PncpRequestError`, nunca `ok`.
        """
        records: list[dict[str, Any]] = []
        total_records: int | None = None
        pagina = 1
        while True:
            res = self.fetch_consulta(
                endpoint, codigo_municipio_ibge, codigo_modalidade, janela, pagina=pagina, session=session
            )
            if not isinstance(res, dict):
                if pagina > 1:
                    raise PncpRequestError(
                        f"página {pagina} vazia da modalidade {codigo_modalidade}: resposta incompleta"
                    )
                return records
            records.extend(res.get("data") or [])
            if pagina == 1:
                total_records = int(res["totalRegistros"]) if res.get("totalRegistros") is not None else None
            total_pages = int(res.get("totalPaginas") or 0)
            if total_pages <= 0 and (total_records or len(records)):
                raise PncpRequestError(f"modalidade {codigo_modalidade}: totalPaginas ausente com registros")
            if pagina >= total_pages:
                break
            pagina += 1
        if total_records is not None and len(records) < total_records:
            raise PncpRequestError(
                f"modalidade {codigo_modalidade}: coletados {len(records)} de {total_records} registros"
            )
        if total_records is not None and len(records) > total_records:
            # Compras publicadas enquanto a coleta paginava (horas, em cidade grande): o excesso é dado novo ou
            # repetido entre páginas; o chamador deduplica por número de controle.
            logger.warning(
                "PNCP modalidade %s: coletados %d, acima dos %d anunciados na primeira página (dado novo durante a coleta)",
                codigo_modalidade,
                len(records),
                total_records,
            )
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


def _brasilia_date(moment: datetime) -> date:
    return (moment.astimezone(BRASILIA) if moment.tzinfo else moment).date()


def compute_history_windows(inicio: date, hoje: date | None = None) -> list[tuple[date, date]]:
    """Janelas contíguas de até 365 dias de `inicio` até hoje, para recarregar compras mais antigas que a janela completa.

    A janela completa cobre só o último ano; compras mais antigas, gravadas pelo extrator antigo, nunca eram regravadas.
    """
    end = hoje or datetime.now(BRASILIA).date()
    windows: list[tuple[date, date]] = []
    start = inicio
    while start <= end:
        window_end = min(start + timedelta(days=MAX_WINDOW_DAYS - 1), end)
        windows.append((start, window_end))
        start = window_end + timedelta(days=1)
    return windows


def compute_window(modo: str, desde: datetime | None, hoje: date | None = None) -> tuple[tuple[date, date], str]:
    """Janela da consulta: completo = 365 dias até hoje; incremental = desde a última carga menos 2 dias (máx. 365).

    Incremental sem carga anterior vira completo. Datas em Brasília. Devolve a janela e o modo efetivo.
    """
    today = hoje or datetime.now(BRASILIA).date()
    oldest = today - timedelta(days=MAX_WINDOW_DAYS - 1)
    if modo == MODE_INCREMENTAL and desde is not None:
        start = max(_brasilia_date(desde) - timedelta(days=INCREMENTAL_OVERLAP_DAYS), oldest)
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
    inicio: date | None = None,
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
    counts: dict[str, Any] = {"compras": 0, "modo": modo, "reason": None, "rate_limited": False, "error": None}

    def write_log() -> None:
        if run_dir:
            pncp_dir = run_dir / "pncp"
            pncp_dir.mkdir(parents=True, exist_ok=True)
            (pncp_dir / "requests.json").write_text(
                json.dumps({**log.as_dict(), **counts}, ensure_ascii=False, indent=2)
            )

    if not cnpj_digits or len(ibge) != IBGE_CODE_LENGTH:
        counts["reason"] = (
            REASON_NO_CNPJ if not cnpj_digits else REASON_INVALID_IBGE_CODE if ibge else REASON_NO_IBGE_CODE
        )
        write_log()
        return counts

    window, effective_mode = compute_window(modo, desde, hoje)
    if inicio is not None and effective_mode != MODE_FULL:
        logger.warning("PNCP %s: --inicio ignorado fora do modo completo (modo efetivo: %s)", ibge, effective_mode)
    windows = compute_history_windows(inicio, hoje) if inicio is not None and effective_mode == MODE_FULL else [window]
    counts["modo"] = effective_mode
    endpoint = ENDPOINT_BY_MODE[effective_mode]
    extracted_at = datetime.now(timezone.utc).isoformat()
    kept: dict[str, dict[str, Any]] = {}
    try:
        for current_window, modalidade in [(w, m) for w in windows for m in MODALIDADES]:
            logger.info("PNCP %s: modalidade %d, janela %s a %s", ibge, modalidade, *current_window)
            for record in extractor.fetch_consulta_todas_paginas(endpoint, ibge, modalidade, current_window):
                orgao = record.get("orgaoEntidade") or {}
                if _digits(orgao.get("cnpj")) != cnpj_digits:
                    esfera = orgao.get("esferaId") or "nao_informada"
                    poder = orgao.get("poderId") or "nao_informado"
                    log.discarded_other_organ[f"esfera_{esfera}_poder_{poder}"] += 1
                    continue
                row = extractor.normalize_compra_consulta(record, extracted_at)
                if row["numero_controle_pncp"]:
                    kept[row["numero_controle_pncp"]] = row
                else:
                    log.without_control_number += 1
    except PncpRateLimited as err:
        # Nada da cidade é gravado: a retomada recomeça nela.
        counts["rate_limited"] = True
        counts["retry_after_seconds"] = err.wait_seconds
        raise
    except PncpRequestError as err:
        counts["error"] = str(err)
        raise
    finally:
        if counts["rate_limited"] or counts["error"]:
            write_log()

    rows = list(kept.values())
    if not rows:
        # Outros órgãos no município só indicam CNPJ errado numa carga completa; no incremental a Prefeitura pode
        # simplesmente não ter atualização.
        # O cadastro de órgãos do PNCP separa CNPJ errado (não consta) de Prefeitura que não publicou (consta).
        counts["reason"] = REASON_NO_PUBLICATION
        if log.discarded_other_organ and effective_mode == MODE_FULL:
            registered = extractor.orgao_cadastrado(cnpj_digits)
            if registered is None:
                counts["reason"] = REASON_CNPJ_NOT_VERIFIED
            elif not registered:
                counts["reason"] = REASON_CNPJ_MISMATCH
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
    parser.add_argument(
        "--inicio",
        type=date.fromisoformat,
        help="Recarga histórica (só modo completo): começa nesta data (AAAA-MM-DD) em janelas de 365 dias até hoje",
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
        inicio=args.inicio,
    )
    logger.info("Processamento finalizado: %s", counts)


if __name__ == "__main__":
    main()
