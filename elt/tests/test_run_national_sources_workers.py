"""Rodada em paralelo: ordem, falha isolada, retomada, concorrência por fonte e log seguro entre threads."""

import json
import subprocess
import threading
import time
from pathlib import Path

import pytest

from elt.scripts import run_national_sources as rns

SLUGS = [f"cidade{n}-zz" for n in range(1, 7)]
CNPJ = "11222333000181"


def _ok() -> subprocess.CompletedProcess:
    return subprocess.CompletedProcess(args=[], returncode=0, stdout="", stderr="")


class ConcurrentRunner:
    """Extrai com JSON de 2 linhas, demora um pouco e registra quantos extratores rodaram ao mesmo tempo."""

    def __init__(self, raw_runs_dir: Path, failing: set[str] | None = None, delay: float = 0.05):
        self.raw_runs_dir = raw_runs_dir
        self.failing = failing or set()
        self.delay = delay
        self.commands: list[list[str]] = []
        self._lock = threading.Lock()
        self._running = 0
        self.max_running = 0

    def __call__(self, command: list[str]) -> subprocess.CompletedProcess:
        script = command[command.index("python") + 1]
        slug = command[command.index("--portal") + 1]
        with self._lock:
            self.commands.append(command)
        if not script.endswith("extract/run.py"):
            return _ok()
        with self._lock:
            self._running += 1
            self.max_running = max(self.max_running, self._running)
        try:
            time.sleep(self.delay)
            if slug in self.failing:
                return subprocess.CompletedProcess(args=[], returncode=1, stdout="", stderr="fonte fora do ar")
            source = command[command.index("--only") + 1]
            run_dir = Path(command[command.index("--run-dir") + 1])
            (run_dir / f"tabela_{source}").mkdir(parents=True)
            (run_dir / f"tabela_{source}" / "rows.json").write_text(json.dumps([{"n": 1}, {"n": 2}]), encoding="utf-8")
            return _ok()
        finally:
            with self._lock:
                self._running -= 1


@pytest.fixture(autouse=True)
def no_database(monkeypatch):
    monkeypatch.setattr(rns, "count_raw_rows", lambda *_args: 0)
    monkeypatch.setattr(rns, "STATE_COVERAGE_CHECKS", {})


@pytest.fixture
def raw_runs_dir(tmp_path: Path) -> Path:
    return tmp_path / "raw_runs"


@pytest.fixture
def log_path(tmp_path: Path) -> Path:
    return tmp_path / "log.jsonl"


def _run(raw_runs_dir, log_path, runner, sources=("pncp",), workers=1, **kwargs):
    return rns.run_round(
        SLUGS,
        list(sources),
        log_path=log_path,
        runner=runner,
        raw_runs_dir=raw_runs_dir,
        cnpj_reader=lambda _slug: CNPJ,
        ibge_reader=lambda _slug: "3300000",
        workers=workers,
        **kwargs,
    )


def test_com_varios_workers_o_pncp_continua_serial_e_o_retorno_segue_a_ordem_do_plano(raw_runs_dir, log_path):
    runner = ConcurrentRunner(raw_runs_dir)

    attempts = _run(raw_runs_dir, log_path, runner, workers=3)

    assert [a.portal_slug for a in attempts] == SLUGS
    assert {a.status for a in attempts} == {rns.STATUS_OK}
    assert runner.max_running == 1


def test_com_um_worker_nada_roda_em_paralelo(raw_runs_dir, log_path):
    runner = ConcurrentRunner(raw_runs_dir)

    _run(raw_runs_dir, log_path, runner, workers=1)

    assert runner.max_running == 1


def test_siconfi_rgf_respeita_o_teto_de_cinco_cidades_mesmo_com_mais_workers(raw_runs_dir, log_path, caplog):
    runner = ConcurrentRunner(raw_runs_dir)

    _run(raw_runs_dir, log_path, runner, sources=("siconfi_rgf",), workers=rns.MAX_WORKERS)

    assert 1 < runner.max_running <= rns.SICONFI_RGF_MAX_CONCURRENCY == 5
    assert "acima do teto da fonte" in caplog.text


def test_siconfi_msc_respeita_o_teto_de_tres_cidades_mesmo_com_mais_workers(raw_runs_dir, log_path, caplog):
    runner = ConcurrentRunner(raw_runs_dir)

    _run(raw_runs_dir, log_path, runner, sources=("siconfi_msc",), workers=rns.MAX_WORKERS)

    assert 1 < runner.max_running <= rns.SICONFI_MSC_MAX_CONCURRENCY == 3
    assert "acima do teto da fonte" in caplog.text


def test_fonte_sem_observacao_de_limite_roda_uma_cidade_por_vez_mesmo_com_varios_workers(raw_runs_dir, log_path):
    runner = ConcurrentRunner(raw_runs_dir)

    _run(raw_runs_dir, log_path, runner, sources=("siconfi_msc",), workers=1)

    assert runner.max_running == 1


def test_rgf_roda_em_delta_e_as_demais_fontes_nao_recebem_a_flag(raw_runs_dir, log_path):
    runner = ConcurrentRunner(raw_runs_dir)

    _run(raw_runs_dir, log_path, runner, sources=("siconfi_rgf", "siconfi_msc"))

    extracts = {c[c.index("--only") + 1]: c for c in runner.commands if "--only" in c}
    assert "--delta" in extracts["siconfi_rgf"]
    assert "--delta" not in extracts["siconfi_msc"]


