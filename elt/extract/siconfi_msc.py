import argparse
import json
import logging
import time
from datetime import date, datetime, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path
from typing import Any

import requests

from elt.core.competencias import parse_competencias
from elt.core.config import PortalConfig
from elt.core.db import Connectable, get_engine
from elt.load.siconfi import KEY_COLS, ensure_siconfi_table, load_siconfi_msc  # noqa: F401

logger = logging.getLogger(__name__)

SICONFI_BASE_URL = "https://apidatalake.tesouro.gov.br/ords/siconfi/tt/msc_patrimonial"
DEFAULT_USER_AGENT = "TransparenciaPublica/1.0"
# Teto da espera pedida pelo servidor (`Retry-After`) dentro de uma chamada: acima dele a rodada pausa e retoma depois.
MAX_RETRY_AFTER_SECONDS = 120


class RetryAfterExceededError(RuntimeError):
    """O servidor pediu uma espera maior que o teto: a rodada pausa e a cidade volta a ficar pendente."""

    def __init__(self, retry_after_seconds: int, descricao: str) -> None:
        super().__init__(f"retry_after={retry_after_seconds}s pedido pela API SICONFI para {descricao}")
        self.retry_after_seconds = retry_after_seconds


def parse_retry_after(value: str | None, now: datetime | None = None) -> int | None:
    """`Retry-After` em segundos inteiros ou data HTTP, convertido em segundos de espera (>= 0); inválido vira None."""
    if not value or not value.strip():
        return None
    text = value.strip()
    if text.isdigit():
        return int(text)
    try:
        moment = parsedate_to_datetime(text)
    except (TypeError, ValueError):
        return None
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=timezone.utc)
    return max(0, int((moment - (now or datetime.now(timezone.utc))).total_seconds()))


class SiconfiApiClient:
    """Cliente HTTP comum da API SICONFI/STN: limite de taxa, retries com backoff e conversões seguras."""

    def __init__(
        self,
        base_url: str = SICONFI_BASE_URL,
        user_agent: str = DEFAULT_USER_AGENT,
        min_interval_seconds: float = 1.0,
        max_retries: int = 4,
        timeout: int = 60,
    ) -> None:
        self.base_url = base_url
        self.user_agent = user_agent
        self.min_interval_seconds = min_interval_seconds
        self.max_retries = max_retries
        self.timeout = timeout
        self._last_request_time: float = 0.0
        # Requisições HTTP feitas (cada tentativa conta): mede o custo por cidade sem depender do relógio.
        self.http_requests = 0
        # Último `Retry-After` recebido (segundos); None se o servidor nunca pediu espera.
        self.last_retry_after_seconds: int | None = None

    def _wait_rate_limit(self) -> None:
        if self.min_interval_seconds <= 0:
            return
        elapsed = time.monotonic() - self._last_request_time
        if elapsed < self.min_interval_seconds:
            time.sleep(self.min_interval_seconds - elapsed)

    def _get_json(
        self,
        params: dict[str, str | int],
        descricao: str,
        session: requests.Session | None = None,
        url: str | None = None,
        not_found_is_empty: bool = True,
    ) -> dict[str, Any]:
        """GET com retry e backoff exponencial; 404 vira resposta vazia, a menos que `not_found_is_empty` seja falso.

        `url` troca o endpoint do cliente.
        """
        client = session or requests
        headers = {
            "User-Agent": self.user_agent,
            "Accept": "application/json",
        }

        backoff = 2.0
        last_exception: Exception | None = None

        for attempt in range(1, self.max_retries + 1):
            self._wait_rate_limit()
            try:
                self._last_request_time = time.monotonic()
                self.http_requests += 1
                resp = client.get(
                    url or self.base_url,
                    params=params,
                    headers=headers,
                    timeout=self.timeout,
                )

                if resp.status_code == 404:
                    if not not_found_is_empty:
                        raise RuntimeError(f"API SICONFI respondeu 404 para {descricao}")
                    logger.info("SICONFI não encontrou dados (404) para %s", descricao)
                    return {"items": [], "hasMore": False}

                if resp.status_code in (429, 500, 502, 503, 504):
                    last_exception = requests.HTTPError(f"HTTP {resp.status_code} da API SICONFI")
                    retry_after = (
                        parse_retry_after(resp.headers.get("Retry-After")) if resp.status_code in (429, 503) else None
                    )
                    if retry_after is not None:
                        self.last_retry_after_seconds = retry_after
                        if retry_after > MAX_RETRY_AFTER_SECONDS:
                            raise RetryAfterExceededError(retry_after, descricao)
                        logger.warning(
                            "Status HTTP %s com Retry-After de %ss (tentativa %s/%s); esperando o indicado",
                            resp.status_code,
                            retry_after,
                            attempt,
                            self.max_retries,
                        )
                        if attempt < self.max_retries:
                            time.sleep(retry_after)
                        continue
                    logger.warning(
                        "Status HTTP %s retornado da STN (tentativa %s/%s). Aplicando backoff de %.1fs",
                        resp.status_code,
                        attempt,
                        self.max_retries,
                        backoff,
                    )
                    if attempt < self.max_retries:
                        time.sleep(backoff)
                        backoff *= 2
                    continue

                resp.raise_for_status()
                return resp.json()

            except (requests.RequestException, ValueError) as err:
                last_exception = err
                logger.warning(
                    "Erro ao conectar na STN (tentativa %s/%s): %s. Backoff %.1fs",
                    attempt,
                    self.max_retries,
                    err,
                    backoff,
                )
                if attempt < self.max_retries:
                    time.sleep(backoff)
                    backoff *= 2

        raise RuntimeError(
            f"Falha ao consultar API SICONFI para {descricao} após {self.max_retries} tentativas"
        ) from last_exception

    @staticmethod
    def _safe_int(val: Any, default: int = 0) -> int:
        if val is None or val == "":
            return default
        try:
            return int(val)
        except (ValueError, TypeError):
            return default

    @staticmethod
    def _safe_float(val: Any, default: float = 0.0) -> float:
        if val is None or val == "":
            return default
        try:
            return float(val)
        except (ValueError, TypeError):
            return default


