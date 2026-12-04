"""Rodada de extract + load das fontes nacionais e estaduais para os tenants sem portal municipal.

Para cada cidade e cada fonte roda `extract/run.py --only <fonte>` e `load/run.py --dir <rodada>` (a CNES roda por
`extract/saude_datasus.py`, que já carrega), em processo separado: a falha de uma cidade ou fonte não derruba as outras.
Cada tentativa vira uma linha em um JSONL (início, fim, duração, linhas por tabela, status e erro), que é o insumo do
relatório de viabilidade e o que torna a rodada retomável: o que já terminou (`ok` ou `no_data`) é pulado, o que falhou
roda de novo.

Só roda no banco local (Regra 15): `DATABASE_URL` precisa apontar para localhost, senão nada executa.

Uso: PYTHONPATH=. uv run --project elt python elt/scripts/run_national_sources.py [--portal <slug> ...] [--limit N]
         [--source <fonte> ...] [--years <ano> ... | --months <AAAAMM> ...] [--log <arquivo>] [--force] [--dry-run]
"""

import argparse
import contextlib
import csv
import json
import logging
import os
import re
import subprocess
import sys
import threading
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path

import yaml
from dotenv import load_dotenv
from elt.core.competencias import parse_competencias
from elt.core.db_guard import DATABASE_URL_HOST_OVERRIDES, LOCAL_HOSTS, NonLocalDatabaseError  # noqa: F401
from elt.core.db_guard import assert_local_database as _assert_local_database

logger = logging.getLogger(__name__)

ROOT = Path(__file__).resolve().parents[2]
PORTALS_DIR = ROOT / "elt" / "portals"
RAW_RUNS_DIR = Path("data/raw_runs")
DEFAULT_LOG_PATH = Path("data/rodadas/fontes-nacionais.jsonl")

STATUS_OK = "ok"
STATUS_NO_DATA = "no_data"
STATUS_FAILED = "failed"
# Carga concluída, mas o extrator registrou requests que falharam (o motivo fica em `error`).
STATUS_PARTIAL = "partial"
COMPLETED_STATUSES = {STATUS_OK, STATUS_NO_DATA, STATUS_PARTIAL}
KNOWN_STATUSES = COMPLETED_STATUSES | {STATUS_FAILED}


@dataclass(frozen=True)
class Source:
    """`extract_key`: valor de `--only` em `extract/run.py`; `None` quando a fonte roda por script próprio.

    `row_files`: arquivos JSON que contam como linhas da fonte (vazio = todos). Na farmácia só o estoque conta: o
    histórico de coletas é gravado mesmo quando a cidade não tem estoque, e contá-lo trocaria `no_data` por `ok`.

    `scope`: `city` roda uma vez por cidade; `state` roda uma vez por UF para todas as cidades pendentes dela, depois
    das fontes por cidade. A CNES lê os mesmos arquivos mensais da UF para qualquer município; chamá-la por cidade
    baixaria tudo de novo a cada uma (cerca de 20 minutos cada). `batch` roda uma vez só para todas as cidades
    pendentes (fonte nacional: um download e uma leitura, filtrando pelo conjunto de cidades do cadastro).
    """

    key: str
    extract_key: str | None = None
    script: str | None = None
    row_files: tuple[str, ...] = ()
    scope: str = "city"
    # Aceita `--months AAAAMM...` (atualização mensal: uma requisição por mês em vez do ano inteiro).
    supports_months: bool = False
    # A fonte consulta o órgão pelo CNPJ da Prefeitura no cadastro (`cnpj_prefeitura`): sem ele a cidade não roda.
    requires_cnpj: bool = False
    # Observação gravada quando a extração termina sem nenhuma linha (vazio pode ser CNPJ que a fonte não usa).
    empty_note: str | None = None
    # Aceita `--incremental` em `extract/run.py` (só compras novas ou ainda em andamento).
    supports_incremental: bool = False
    # A fonte consulta por município: sem `cod_ibge` no cadastro a cidade não roda.
    requires_ibge_code: bool = False
    # Aceita `--delta` em `extract/run.py` (só o que o extrato lista e o raw ainda não tem); a rodada sempre liga.
    supports_delta: bool = False
    # Quantas cidades dessa fonte podem rodar ao mesmo tempo. `None`: sem limite próprio. Todas ficam em 1 (o PNCP
    # recusou 4 requisições em voo no spike) e `--workers` não se aplica a elas. O RGF tem teto 5 e a MSC 3 (decisão de
    # 2026-12-03, após sondagem limpa de 3 e 5 simultâneas); acima disso só com nova sondagem e decisão.
    max_concurrency: int | None = 1
    # O script de escopo UF imprime, na última linha, o resultado de cada cidade (`siops_por_cidade`): a falha de uma
    # não derruba as demais e cada uma ganha o seu status no log.
    reports_per_city: bool = False