@pytest.mark.parametrize(("source", "workers", "in_flight"), [("siconfi_rgf", 5, 5), ("siconfi_msc", 4, 3)])
def test_retry_after_acima_do_teto_pausa_a_fonte_e_nenhuma_cidade_que_esperava_o_slot_dispara_pedido(
    raw_runs_dir, log_path, source, workers, in_flight
):
    """Com mais workers que o teto, as cidades em voo recebem o `Retry-After`; as que esperavam o slot ficam pendentes."""
    barrier = threading.Barrier(in_flight)

    class Pausing(ConcurrentRunner):
        def __call__(self, command):
            is_extract = command[command.index("python") + 1].endswith("extract/run.py")
            if is_extract:
                barrier.wait(timeout=5)  # todas as cidades em voo recebem o Retry-After juntas
            result = super().__call__(command)
            if is_extract:
                run_dir = Path(command[command.index("--run-dir") + 1])
                (run_dir / "failed_requests.csv").write_text(
                    "timestamp,listagem,empresa,year,error,fonte,erro_codigo\n"
                    f"t,{source},1,2026,retry_after=300s pedido pela API SICONFI,{source},x\n",
                    encoding="utf-8",
                )
            return result

    runner = Pausing(raw_runs_dir)
    paused: list[tuple[str, str]] = []

    attempts = _run(raw_runs_dir, log_path, runner, sources=(source,), workers=workers, paused=paused)

    assert len(attempts) == in_flight
    assert all(a.retry_after == 300 and a.status == rns.STATUS_PARTIAL for a in attempts)
    assert len([c for c in runner.commands if "--only" in c]) == in_flight
    assert len(paused) == len(SLUGS) - in_flight
    assert {slug for slug, _ in paused}.isdisjoint(a.portal_slug for a in attempts)


def test_falha_de_uma_cidade_nao_derruba_as_outras_e_a_retomada_repete_so_ela(raw_runs_dir, log_path):
    runner = ConcurrentRunner(raw_runs_dir, failing={SLUGS[2]})

    first = _run(raw_runs_dir, log_path, runner, workers=3)
    assert {a.portal_slug: a.status for a in first}[SLUGS[2]] == rns.STATUS_FAILED
    assert [a.status for a in first].count(rns.STATUS_OK) == len(SLUGS) - 1

    second = _run(raw_runs_dir, log_path, ConcurrentRunner(raw_runs_dir), workers=3)

    assert [a.portal_slug for a in second] == [SLUGS[2]]
    assert second[0].status == rns.STATUS_OK


def test_excecao_inesperada_numa_cidade_vira_failed_e_as_outras_terminam(raw_runs_dir, log_path, monkeypatch):
    original = rns.run_source

    def exploding(portal_slug, *args, **kwargs):
        if portal_slug == SLUGS[0]:
            raise RuntimeError("bug inesperado")
        return original(portal_slug, *args, **kwargs)

    monkeypatch.setattr(rns, "run_source", exploding)

    attempts = _run(raw_runs_dir, log_path, ConcurrentRunner(raw_runs_dir), workers=3)

    assert attempts[0].status == rns.STATUS_FAILED and "bug inesperado" in (attempts[0].error or "")
    assert [a.status for a in attempts[1:]] == [rns.STATUS_OK] * (len(SLUGS) - 1)


def test_log_jsonl_tem_uma_linha_valida_por_tentativa_com_varios_workers(raw_runs_dir, log_path):
    _run(raw_runs_dir, log_path, ConcurrentRunner(raw_runs_dir, delay=0.01), workers=6)

    lines = log_path.read_text(encoding="utf-8").splitlines()

    assert len(lines) == len(SLUGS)
    assert {json.loads(line)["portal_slug"] for line in lines} == set(SLUGS)


def test_incremental_so_passa_a_flag_para_fonte_que_suporta(raw_runs_dir, log_path):
    runner = ConcurrentRunner(raw_runs_dir)

    rns.run_round(
        [SLUGS[0]],
        ["pncp", "siconfi_rgf"],
        log_path=log_path,
        runner=runner,
        raw_runs_dir=raw_runs_dir,
        cnpj_reader=lambda _slug: CNPJ,
        ibge_reader=lambda _slug: "3300000",
        incremental=True,
    )

    extracts = {c[c.index("--only") + 1]: c for c in runner.commands if "--only" in c}
    assert "--incremental" in extracts["pncp"]
    assert "--incremental" not in extracts["siconfi_rgf"]


def test_incremental_sem_novidade_fica_no_data_com_motivo_proprio(raw_runs_dir, log_path):
    class EmptyRunner(ConcurrentRunner):
        def __call__(self, command):
            script = command[command.index("python") + 1]
            if script.endswith("extract/run.py"):
                Path(command[command.index("--run-dir") + 1]).mkdir(parents=True)
                return _ok()
            return _ok()

    attempts = rns.run_round(
        [SLUGS[0]],
        ["pncp"],
        log_path=log_path,
        runner=EmptyRunner(raw_runs_dir),
        raw_runs_dir=raw_runs_dir,
        cnpj_reader=lambda _slug: CNPJ,
        ibge_reader=lambda _slug: "3300000",
        incremental=True,
    )

    assert attempts[0].status == rns.STATUS_NO_DATA
    assert "incremental" in (attempts[0].error or "")


def test_workers_fora_do_limite_e_recusado(capsys):
    with pytest.raises(SystemExit):
        rns.main(["--workers", str(rns.MAX_WORKERS + 1), "--dry-run"])
    assert "--workers" in capsys.readouterr().err
