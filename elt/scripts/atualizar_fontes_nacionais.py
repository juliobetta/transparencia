"""Atualiza, em fases, as fontes nacionais das cidades sem provedor municipal e relata linhas antes e depois.

Orquestrador fino sobre `run_national_sources.py` (não duplica a lógica de rodada). Só roda no banco local (Regra 15).
A rodada tem log próprio por dia (`data/rodadas/atualizacao-AAAAMMDD.jsonl`): reexecutar no mesmo dia retoma de onde
parou; no dia seguinte o log é novo e tudo volta a atualizar.

Fases (cada uma só começa quando a anterior termina; PNCP, MSC e ComprasGov nunca rodam em paralelo):
 1. fontes baratas por cidade (`--workers`): siope, siconfi_rgf, tce_estadual, farmacia_sus;
 1b. fontes em lote, uma execução para todas as cidades (um download e uma leitura): obrasgov (varredura nacional retomável) e emendas_federais;
 2. fontes por UF, uma vez por estado: siops, saude_datasus e emendas_estaduais;
 3. ComprasGov: incremental pelo controle `raw_comprasgov.arquivos` (só baixa o mês cujo arquivo mudou);
 4. PNCP, serial, desligado por padrão (só com `--fonte pncp`): `--incremental` para quem já tem raw;
 5. MSC, até 3 cidades ao mesmo tempo (`--workers`): últimos N meses fechados para quem já tem raw; histórico completo para quem não tem;
 6. inep_censo: só com `--fonte inep_censo` (anual).

Decisão de implementação: o ComprasGov e as emendas estaduais são chamados direto daqui (cada um tem extrator
próprio, sem `--portal`), em vez de entrarem em `SOURCES`; o ComprasGov cobre o cadastro inteiro por `cod_ibge`.
O padrão de cidades é o de `run_national_sources` (portais sem provedor): cidades com provedor municipal ficam fora.

Uso: PYTHONPATH=. uv run --project elt python elt/scripts/atualizar_fontes_nacionais.py [--portal <slug> ...]
         [--fonte <fonte> ...] [--workers N] [--meses-msc N] [--dry-run] [--log <arquivo>]
"""

import argparse
import json
import logging
import os
import sys
import time
from collections.abc import Callable
from dataclasses import dataclass
from datetime import date, datetime, timezone
from pathlib import Path

import yaml
from dotenv import load_dotenv
from elt.core.db_guard import NonLocalDatabaseError, assert_local_database, mask_secrets
from elt.scripts import run_national_sources as national
from elt.scripts.run_national_sources import CommandRunner, python_command

logger = logging.getLogger(__name__)

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_LOG_DIR = Path("data/rodadas")
EMENDAS_ESTADUAIS_CONFIG = ROOT / "elt" / "fontes" / "emendas_estaduais.yml"

PHASE_CHEAP = ("siope", "siconfi_rgf", "tce_estadual", "farmacia_sus")
PHASE_BATCH = ("obrasgov", "emendas_federais")
PHASE_STATE = ("siops", "saude_datasus")
SOURCE_ESTADUAIS = "emendas_estaduais"
SOURCE_COMPRASGOV = "comprasgov"
SOURCE_PNCP = "pncp"
SOURCE_MSC = "siconfi_msc"
SOURCE_INEP = "inep_censo"
ALL_SOURCES = (
    *PHASE_CHEAP,
    *PHASE_BATCH,
    *PHASE_STATE,
    SOURCE_ESTADUAIS,
    SOURCE_COMPRASGOV,
    SOURCE_PNCP,
    SOURCE_MSC,
    SOURCE_INEP,
)
# O PNCP (API) fica desligado: as compras vêm do ComprasGov. Só roda com `--fonte pncp`.
DEFAULT_SOURCES = tuple(key for key in ALL_SOURCES if key not in (SOURCE_INEP, SOURCE_PNCP))
DEFAULT_MSC_MONTHS = 3

STATUS_NO_NEWS = "sem_novidade"