# Teto de cidades em paralelo: cada worker abre conexões com o Postgres local (limite padrão de 100 conexões).
MAX_WORKERS = 8
# Teto de cidades do RGF ao mesmo tempo, mesmo com `--workers` maior.
SICONFI_RGF_MAX_CONCURRENCY = 5
# Teto de cidades da MSC ao mesmo tempo. Sobe a 5 só com decisão futura baseada na carga histórica sem 429/5xx.
SICONFI_MSC_MAX_CONCURRENCY = 3

SCOPE_CITY = "city"
SCOPE_STATE = "state"
# Baixa e lê a fonte uma vez para todas as cidades pendentes da rodada, sem agrupar por UF.
SCOPE_BATCH = "batch"


# Ordem da rodada: das fontes mais leves para as maiores (a MSC é a maior tabela federal).
SOURCES = [
    # Varredura nacional paginada e retomável (~2.900 páginas) filtrada pelo conjunto de cidades do cadastro.
    Source(
        "obrasgov",
        extract_key="obrasgov",
        script="elt/extract/obrasgov_lote.py",
        scope=SCOPE_BATCH,
        reports_per_city=True,
    ),
    # Um zip nacional baixado e lido uma vez para todas as cidades; cidade ausente da fonte vira no_data.
    Source(
        "emendas_federais",
        extract_key="emendas_federais",
        script="elt/extract/emendas_federais_lote.py",
        scope=SCOPE_BATCH,
        reports_per_city=True,
    ),
    # Um TABNET por ano para todas as cidades da UF (por cidade seriam ~3 min cada); falha e "tudo ou nada" por cidade.
    Source("siops", script="elt/extract/siops_lote.py", scope=SCOPE_STATE, reports_per_city=True),
    Source("siope", extract_key="siope"),
    Source("siconfi_rgf", extract_key="siconfi_rgf", supports_delta=True, max_concurrency=SICONFI_RGF_MAX_CONCURRENCY),
    Source("tce_estadual", extract_key="tce_estadual"),
    Source(
        "pncp",
        extract_key="pncp",
        requires_cnpj=True,
        requires_ibge_code=True,
        supports_incremental=True,
        max_concurrency=1,
    ),
    Source("farmacia_sus", extract_key="farmacia_sus", row_files=("estoque_medicamentos.json",)),
    Source("siconfi_msc", extract_key="siconfi_msc", supports_months=True, max_concurrency=SICONFI_MSC_MAX_CONCURRENCY),
    # CNES, produção e população: extrai e carrega no mesmo script, uma vez por UF.
    Source("saude_datasus", script="elt/extract/saude_datasus.py", scope=SCOPE_STATE),
]
SOURCE_KEYS = [source.key for source in SOURCES]
# Fora da rodada padrão: só roda com `--source pncp`. A API do PNCP é lenta demais para a escala nacional; as compras
# vêm do repositório do ComprasGov (`elt/extract/comprasgov.py`) em todas as cidades.
DISABLED_BY_DEFAULT = ("pncp",)
DEFAULT_SOURCE_KEYS = [key for key in SOURCE_KEYS if key not in DISABLED_BY_DEFAULT]

# Fontes em que vazio é suspeito quando o raw da cidade já tem linhas: tabela raw consultada (só leitura).
RAW_TABLE_BY_SOURCE = {"siconfi_rgf": "raw_siconfi.siconfi_rgf"}


def count_raw_rows(portal_slug: str, source_key: str) -> int:
    """Linhas que o raw já tem da cidade para a fonte, em transação somente leitura; 0 se não der para consultar."""
    table = RAW_TABLE_BY_SOURCE.get(source_key)
    if not table:
        return 0
    try:
        from elt.core.db import get_engine
        from sqlalchemy import text

        with get_engine().connect() as connection:
            connection = connection.execution_options(postgresql_readonly=True)
            return int(
                connection.execute(
                    text(f"SELECT count(*) FROM {table} WHERE portal_slug = :slug"), {"slug": portal_slug}
                ).scalar_one()
            )
    except Exception as err:
        logger.warning("%s / %s: não deu para conferir o raw (%s); vazio não foi checado", portal_slug, source_key, err)
        return 0


RawRowCounter = Callable[[str, str], int]

NO_CNPJ_REASON = "cnpj_prefeitura não cadastrado"


def read_cnpj_prefeitura(portal_slug: str, portals_dir: Path = PORTALS_DIR) -> str | None:
    """CNPJ da Prefeitura no cadastro (yml do portal), só dígitos; `None` se não houver. Nunca presume outra cidade."""
    data = yaml.safe_load((portals_dir / f"{portal_slug}.yml").read_text(encoding="utf-8")) or {}
    digits = "".join(ch for ch in str(data.get("cnpj_prefeitura") or "") if ch.isdigit())
    return digits or None


CnpjReader = Callable[[str], str | None]