class SiconfiMscExtractor(SiconfiApiClient):
    """Extrator de Matriz de Saldos Contábeis (MSC Patrimonial) via API SICONFI/STN."""

    def fetch_page(
        self,
        ibge: int,
        ano: int,
        mes: int,
        offset: int = 0,
        limit: int = 5000,
        session: requests.Session | None = None,
    ) -> dict[str, Any]:
        """Busca uma página de dados da MSC Patrimonial com retry e backoff exponencial."""
        ano = ano or datetime.now().year
        mes = mes or datetime.now().month
        params: dict[str, str | int] = {
            "id_ente": ibge,
            "an_referencia": str(ano),
            "me_referencia": str(mes),
            "co_tipo_matriz": "MSCC",
            "classe_conta": 1,
            "id_tv": "ending_balance",
            "offset": offset,
            "limit": limit,
        }
        return self._get_json(params, f"IBGE {ibge}, ano {ano}, mês {mes}", session)

    def extract_mes(
        self,
        ibge: int,
        ano: int,
        mes: int,
        limit: int = 5000,
        session: requests.Session | None = None,
    ) -> list[dict[str, Any]]:
        """Extrai todos os itens de um determinado mês realizando paginação se necessário."""
        offset = 0
        all_raw_items: list[dict[str, Any]] = []

        while True:
            data = self.fetch_page(ibge, ano, mes, offset=offset, limit=limit, session=session)
            items = data.get("items", [])
            if not items:
                break
            all_raw_items.extend(items)

            if "hasMore" in data:
                if not data["hasMore"]:
                    break
            elif len(items) < limit:
                break

            offset += len(items)

        now_iso = datetime.now(timezone.utc).isoformat()
        return [self.normalize_item(item, ano=ano, mes=mes, ibge=ibge, extracted_at=now_iso) for item in all_raw_items]

    def extract_ano(
        self,
        ibge: int,
        ano: int,
        session: requests.Session | None = None,
    ) -> list[dict[str, Any]]:
        """Extrai os dados de todos os meses disponíveis (1 a 12) do exercício informado."""
        consolidated: list[dict[str, Any]] = []
        for mes in range(1, 13):
            try:
                mes_items = self.extract_mes(ibge, ano, mes, session=session)
                if mes_items:
                    consolidated.extend(mes_items)
            except Exception as err:
                logger.error("Erro ao extrair mês %s/%s: %s", mes, ano, err)
        return consolidated

    def extract_competencias(
        self,
        ibge: int,
        competencias: list[tuple[int, int]],
        session: requests.Session | None = None,
    ) -> list[dict[str, Any]]:
        """Só os meses pedidos (1 requisição por mês), na mesma forma das linhas de `extract_ano`.

        Diferente do ano inteiro, falha de um mês propaga: uma atualização mensal não pode virar mês ausente.
        """
        return [row for ano, mes in competencias for row in self.extract_mes(ibge, ano, mes, session=session)]

    @classmethod
    def normalize_item(
        cls,
        item: dict[str, Any],
        ano: int,
        mes: int,
        ibge: int,
        extracted_at: str | None = None,
    ) -> dict[str, Any]:
        """Normaliza as colunas de retorno do SICONFI para o esquema raw da tabela siconfi_msc_patrimonial."""
        item_ano = cls._safe_int(item.get("exercicio") or item.get("an_referencia"), ano)
        item_mes = cls._safe_int(item.get("mes_referencia") or item.get("me_referencia"), mes)
        item_ibge = cls._safe_int(item.get("cod_ibge") or item.get("id_ente"), ibge)
        fonte = item.get("fonte_recursos")

        complemento = item.get("complemento_fonte")
        return {
            "ano": item_ano,
            "mes_referencia": item_mes,
            "cod_ibge": item_ibge,
            "tipo_matriz": str(item.get("tipo_matriz") or item.get("co_tipo_matriz") or "MSCC"),
            "classe_conta": cls._safe_int(item.get("classe_conta"), 1),
            "conta_contabil": str(item.get("conta_contabil") or ""),
            "poder_orgao": str(item.get("poder_orgao") or ""),
            "financeiro_permanente": cls._safe_int(item.get("financeiro_permanente"), 1),
            "ano_fonte_recursos": cls._safe_int(item.get("ano_fonte_recursos"), 0),
            "fonte_recursos": str(fonte) if fonte is not None and str(fonte).strip() != "" else "sem_fonte",
            "valor": cls._safe_float(item.get("valor"), 0.0),
            "natureza_conta": str(item.get("natureza_conta") or "D"),
            "tipo_valor": str(item.get("tipo_valor") or "ending_balance"),
            "entrada_msc": cls._safe_int(item.get("entrada_msc"), 0),
            "complemento_fonte": str(complemento).strip()
            if complemento is not None and str(complemento).strip() != ""
            else None,
            "data_referencia": str(item.get("data_referencia") or ""),
            "data_extracao": extracted_at or datetime.now(timezone.utc).isoformat(),
        }