# Tabelas raw de cada fonte (prefixo `schema.` ou `schema.tabela`), para a foto antes/depois por cidade.
SOURCE_TABLES = {
    "obrasgov": ("raw_obrasgov.",),
    "emendas_federais": ("raw_emendas_federais.",),
    "siope": ("raw_siope.",),
    "siconfi_rgf": ("raw_siconfi.siconfi_rgf",),
    "tce_estadual": ("raw_tcerj.",),
    "farmacia_sus": ("raw_farmacia_sus.",),
    "siops": ("raw_siops.",),
    "saude_datasus": ("raw_saude_rede.",),
    SOURCE_ESTADUAIS: ("raw_emendas_estaduais.",),
    SOURCE_COMPRASGOV: ("raw_comprasgov.",),
    SOURCE_PNCP: ("raw_pncp.",),
    SOURCE_MSC: ("raw_siconfi.siconfi_msc_patrimonial",),
    SOURCE_INEP: ("raw_inep_censo.",),
}


@dataclass(frozen=True)
class Window:
    """Janela de atualização: anos (ano anterior e corrente) e as últimas competências fechadas da MSC."""

    years: list[int]
    closed_months: list[int]


@dataclass(frozen=True)
class ReportRow:
    source: str
    portal_slug: str
    status: str
    rows_before: int
    rows_after: int
    duration_seconds: float
    note: str = ""


Counter = Callable[[str, str], int]  # (fonte, cidade) -> linhas no raw
HasRawCheck = Callable[[str, str], bool]  # (fonte, cidade) -> a cidade já tem raw da fonte