NO_IBGE_CODE_REASON = "cod_ibge não cadastrado"
# Motivos do `no_data` do PNCP, gravados pelo extrator em `pncp/requests.json` (`reason`).
PNCP_REASON_MESSAGES = {
    "sem_publicacao_no_periodo": "sem publicação no período: o município não tem compra da Prefeitura na janela",
    "cod_ibge_invalido": "cod_ibge do cadastro não tem 7 dígitos",
    "sem_cod_ibge": NO_IBGE_CODE_REASON,
    "sem_cnpj": NO_CNPJ_REASON,
    "cnpj_cadastro_nao_confere": (
        "CNPJ do cadastro não confere: não consta no cadastro de órgãos do PNCP e há compras de outros órgãos no município"
    ),
    "cnpj_nao_verificado": (
        "sem compra da Prefeitura e há compras de outros órgãos; não deu para conferir o CNPJ no cadastro de órgãos do PNCP"
    ),
}
PNCP_REQUESTS_FILE = Path("pncp") / "requests.json"


def read_cod_ibge(portal_slug: str, portals_dir: Path = PORTALS_DIR) -> str | None:
    """Código IBGE do município no cadastro (yml do portal), só dígitos; `None` se não houver."""
    data = yaml.safe_load((portals_dir / f"{portal_slug}.yml").read_text(encoding="utf-8")) or {}
    digits = "".join(ch for ch in str(data.get("cod_ibge") or "") if ch.isdigit())
    return digits or None


IbgeReader = Callable[[str], str | None]