def extract_and_load_siconfi(
    portal: PortalConfig,
    years: list[int] | None = None,
    db: Connectable | None = None,
    run_dir: Path | None = None,
    save_raw: bool = True,
    session: requests.Session | None = None,
    months: list[int] | None = None,
) -> int:
    """Extrai a MSC Patrimonial do SICONFI por ano, ou só pelas competências AAAAMM de `months`, salvando raw e/ou banco."""
    competencias = parse_competencias(months) if months else []
    years = years or list(range(portal.ano_inicial, date.today().year + 1))
    extractor = SiconfiMscExtractor()
    total_loaded = 0

    if db is not None:
        ensure_siconfi_table(db)

    # Uma janela: cada competência vira um arquivo; sem competências, cada ano inteiro vira um arquivo.
    janelas: list[tuple[str, int, int | None]] = [(f"{ano}_{mes:02d}", ano, mes) for ano, mes in competencias] or [
        (str(year), year, None) for year in years
    ]
    for sufixo, year, mes in janelas:
        logger.info("Extraindo SICONFI MSC Patrimonial para IBGE %s, %s...", portal.cod_ibge, sufixo)
        rows = (
            extractor.extract_competencias(portal.cod_ibge, [(year, mes)], session=session)
            if mes
            else extractor.extract_ano(portal.cod_ibge, year, session=session)
        )
        logger.info("Extraídos %d registros da MSC Patrimonial para %s", len(rows), sufixo)

        if save_raw and run_dir:
            out_file = run_dir / "siconfi_msc_patrimonial" / f"{portal.cod_ibge}_{sufixo}.json"
            out_file.parent.mkdir(parents=True, exist_ok=True)
            out_file.write_text(json.dumps(rows, ensure_ascii=False, indent=2))
            logger.info("Arquivo raw salvo em %s", out_file)

        if db is not None and rows:
            loaded = load_siconfi_msc(db, rows, portal.slug)
            logger.info("Inseridos/atualizados %d registros na tabela siconfi_msc_patrimonial", loaded)
            total_loaded += loaded

    return total_loaded


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    parser = argparse.ArgumentParser(description="Extrai e carrega Matriz de Saldos Contábeis (MSC) do SICONFI")
    parser.add_argument("--portal", required=True, help="Portal slug (obrigatório; o IBGE vem do cadastro)")
    parser.add_argument("--years", nargs="+", type=int, help="Anos a extrair (default: todos desde ano_inicial)")
    parser.add_argument(
        "--months",
        nargs="+",
        type=int,
        help="Competências AAAAMM a extrair (1 requisição por mês); no lugar do ano inteiro",
    )
    parser.add_argument(
        "--with-db",
        action="store_true",
        help="Também carrega no banco de dados após a extração (desaconselhado; prefira elt.load.run)",
    )
    parser.add_argument(
        "--raw-only", action="store_true", help="Compatibilidade legada: extração pura sem tocar no banco"
    )
    parser.add_argument("--load-only", action="store_true", help="Apenas carrega arquivos JSON já existentes no banco")
    parser.add_argument("--dir", help="Diretório customizado de saída ou entrada para raw JSON")
    args = parser.parse_args()
    if args.months and args.years:
        parser.error("use --months ou --years, não os dois")
    try:
        parse_competencias(args.months or [])
    except ValueError as err:
        parser.error(str(err))

    portal = PortalConfig.load(args.portal)

    if args.load_only:
        run_dir = Path(args.dir) if args.dir else Path(f"data/raw_runs/{portal.slug}")
        if not run_dir.exists():
            raise ValueError(f"Diretório {run_dir} não existe.")
        engine = get_engine()
        ensure_siconfi_table(engine)
        total = 0
        for json_file in sorted(run_dir.rglob("*.json")):
            if json_file.parent.name == "siconfi_msc_patrimonial":
                rows = json.loads(json_file.read_text(encoding="utf-8"))
                loaded = load_siconfi_msc(engine, rows, portal.slug)
                logger.info("Carregados %d registros de %s", loaded, json_file)
                total += loaded
        logger.info("Carga concluída. Total: %d registros.", total)
        return

    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    run_dir = Path(args.dir) if args.dir else Path(f"data/raw_runs/{portal.slug}/{timestamp}")
    run_dir.mkdir(parents=True, exist_ok=True)

    db_engine: Connectable | None = get_engine() if (args.with_db and not args.raw_only) else None
    total = extract_and_load_siconfi(
        portal=portal,
        years=args.years,
        months=args.months,
        db=db_engine,
        run_dir=run_dir,
        save_raw=True,
    )
    logger.info("Extração e carga SICONFI concluída. Total de registros carregados: %d", total)


if __name__ == "__main__":
    main()