def compute_window(today: date, closed_months: int = DEFAULT_MSC_MONTHS) -> Window:
    """Ano anterior e corrente; MSC dos `closed_months` meses fechados antes do mês corrente."""
    months = [
        (today.year * 12 + today.month - 1 - back) for back in range(closed_months, 0, -1)
    ]  # mês corrente não está fechado
    return Window(
        years=[today.year - 1, today.year],
        closed_months=[(index // 12) * 100 + index % 12 + 1 for index in months],
    )


def log_path_for(today: date, log_dir: Path = DEFAULT_LOG_DIR) -> Path:
    return log_dir / f"atualizacao-{today:%Y%m%d}.jsonl"


def states_with_source(portals: list[str], portal_uf: Callable[[str], str] = national.read_portal_uf) -> list[str]:
    """Códigos de fonte de emendas estaduais das UFs das cidades escolhidas (uma execução por fonte)."""
    ufs = {portal_uf(slug) for slug in portals}
    config = yaml.safe_load(EMENDAS_ESTADUAIS_CONFIG.read_text(encoding="utf-8")) or {}
    return [str(f["codigo_fonte"]) for f in config.get("fontes") or [] if f.get("uf") in ufs]


def plan_phases(portals: list[str], sources: tuple[str, ...], window: Window, log_path: Path) -> list[str]:
    """Texto do plano por fase e por cidade (dry-run): só lê o log, sem rede nem banco."""
    completed = national.read_completed(log_path)
    completed_months = national.read_completed(log_path, window=national.window_of(window.closed_months))
    chosen = set(sources)
    lines: list[str] = [f"janela: anos {window.years}; MSC (quem já tem raw): competências {window.closed_months}"]

    def pending_of(keys: tuple[str, ...], done: set[tuple[str, str]]) -> list[tuple[str, list[str]]]:
        return national.select_pending(portals, [k for k in keys if k in chosen], done, None)

    lines.append("fase 1: fontes baratas por cidade")
    lines += [f"  {slug}: {' '.join(missing)}" for slug, missing in pending_of(PHASE_CHEAP, completed)]
    lines.append("fase 1b: fontes em lote (uma execução para todas as cidades)")
    lines += [f"  {slug}: {' '.join(missing)}" for slug, missing in pending_of(PHASE_BATCH, completed)]
    lines.append("fase 2: fontes por UF (uma vez por estado)")
    lines += [f"  {slug}: {' '.join(missing)}" for slug, missing in pending_of(PHASE_STATE, completed)]
    if SOURCE_ESTADUAIS in chosen:
        lines += [f"  emendas_estaduais: {code}" for code in states_with_source(portals)]
    if SOURCE_COMPRASGOV in chosen:
        lines.append("fase 3: comprasgov (incremental pelo controle de arquivos; cadastro inteiro)")
    if SOURCE_PNCP in chosen:
        lines.append("fase 4: pncp, serial (--incremental com raw; janela completa sem raw)")
        lines += [f"  {slug}: pncp" for slug, _ in pending_of((SOURCE_PNCP,), completed)]
    lines.append("fase 5: msc, até 3 cidades ao mesmo tempo (últimos meses com raw; histórico completo sem raw)")
    lines += [f"  {slug}: siconfi_msc" for slug, _ in pending_of((SOURCE_MSC,), completed_months | completed)]
    if SOURCE_INEP in chosen:
        lines.append("fase 6: inep_censo (anual)")
    return lines


def run_update(
    portals: list[str],
    sources: tuple[str, ...],
    *,
    window: Window,
    log_path: Path,
    runner: CommandRunner = national.subprocess_runner,
    counter: Counter,
    has_raw: HasRawCheck,
    refresh: Callable[[], None] = lambda: None,
    workers: int = 1,
    clock: Callable[[], float] = time.monotonic,
) -> list[ReportRow]:
    """Roda as fases na ordem e devolve a linha do relatório por fonte e cidade."""
    chosen = set(sources)
    before = {(key, slug): counter(key, slug) for key in sources for slug in portals}
    attempts: list[national.Attempt] = []
    extra: list[ReportRow] = []

    def round_of(keys: list[str], **options) -> None:
        keys = [key for key in keys if key in chosen]
        if keys:
            attempts.extend(national.run_round(portals, keys, log_path=log_path, runner=runner, **options))

    round_of(list(PHASE_CHEAP), years=window.years, workers=workers)
    round_of(list(PHASE_BATCH), years=window.years)
    round_of(list(PHASE_STATE), years=window.years)
    if SOURCE_ESTADUAIS in chosen:
        extra += run_command_sources(
            [
                (code, python_command("elt/extract/emendas_estaduais.py", "--fonte", code))
                for code in states_with_source(portals)
            ],
            SOURCE_ESTADUAIS,
            runner,
            clock,
        )
    if SOURCE_COMPRASGOV in chosen:
        extra += run_command_sources(
            [("cadastro", python_command("elt/extract/comprasgov.py"))], SOURCE_COMPRASGOV, runner, clock
        )
    with_pncp = [slug for slug in portals if has_raw(SOURCE_PNCP, slug)]
    if SOURCE_PNCP in chosen:
        attempts.extend(
            national.run_round(with_pncp, [SOURCE_PNCP], log_path=log_path, runner=runner, incremental=True)
        )
        attempts.extend(
            national.run_round(
                [s for s in portals if s not in with_pncp], [SOURCE_PNCP], log_path=log_path, runner=runner
            )
        )
    if SOURCE_MSC in chosen:
        with_msc = [slug for slug in portals if has_raw(SOURCE_MSC, slug)]
        attempts.extend(
            national.run_round(
                with_msc, [SOURCE_MSC], log_path=log_path, runner=runner, months=window.closed_months, workers=workers
            )
        )
        attempts.extend(
            national.run_round(
                [s for s in portals if s not in with_msc],
                [SOURCE_MSC],
                log_path=log_path,
                runner=runner,
                workers=workers,
            )
        )
    if SOURCE_INEP in chosen:
        extra += run_command_sources(
            [
                (
                    slug,
                    python_command("elt/extract/inep_censo.py", "--portal", slug, "--years", *map(str, window.years)),
                )
                for slug in portals
            ],
            SOURCE_INEP,
            runner,
            clock,
        )
    refresh()  # as contagens do `depois` não podem vir do cache de antes das fases
    return report_rows(attempts, extra, before, counter, portals)


def run_command_sources(
    commands: list[tuple[str, list[str]]], source: str, runner: CommandRunner, clock: Callable[[], float]
) -> list[ReportRow]:
    """Fontes com comando próprio (ComprasGov, emendas estaduais, INEP): um comando por item, sequencial."""
    rows: list[ReportRow] = []
    for label, command in commands:
        started = clock()
        result = runner(command)
        status = national.STATUS_OK if result.returncode == 0 else national.STATUS_FAILED
        rows.append(
            ReportRow(
                source,
                label,
                status,
                0,
                0,
                round(clock() - started, 2),
                "" if status == "ok" else mask_secrets(national._tail(result)),
            )
        )
    return rows


def report_rows(
    attempts: list[national.Attempt],
    extra: list[ReportRow],
    before: dict[tuple[str, str], int],
    counter: Counter,
    portals: list[str],
) -> list[ReportRow]:
    """Une tentativas e fotos: `ok` sem diferença de linhas vira `sem_novidade`."""
    by_key = {(a.source, a.portal_slug): a for a in attempts}
    rows = [
        attempt_row(
            attempt, before.get((attempt.source, attempt.portal_slug), 0), counter(attempt.source, attempt.portal_slug)
        )
        for attempt in by_key.values()
    ]
    # Fontes de comando próprio: por cidade (INEP) a foto é da própria cidade; as de comando único (ComprasGov, emendas
    # estaduais) viram uma linha por fonte, com a soma uma só vez (e não repetida por comando).
    per_city = [row for row in extra if row.portal_slug in portals]
    shared: dict[str, list[ReportRow]] = {}
    for row in extra:
        if row.portal_slug not in portals:
            shared.setdefault(row.source, []).append(row)
    snapshots = [
        ReportRow(
            row.source,
            row.portal_slug,
            row.status,
            before.get((row.source, row.portal_slug), 0),
            counter(row.source, row.portal_slug),
            row.duration_seconds,
            row.note,
        )
        for row in per_city
    ] + [
        ReportRow(
            source,
            "(todas)",
            national.STATUS_FAILED if any(r.status == national.STATUS_FAILED for r in group) else national.STATUS_OK,
            sum(before.get((source, slug), 0) for slug in portals),
            sum(counter(source, slug) for slug in portals),
            round(sum(r.duration_seconds for r in group), 2),
            "; ".join(f"{r.portal_slug}: {r.note}" for r in group if r.note),
        )
        for source, group in shared.items()
    ]
    return [*rows, *snapshots]


def attempt_row(attempt: national.Attempt, rows_before: int, rows_after: int) -> ReportRow:
    no_news = attempt.status == national.STATUS_OK and rows_after == rows_before
    return ReportRow(
        attempt.source,
        attempt.portal_slug,
        STATUS_NO_NEWS if no_news else attempt.status,
        rows_before,
        rows_after,
        attempt.duration_seconds,
        mask_secrets(attempt.error or ""),
    )


def escape_cell(text: str) -> str:
    """Nota de célula de tabela Markdown: sem credenciais, sem `|` e sem quebra de linha."""
    return " ".join(mask_secrets(text).replace("|", "\\|").split())


def format_report(rows: list[ReportRow], window: Window, generated_at: datetime) -> str:
    header = (
        f"# Atualização das fontes nacionais ({generated_at:%Y-%m-%d %H:%M})\n\n"
        f"Janela: anos {window.years}; MSC {window.closed_months}.\n\n"
        "| fonte | cidade | status | linhas antes | linhas depois | duração (s) | nota |\n|---|---|---|---:|---:|---:|---|\n"
    )
    body = "\n".join(
        f"| {r.source} | {r.portal_slug} | {r.status} | {r.rows_before} | {r.rows_after} | {r.duration_seconds} | "
        f"{escape_cell(r.note)} |"
        for r in rows
    )
    return header + body + "\n"


# --- contagem no banco local ---------------------------------------------------------------------------------


def make_database_helpers() -> tuple[Counter, HasRawCheck, Callable[[], None]]:
    """Contagem e existência de raw por (fonte, cidade): uma varredura por tabela (GROUP BY), em cache até `refresh`."""
    import psycopg2
    from elt.scripts import copiar_raw

    conn = psycopg2.connect(os.environ["DATABASE_URL"])
    conn.set_session(readonly=True, autocommit=True)
    cities = copiar_raw.load_cities()
    schemas = sorted({prefix.split(".")[0] for prefixes in SOURCE_TABLES.values() for prefix in prefixes})
    present = set(copiar_raw.list_raw_schemas(conn))
    specs = copiar_raw.discover_specs(conn, [schema for schema in schemas if schema in present])
    cache: dict[str, dict[str, int]] = {}

    def specs_of(source: str) -> list:
        prefixes = SOURCE_TABLES.get(source, ())
        return [
            spec
            for spec in specs
            if any(spec.qualified == p or (p.endswith(".") and spec.qualified.startswith(p)) for p in prefixes)
        ]

    def counter(source: str, slug: str) -> int:
        city = cities.get(slug)
        if city is None:
            return 0
        total = 0
        for spec in specs_of(source):
            if spec.qualified not in cache:
                cache[spec.qualified] = copiar_raw.table_counts(conn, spec)
            total += copiar_raw.city_rows(cache[spec.qualified], spec, city) or 0
        return total

    return counter, lambda source, slug: counter(source, slug) > 0, cache.clear


# --- CLI -------------------------------------------------------------------------------------------------------


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--portal", nargs="+", help="slugs (padrão: portais sem provedor municipal)")
    parser.add_argument("--fonte", nargs="+", choices=ALL_SOURCES, help=f"fontes (padrão: {' '.join(DEFAULT_SOURCES)})")
    parser.add_argument(
        "--workers",
        type=int,
        default=3,
        help=f"cidades em paralelo nas fases 1 e 5 (MSC limitada a 3) (1 a {national.MAX_WORKERS})",
    )
    parser.add_argument("--meses-msc", type=int, default=DEFAULT_MSC_MONTHS, help="meses fechados da MSC (padrão 3)")
    parser.add_argument("--log", type=Path, help="JSONL da rodada (padrão: data/rodadas/atualizacao-AAAAMMDD.jsonl)")
    parser.add_argument("--dry-run", action="store_true", help="imprime o plano por fase e cidade; nada é executado")
    return parser


def main(argv: list[str] | None = None) -> int:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    args = build_parser().parse_args(argv)
    if not 1 <= args.workers <= national.MAX_WORKERS:
        build_parser().error(f"--workers deve ficar entre 1 e {national.MAX_WORKERS}")
    today = date.today()
    window = compute_window(today, args.meses_msc)
    log_path = args.log or log_path_for(today)
    portals = args.portal or national.list_portals_without_provider()
    sources = tuple(args.fonte or DEFAULT_SOURCES)
    if args.dry_run:
        print("\n".join(plan_phases(portals, sources, window, log_path)))
        print("[dry-run: nada executado]")
        return 0
    load_dotenv()
    try:
        assert_local_database(os.environ.get("DATABASE_URL"))
    except NonLocalDatabaseError as err:
        print(f"erro: {err}", file=sys.stderr)
        return 2
    counter, has_raw, refresh = make_database_helpers()
    rows = run_update(
        portals,
        sources,
        window=window,
        log_path=log_path,
        counter=counter,
        has_raw=has_raw,
        refresh=refresh,
        workers=args.workers,
    )
    report_path = log_path.with_suffix(".md")
    report_path.write_text(format_report(rows, window, datetime.now(timezone.utc)), encoding="utf-8")
    print(f"relatório: {report_path}")
    print(json.dumps({status: sum(r.status == status for r in rows) for status in sorted({r.status for r in rows})}))
    return 1 if any(r.status == national.STATUS_FAILED for r in rows) else 0


if __name__ == "__main__":
    sys.exit(main())