def read_requests_log(run_dir: Path) -> dict | None:
    """Contadores de requisições gravados pelo extrator do PNCP na pasta da rodada; `None` se não existirem."""
    log_file = run_dir / PNCP_REQUESTS_FILE
    try:
        data = json.loads(log_file.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None
    return data if isinstance(data, dict) else None


# (comando, saída padrão e erro padrão, código de saída)
CommandResult = subprocess.CompletedProcess
CommandRunner = Callable[[list[str]], CommandResult]


@dataclass(frozen=True)
class Attempt:
    portal_slug: str
    source: str
    status: str
    started_at: str
    finished_at: str
    duration_seconds: float
    rows: int | None
    rows_by_table: dict[str, int]
    error: str | None = None
    # Verdadeiro quando início, fim e duração são os da execução da UF, repartidos entre as cidades dela.
    shared_run: bool = False
    # Janela mensal da tentativa (competências AAAAMM separadas por espaço); vazio = carga anual completa.
    window: str = ""
    # Contadores de requisições da cidade (PNCP): requisições, retentativas, 429, timeouts, espera imposta e de servidor.
    requests_log: dict | None = None
    # Segundos sugeridos de espera quando o servidor recusou (HTTP 429 duplo): a rodada da fonte pausa e a cidade
    # volta a ficar pendente na retomada, mesmo com status `partial`.
    retry_after: int | None = None


def assert_local_database(database_url: str | None) -> None:
    """Recusa `DATABASE_URL` ausente ou fora do localhost (Regra 15)."""
    _assert_local_database(database_url, "DATABASE_URL")


def list_portals_without_provider(portals_dir: Path = PORTALS_DIR) -> list[str]:
    """Slugs dos portais cujo yml tem `provider` vazio, em ordem alfabética."""
    return sorted(
        path.stem
        for path in portals_dir.glob("*.yml")
        if not (yaml.safe_load(path.read_text(encoding="utf-8")) or {}).get("provider")
    )


def _read_log_entries(log_path: Path) -> list[dict]:
    """Linhas válidas do JSONL; uma linha truncada (queda no meio do append) é ignorada com aviso."""
    if not log_path.exists():
        return []
    entries: list[dict] = []
    for number, line in enumerate(log_path.read_text(encoding="utf-8").split("\n"), start=1):
        if not line.strip():
            continue
        try:
            entry = json.loads(line)
        except json.JSONDecodeError:
            logger.warning("%s:%d: linha inválida no log da rodada, ignorada", log_path, number)
            continue
        if isinstance(entry, dict) and {"portal_slug", "source", "status"} <= entry.keys():
            entries.append(entry)
        else:
            logger.warning("%s:%d: registro sem portal_slug, source e status, ignorado", log_path, number)
    return entries


def read_completed(log_path: Path, retry_partial: bool = False, window: str = "") -> set[tuple[str, str]]:
    """(cidade, fonte) cuja última tentativa na mesma janela terminou: o que a retomada não repete.

    `partial` conta como concluído, a menos que `retry_partial` peça para reprocessá-lo. A janela separa a carga anual
    (vazia) de cada atualização mensal: concluir uma não conclui a outra.
    """
    completed_statuses = COMPLETED_STATUSES - ({STATUS_PARTIAL} if retry_partial else set())
    last_status = {
        (entry["portal_slug"], entry["source"]): (
            STATUS_FAILED if entry.get("retry_after") is not None else entry["status"]
        )
        for entry in _read_log_entries(log_path)
        if entry.get("window", "") == window
    }
    return {key for key, status in last_status.items() if status in completed_statuses}


def select_pending(
    portals: list[str], sources: list[str], completed: set[tuple[str, str]], limit: int | None
) -> list[tuple[str, list[str]]]:
    """Cidades com fonte pendente (só as primeiras `limit`, para rodar em lotes) e as fontes que faltam em cada uma."""
    pending = [
        (portal, missing)
        for portal in portals
        if (missing := [source for source in sources if (portal, source) not in completed])
    ]
    return pending[:limit] if limit is not None else pending


def count_rows_by_table(run_dir: Path, only_files: tuple[str, ...] = ()) -> dict[str, int]:
    """Linhas dos JSON da rodada, por pasta (tabela raw de destino); `only_files` restringe aos arquivos que contam."""
    counts: dict[str, int] = {}
    for json_file in sorted(run_dir.rglob("*.json")):
        if only_files and json_file.name not in only_files:
            continue
        data = json.loads(json_file.read_text(encoding="utf-8"))
        if isinstance(data, list):
            counts[json_file.parent.name] = counts.get(json_file.parent.name, 0) + len(data)
    return counts


def first_extractor_error(run_dir: Path) -> str | None:
    failed_file = run_dir / "failed_requests.csv"
    if not failed_file.exists():
        return None
    with failed_file.open(newline="", encoding="utf-8") as f:
        row = next(csv.DictReader(f), None)
    return f"{row.get('fonte') or row.get('listagem')}: {row.get('error')}" if row else None


def _siconfi_retry_after(error: str | None) -> int | None:
    """Segundos de `retry_after=NNNs` na falha da extração (espera do SICONFI acima do teto); None se não houver."""
    match = re.search(r"retry_after=(\d+)s", error or "")
    return int(match.group(1)) if match else None


def _tail(result: CommandResult) -> str:
    text = (result.stderr or result.stdout or "").strip().splitlines()
    return text[-1] if text else f"código de saída {result.returncode}"


def subprocess_runner(command: list[str]) -> CommandResult:
    return subprocess.run(command, capture_output=True, text=True, env={**os.environ, "PYTHONPATH": "."})


def python_command(script: str, *args: str) -> list[str]:
    return ["uv", "run", "--project", "elt", "python", script, *args]


def window_of(months: list[int] | None) -> str:
    """Identifica a janela mensal no log: as competências AAAAMM, ordenadas e sem repetição."""
    return " ".join(str(month) for month in sorted(set(months or [])))


def run_source(
    portal_slug: str,
    source: Source,
    *,
    years: list[int] | None = None,
    months: list[int] | None = None,
    runner: CommandRunner = subprocess_runner,
    raw_runs_dir: Path = RAW_RUNS_DIR,
    raw_row_count: RawRowCounter = count_raw_rows,
    cnpj_reader: CnpjReader = read_cnpj_prefeitura,
    ibge_reader: IbgeReader = read_cod_ibge,
    incremental: bool = False,
) -> Attempt:
    """Extrai e carrega uma fonte de uma cidade; nunca levanta: a falha vira `Attempt` com status `failed`."""
    started = datetime.now(timezone.utc)
    use_months = bool(months) and source.supports_months
    year_args = (
        ["--months", *(str(m) for m in months or [])]
        if use_months
        else (["--years", *(str(y) for y in years)] if years else [])
    )
    window = window_of(months) if use_months else ""

    def finish(
        status: str,
        rows_by_table: dict[str, int] | None = None,
        error: str | None = None,
        requests_log: dict | None = None,
        retry_after: int | None = None,
    ) -> Attempt:
        finished = datetime.now(timezone.utc)
        return Attempt(
            portal_slug=portal_slug,
            source=source.key,
            status=status,
            started_at=started.isoformat(),
            finished_at=finished.isoformat(),
            duration_seconds=round((finished - started).total_seconds(), 3),
            rows=sum(rows_by_table.values()) if rows_by_table is not None else None,
            rows_by_table=rows_by_table or {},
            error=error,
            window=window,
            requests_log=requests_log,
            retry_after=retry_after,
        )

    try:
        if source.requires_cnpj and not cnpj_reader(portal_slug):
            # Sem CNPJ no cadastro nada é chamado: a cidade fica registrada como sem dado, nunca como ok.
            return finish(STATUS_NO_DATA, error=NO_CNPJ_REASON)
        if source.requires_ibge_code and not ibge_reader(portal_slug):
            return finish(STATUS_NO_DATA, error=NO_IBGE_CODE_REASON)
        if source.script:
            result = runner(python_command(source.script, "--portal", portal_slug, *year_args))
            return (
                finish(STATUS_OK, error=None) if result.returncode == 0 else finish(STATUS_FAILED, error=_tail(result))
            )

        # Pasta própria por (cidade, fonte): achar "a pasta mais nova" erra quando fontes da mesma cidade rodam juntas.
        run_dir = raw_runs_dir / portal_slug / f"{datetime.now().strftime('%Y%m%d_%H%M%S_%f')}_{source.key}"
        incremental_args = ["--incremental"] if incremental and source.supports_incremental else []
        delta_args = ["--delta"] if source.supports_delta else []
        extract = runner(
            python_command(
                "elt/extract/run.py",
                "--portal",
                portal_slug,
                "--run-dir",
                str(run_dir),
                "--only",
                str(source.extract_key),
                *year_args,
                *incremental_args,
                *delta_args,
            )
        )
        if extract.returncode != 0 or not run_dir.is_dir():
            return finish(STATUS_FAILED, error=_tail(extract) if extract.returncode != 0 else "extração sem diretório")
        rows_by_table = count_rows_by_table(run_dir, source.row_files)
        extractor_error = first_extractor_error(run_dir)
        siconfi_pause = _siconfi_retry_after(extractor_error) if source.key.startswith("siconfi") else None
        if siconfi_pause is not None:
            # O SICONFI pediu espera acima do teto: nada foi carregado, a cidade fica pendente e a fonte pausa.
            return finish(STATUS_PARTIAL, {}, f"HTTP 429: rodada pausada ({extractor_error})", None, siconfi_pause)
        requests_log = read_requests_log(run_dir) if source.key == "pncp" else None
        if requests_log and requests_log.get("error"):
            # Resposta incompleta ou requisição que não passou: a cidade não vale como carregada e repete na retomada.
            return finish(STATUS_FAILED, rows_by_table, str(requests_log["error"]), requests_log)
        if requests_log and requests_log.get("rate_limited"):
            # Nada da cidade foi gravado: a retomada recomeça nela e a rodada do PNCP pausa.
            return finish(
                STATUS_PARTIAL,
                {},
                "HTTP 429: rodada do PNCP pausada",
                requests_log,
                int(requests_log.get("retry_after_seconds") or 0),
            )
        load = runner(python_command("elt/load/run.py", "--portal", portal_slug, "--dir", str(run_dir)))
        if load.returncode != 0:
            return finish(STATUS_FAILED, rows_by_table, extractor_error or _tail(load), requests_log)
        if extractor_error:
            return finish(STATUS_PARTIAL, rows_by_table, extractor_error, requests_log)
        if sum(rows_by_table.values()):
            return finish(STATUS_OK, rows_by_table, requests_log=requests_log)
        if requests_log and requests_log.get("reason") in PNCP_REASON_MESSAGES:
            reason = PNCP_REASON_MESSAGES[requests_log["reason"]]
            prefix = "incremental: " if incremental_args else ""
            return finish(STATUS_NO_DATA, rows_by_table, prefix + reason, requests_log)
        if incremental_args:
            return finish(STATUS_NO_DATA, rows_by_table, "incremental: nenhuma compra nova ou em andamento")
        if source.empty_note:
            return finish(STATUS_NO_DATA, rows_by_table, source.empty_note)
        existing = raw_row_count(portal_slug, source.key) if source.key in RAW_TABLE_BY_SOURCE else 0
        if existing:
            # Sem linhas agora, mas o raw da cidade já tinha: pode ser extrato incompleto, não ausência de dado.
            error = f"suspeito: veio vazio, mas o raw já tem {existing} linhas desta fonte; conferir o extrato"
            logger.warning("%s / %s: %s", portal_slug, source.key, error)
            return finish(STATUS_NO_DATA, rows_by_table, error)
        return finish(STATUS_NO_DATA, rows_by_table)
    except Exception as err:  # a rodada segue para a próxima cidade e fonte
        return finish(STATUS_FAILED, error=f"{type(err).__name__}: {err}")


def read_portal_uf(portal_slug: str, portals_dir: Path = PORTALS_DIR) -> str:
    uf = (yaml.safe_load((portals_dir / f"{portal_slug}.yml").read_text(encoding="utf-8")) or {}).get("uf")
    if not uf:
        raise ValueError(f"portal {portal_slug} sem uf no yml")
    return str(uf)


DATASUS_CONFIG_PATH = ROOT / "elt" / "fontes" / "saude_datasus.yml"


def datasus_gap(uf: str, config_path: Path = DATASUS_CONFIG_PATH) -> str | None:
    """Motivo de a UF não ter fonte do DATASUS configurada; `None` quando tem.

    O extrator só avisa e sai com código 0 para UF sem fonte, então o runner confere a configuração antes de chamar:
    sem isso as cidades da UF sairiam `ok` sem nenhuma linha.
    """
    config = yaml.safe_load(config_path.read_text(encoding="utf-8")) or {}
    if uf in {str(fonte.get("uf")) for fonte in config.get("fontes") or []}:
        return None
    declarada = next(
        (item for item in config.get("ufs_sem_fonte") or [] if isinstance(item, dict) and item.get("uf") == uf), None
    )
    motivo = f": {declarada['motivo']}" if declarada and declarada.get("motivo") else ""
    return f"UF {uf} sem fonte do DATASUS configurada (ufs_sem_fonte): não coberto{motivo}"


# Fontes de escopo UF que só cobrem as UFs configuradas: fonte -> verificação (motivo da lacuna, ou `None`).
STATE_COVERAGE_CHECKS: dict[str, Callable[[str], str | None]] = {"saude_datasus": datasus_gap}


def run_state_source(
    portal_slugs: list[str],
    source: Source,
    *,
    years: list[int] | None = None,
    runner: CommandRunner = subprocess_runner,
) -> list[Attempt]:
    """Roda uma fonte de escopo UF uma única vez para as cidades da mesma UF; cada cidade ganha a sua linha de log.

    O tempo registrado é o da execução inteira e fica marcado como compartilhado (`shared_run`). Nunca levanta.
    """
    started = datetime.now(timezone.utc)
    year_args = ["--years", *(str(y) for y in years)] if years else []
    try:
        result = runner(python_command(str(source.script), "--portais", *portal_slugs, *year_args))
        status, error = (STATUS_OK, None) if result.returncode == 0 else (STATUS_FAILED, _tail(result))
        por_cidade = _read_per_city_report(result.stdout) if source.reports_per_city and status == STATUS_OK else {}
    except Exception as err:  # a rodada segue para as outras UFs
        status, error, por_cidade = STATUS_FAILED, f"{type(err).__name__}: {err}", {}
    finished = datetime.now(timezone.utc)

    def attempt_of(slug: str) -> Attempt:
        # Cidade ausente do relatório não pode valer como carregada: falha e repete na retomada.
        report = por_cidade.get(slug) if source.reports_per_city and status == STATUS_OK else None
        cidade_status, cidade_error, cidade_rows = (
            (
                report["status"] if report.get("status") in KNOWN_STATUSES else STATUS_FAILED,
                report.get("error")
                if report.get("status") in KNOWN_STATUSES
                else f"status desconhecido no relatório do lote: {report.get('status')!r}",
                report.get("rows"),
            )
            if report is not None
            else (STATUS_FAILED, "cidade sem resultado no relatório do lote", None)
            if source.reports_per_city and status == STATUS_OK
            else (status, error, None)
        )
        return Attempt(
            portal_slug=slug,
            source=source.key,
            status=cidade_status,
            started_at=started.isoformat(),
            finished_at=finished.isoformat(),
            duration_seconds=round((finished - started).total_seconds(), 3),
            rows=cidade_rows,
            rows_by_table={},
            error=cidade_error,
            shared_run=True,
        )

    return [attempt_of(slug) for slug in portal_slugs]


def _read_per_city_report(stdout: str | None) -> dict[str, dict]:
    """Lê `{"por_cidade": {...}}` (ou `siops_por_cidade`) da última linha JSON da saída do script de lote."""
    for line in reversed((stdout or "").strip().splitlines()):
        try:
            report = json.loads(line)
        except ValueError:
            continue
        if not isinstance(report, dict):
            continue
        for key in ("por_cidade", "siops_por_cidade"):
            if isinstance(report.get(key), dict):
                return report[key]
    return {}


def append_attempt(log_path: Path, attempt: Attempt) -> None:
    log_path.parent.mkdir(parents=True, exist_ok=True)
    # Depois de uma queda no meio do append o arquivo termina sem quebra de linha; sem ela o registro novo colaria nele.
    needs_newline = log_path.exists() and log_path.stat().st_size > 0 and not log_path.read_bytes().endswith(b"\n")
    with log_path.open("a", encoding="utf-8") as f:
        f.write(("\n" if needs_newline else "") + json.dumps(attempt.__dict__, ensure_ascii=False) + "\n")


def _log_attempt(attempt: Attempt) -> None:
    logger.info(
        "%s / %s: %s em %.1fs%s, %s linhas%s",
        attempt.portal_slug,
        attempt.source,
        attempt.status,
        attempt.duration_seconds,
        " (execução da UF)" if attempt.shared_run else "",
        attempt.rows if attempt.rows is not None else "n/d",
        f" ({attempt.error})" if attempt.error else "",
    )


def run_round(
    portals: list[str],
    sources: list[str],
    *,
    log_path: Path = DEFAULT_LOG_PATH,
    limit: int | None = None,
    years: list[int] | None = None,
    months: list[int] | None = None,
    force: bool = False,
    retry_partial: bool = False,
    runner: CommandRunner = subprocess_runner,
    raw_runs_dir: Path = RAW_RUNS_DIR,
    portal_uf: Callable[[str], str] = read_portal_uf,
    raw_row_count: RawRowCounter = count_raw_rows,
    cnpj_reader: CnpjReader = read_cnpj_prefeitura,
    ibge_reader: IbgeReader = read_cod_ibge,
    state_coverage: dict[str, Callable[[str], str | None]] | None = None,
    workers: int = 1,
    incremental: bool = False,
    paused: list[tuple[str, str]] | None = None,
) -> list[Attempt]:
    """`paused`, se informada, recebe (cidade, fonte) das cidades que ficaram pendentes por pausa da rodada."""
    coverage_checks = STATE_COVERAGE_CHECKS if state_coverage is None else state_coverage
    completed = set() if force else read_completed(log_path, retry_partial, window_of(months))
    plan = select_pending(portals, sources, completed, limit)
    by_key = {source.key: source for source in SOURCES}
    attempts: list[Attempt] = []
    log_lock = threading.Lock()

    def record(attempt: Attempt) -> None:
        # Uma linha por append, sob trava: threads de workers não intercalam registros no JSONL.
        with log_lock:
            append_attempt(log_path, attempt)
            _log_attempt(attempt)
            attempts.append(attempt)

    city_tasks = [
        (portal_slug, by_key[key])
        for portal_slug, missing in plan
        for key in missing
        if by_key[key].scope == SCOPE_CITY
    ]
    source_slots = {
        source.key: threading.BoundedSemaphore(source.max_concurrency)
        for _, source in city_tasks
        if source.max_concurrency is not None
    }

    for _, capped in {(source.key, source) for _, source in city_tasks if source.max_concurrency is not None}:
        if capped.max_concurrency and workers > capped.max_concurrency > 1:
            logger.warning(
                "%s: --workers %d acima do teto da fonte; usando %d cidades ao mesmo tempo",
                capped.key,
                workers,
                capped.max_concurrency,
            )

    paused_sources: set[str] = set()

    def run_city_task(task: tuple[str, Source]) -> Attempt | None:
        portal_slug, source = task
        slot = source_slots.get(source.key)
        with slot if slot is not None else contextlib.nullcontext():
            if source.key in paused_sources:
                # Rodada pausada (HTTP 429 duplo): a cidade fica sem registro e a retomada a pega.
                logger.warning("%s / %s: rodada pausada, cidade fica pendente", portal_slug, source.key)
                if paused is not None:
                    paused.append((portal_slug, source.key))
                return None
            logger.info("%s / %s: iniciando", portal_slug, source.key)
            try:
                attempt = run_source(
                    portal_slug,
                    source,
                    years=years,
                    months=months,
                    runner=runner,
                    raw_runs_dir=raw_runs_dir,
                    raw_row_count=raw_row_count,
                    cnpj_reader=cnpj_reader,
                    ibge_reader=ibge_reader,
                    incremental=incremental,
                )
            except Exception as err:  # falha de uma cidade nunca derruba as outras
                now = datetime.now(timezone.utc).isoformat()
                attempt = Attempt(
                    portal_slug, source.key, STATUS_FAILED, now, now, 0.0, None, {}, f"{type(err).__name__}: {err}"
                )
            if attempt.retry_after is not None:
                # Ainda com o slot: quem espera o semáforo confere `paused_sources` só depois de pegá-lo.
                paused_sources.add(source.key)
        record(attempt)
        return attempt

    with ThreadPoolExecutor(max_workers=max(1, workers)) as pool:
        city_attempts = list(pool.map(run_city_task, city_tasks))
    # O retorno segue a ordem do plano, não a de término; o JSONL fica na ordem de término.
    attempts[:] = [attempt for attempt in city_attempts if attempt is not None]

    # Fontes em lote: uma execução para todas as cidades pendentes, antes das fontes por UF.
    for source in (by_key[key] for key in sources if by_key[key].scope == SCOPE_BATCH):
        pending = [portal_slug for portal_slug, missing in plan if source.key in missing]
        if not pending:
            continue
        logger.info("%s: iniciando em lote (%d cidade(s))", source.key, len(pending))
        for attempt in run_state_source(pending, source, years=years, runner=runner):
            record(attempt)

    # Fontes de UF por último: uma execução por UF cobre todas as cidades pendentes dela.
    for source in (by_key[key] for key in sources if by_key[key].scope == SCOPE_STATE):
        pending = [portal_slug for portal_slug, missing in plan if source.key in missing]
        by_uf: dict[str, list[str]] = {}
        for portal_slug in pending:
            try:
                by_uf.setdefault(portal_uf(portal_slug), []).append(portal_slug)
            except Exception as err:  # yml sem uf ou ilegível: só essa cidade falha
                now = datetime.now(timezone.utc).isoformat()
                record(
                    Attempt(
                        portal_slug, source.key, STATUS_FAILED, now, now, 0.0, None, {}, f"{type(err).__name__}: {err}"
                    )
                )
        for uf, slugs in sorted(by_uf.items()):
            check = coverage_checks.get(source.key)
            gap = check(uf) if check else None
            if gap:
                # Não coberto não é erro nem sucesso: nada foi chamado e a cidade fica registrada como sem dado.
                logger.warning("%s / %s: %s", ", ".join(slugs), source.key, gap)
                now = datetime.now(timezone.utc).isoformat()
                for slug in slugs:
                    record(Attempt(slug, source.key, STATUS_NO_DATA, now, now, 0.0, None, {}, gap))
                continue
            logger.info("%s / %s: iniciando (UF %s, %d cidade(s))", ", ".join(slugs), source.key, uf, len(slugs))
            for attempt in run_state_source(slugs, source, years=years, runner=runner):
                record(attempt)
    return attempts


def format_summary(attempts: list[Attempt]) -> str:
    headers = ("portal_slug", "source", "status", "rows", "seconds", "error")
    rows = [
        (
            a.portal_slug,
            a.source,
            a.status,
            "n/d" if a.rows is None else str(a.rows),
            f"{a.duration_seconds:.1f}",
            a.error or "",
        )
        for a in attempts
    ]
    widths = [max([len(h), *(len(row[i]) for row in rows)]) for i, h in enumerate(headers)]
    return "\n".join(
        "  ".join(cell.ljust(widths[i]) for i, cell in enumerate(line)).rstrip() for line in [headers, *rows]
    )


def pending_summary(attempts: list[Attempt], paused: list[tuple[str, str]]) -> str | None:
    """Linha de resumo da pausa por 429: pendentes = cidades puladas + a que causou a pausa (`retry_after`)."""
    causing = [a for a in attempts if a.retry_after is not None]
    if not causing and not paused:
        return None
    resume_after = max((a.retry_after or 0 for a in causing), default=0)
    return (
        f"{len(paused) + len(causing)} cidades pendentes: rodada pausada por HTTP 429; "
        f"esperar ~{resume_after}s e rodar de novo (retomada pega só as pendentes)"
    )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--portal", nargs="+", help="slugs (default: todos os portais sem provider)")
    parser.add_argument("--limit", type=int, help="só as N primeiras cidades com fonte pendente (lote)")
    parser.add_argument(
        "--source", nargs="+", choices=SOURCE_KEYS, help=f"fontes (default: {' '.join(DEFAULT_SOURCE_KEYS)})"
    )
    parser.add_argument("--years", nargs="+", type=int, help="anos a extrair (default: desde o ano inicial do portal)")
    parser.add_argument(
        "--months",
        nargs="+",
        type=int,
        help="competências AAAAMM: atualização mensal (1 requisição por mês); só vale para a MSC (siconfi_msc)",
    )
    parser.add_argument("--log", type=Path, default=DEFAULT_LOG_PATH, help="JSONL com uma linha por tentativa")
    parser.add_argument("--force", action="store_true", help="repete também o que já terminou bem")
    parser.add_argument(
        "--retry-partial", action="store_true", help="repete só o que terminou `partial` (requests que falharam)"
    )
    parser.add_argument(
        "--workers",
        type=int,
        default=1,
        help=f"cidades em paralelo (1 a {MAX_WORKERS}; padrão 1). Cada uma abre a própria conexão com o Postgres local; "
        "cada fonte tem teto próprio (RGF 5, MSC 3); o PNCP e as demais fontes rodam uma cidade por vez (o PNCP, 1 requisição por segundo)",
    )
    parser.add_argument(
        "--incremental",
        action="store_true",
        help="PNCP: só compras atualizadas desde a última carga, menos 2 dias (sem a flag, janela completa de 12 meses)",
    )
    parser.add_argument("--dry-run", action="store_true", help="mostra o plano sem executar nada")
    args = parser.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")

    if not 1 <= args.workers <= MAX_WORKERS:
        parser.error(f"--workers deve ficar entre 1 e {MAX_WORKERS}")
    if args.months and args.years:
        parser.error("use --months ou --years, não os dois")
    if args.months:
        try:
            parse_competencias(args.months)
        except ValueError as err:
            parser.error(str(err))
    portals = args.portal or list_portals_without_provider()
    monthly_keys = [source.key for source in SOURCES if source.supports_months]
    sources = args.source or (monthly_keys if args.months else DEFAULT_SOURCE_KEYS)
    if args.months and (unsupported := [key for key in sources if key not in monthly_keys]):
        parser.error(f"--months só vale para {', '.join(monthly_keys)}; sem janela mensal: {', '.join(unsupported)}")
    if args.dry_run:
        completed = set() if args.force else read_completed(args.log, args.retry_partial, window_of(args.months))
        for portal_slug, missing in select_pending(portals, sources, completed, args.limit):
            print(f"{portal_slug}: {' '.join(missing)}")
        print("[dry-run: nada executado]")
        return 0

    load_dotenv()
    try:
        assert_local_database(os.environ.get("DATABASE_URL"))
    except NonLocalDatabaseError as err:
        print(f"erro: {err}", file=sys.stderr)
        return 2

    if args.years and "pncp" in sources:
        logger.warning(
            "--years não vale para o PNCP (janela fixa de 12 meses a partir de hoje); "
            "compras mais antigas já carregadas não são atualizadas"
        )
    paused: list[tuple[str, str]] = []
    attempts = run_round(
        portals,
        sources,
        log_path=args.log,
        limit=args.limit,
        years=args.years,
        months=args.months,
        force=args.force,
        retry_partial=args.retry_partial,
        workers=args.workers,
        incremental=args.incremental,
        paused=paused,
    )
    print(format_summary(attempts))
    if message := pending_summary(attempts, paused):
        print(message)
    return 1 if any(a.status == STATUS_FAILED for a in attempts) else 0


if __name__ == "__main__":
    sys.exit(main())
