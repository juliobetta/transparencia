"""Rodada por cidade e fonte: log JSONL, retomada, lotes, falha parcial e trava de banco local."""

import json
import subprocess
from pathlib import Path

import pytest

from elt.scripts import run_national_sources as rns

SLUG_ALFA, SLUG_BETA, SLUG_GAMA = "alfa-zz", "beta-zz", "gama-zz"


def _result(returncode: int = 0, stderr: str = "") -> subprocess.CompletedProcess:
    return subprocess.CompletedProcess(args=[], returncode=returncode, stdout="", stderr=stderr)


def _must_not_run(*_args, **_kwargs):
    pytest.fail("não deveria executar")


def _arg(command: list[str], flag: str) -> str:
    return command[command.index(flag) + 1]


class FakeRunner:
    """Simula `extract/run.py` (cria a pasta da rodada com JSON) e `load/run.py`; registra os comandos."""

    def __init__(
        self,
        raw_runs_dir: Path,
        rows_by_source: dict[str, int] | None = None,
        failing_extract: set[tuple[str, str]] | None = None,
        failing_load: set[str] | None = None,
    ):
        self.raw_runs_dir = raw_runs_dir
        self.rows_by_source = rows_by_source or {}
        self.failing_extract = failing_extract or set()  # {(slug, fonte)}
        self.failing_load = failing_load or set()  # {slug}
        self.commands: list[list[str]] = []

    def __call__(self, command: list[str]) -> subprocess.CompletedProcess:
        self.commands.append(command)
        script = command[command.index("python") + 1]
        slug = _arg(command, "--portal")
        if script.endswith("extract/run.py"):
            source = _arg(command, "--only")
            if (slug, source) in self.failing_extract:
                return _result(1, "Traceback\nRuntimeError: fonte fora do ar")
            existing = list((self.raw_runs_dir / slug).glob("*")) if (self.raw_runs_dir / slug).exists() else []
            run_dir = self.raw_runs_dir / slug / f"20260101_{len(existing) + 1:06d}"
            (run_dir / f"tabela_{source}").mkdir(parents=True)
            rows = [{"n": i} for i in range(self.rows_by_source.get(source, 3))]
            (run_dir / f"tabela_{source}" / "rows.json").write_text(json.dumps(rows), encoding="utf-8")
            return _result()
        if script.endswith("load/run.py"):
            return _result(1, "load quebrou") if slug in self.failing_load else _result()
        return _result()


@pytest.fixture
def raw_runs_dir(tmp_path: Path) -> Path:
    return tmp_path / "raw_runs"


@pytest.fixture
def log_path(tmp_path: Path) -> Path:
    return tmp_path / "rodadas" / "log.jsonl"


def _log(log_path: Path) -> list[dict]:
    return [json.loads(line) for line in log_path.read_text(encoding="utf-8").splitlines()]


def test_registra_inicio_fim_linhas_e_status_por_cidade_e_fonte(raw_runs_dir, log_path):
    runner = FakeRunner(raw_runs_dir, rows_by_source={"siops": 0})

    attempts = rns.run_round(
        [SLUG_ALFA], ["siops", "obrasgov"], log_path=log_path, runner=runner, raw_runs_dir=raw_runs_dir
    )

    assert [(a.source, a.status, a.rows) for a in attempts] == [("siops", "no_data", 0), ("obrasgov", "ok", 3)]
    entries = _log(log_path)
    assert [e["source"] for e in entries] == ["siops", "obrasgov"]
    assert entries[1]["portal_slug"] == SLUG_ALFA
    assert entries[1]["rows_by_table"] == {"tabela_obrasgov": 3}
    assert entries[1]["started_at"] <= entries[1]["finished_at"]
    assert entries[1]["duration_seconds"] >= 0


def test_extrai_a_fonte_pedida_e_carrega_a_rodada_recem_criada(raw_runs_dir, log_path):
    runner = FakeRunner(raw_runs_dir)

    rns.run_round([SLUG_ALFA], ["siope"], log_path=log_path, years=[2030], runner=runner, raw_runs_dir=raw_runs_dir)

    extract, load = runner.commands
    assert _arg(extract, "--only") == "siope"
    assert _arg(extract, "--years") == "2030"
    assert _arg(load, "--dir") == str(next((raw_runs_dir / SLUG_ALFA).iterdir()))


def test_retomada_pula_o_que_terminou_e_repete_o_que_falhou(raw_runs_dir, log_path):
    first = FakeRunner(raw_runs_dir, failing_extract={(SLUG_ALFA, "siops")})
    rns.run_round([SLUG_ALFA], ["siops", "obrasgov"], log_path=log_path, runner=first, raw_runs_dir=raw_runs_dir)

    second = FakeRunner(raw_runs_dir)
    attempts = rns.run_round(
        [SLUG_ALFA], ["siops", "obrasgov"], log_path=log_path, runner=second, raw_runs_dir=raw_runs_dir
    )

    assert [(a.source, a.status) for a in attempts] == [("siops", "ok")]
    assert rns.read_completed(log_path) == {(SLUG_ALFA, "siops"), (SLUG_ALFA, "obrasgov")}


def test_force_repete_o_que_ja_terminou(raw_runs_dir, log_path):
    runner = FakeRunner(raw_runs_dir)
    rns.run_round([SLUG_ALFA], ["siops"], log_path=log_path, runner=runner, raw_runs_dir=raw_runs_dir)

    attempts = rns.run_round(
        [SLUG_ALFA], ["siops"], log_path=log_path, force=True, runner=runner, raw_runs_dir=raw_runs_dir
    )

    assert len(attempts) == 1


def test_falha_de_uma_cidade_nao_derruba_as_outras(raw_runs_dir, log_path):
    runner = FakeRunner(raw_runs_dir, failing_extract={(SLUG_BETA, "siops")})

    attempts = rns.run_round(
        [SLUG_ALFA, SLUG_BETA, SLUG_GAMA], ["siops"], log_path=log_path, runner=runner, raw_runs_dir=raw_runs_dir
    )

    by_slug = {a.portal_slug: a for a in attempts}
    assert by_slug[SLUG_BETA].status == "failed"
    assert "fonte fora do ar" in by_slug[SLUG_BETA].error
    assert by_slug[SLUG_ALFA].status == by_slug[SLUG_GAMA].status == "ok"


def test_falha_na_carga_vira_failed_com_as_linhas_extraidas(raw_runs_dir, log_path):
    runner = FakeRunner(raw_runs_dir, failing_load={SLUG_ALFA})

    attempts = rns.run_round([SLUG_ALFA], ["siops"], log_path=log_path, runner=runner, raw_runs_dir=raw_runs_dir)

    assert attempts[0].status == "failed"
    assert attempts[0].error == "load quebrou"
    assert attempts[0].rows == 3


class RunnerWithSoftFailure(FakeRunner):
    """O extrator registra um request que falhou em `failed_requests.csv`, mas termina com código 0."""

    def __call__(self, command):
        result = super().__call__(command)
        if command[command.index("python") + 1].endswith("extract/run.py"):
            run_dir = max((self.raw_runs_dir / _arg(command, "--portal")).iterdir())
            (run_dir / "failed_requests.csv").write_text(
                "timestamp,listagem,empresa,year,error,fonte,erro_codigo\nt,siops,1,0,timeout na API,siops,timeout\n",
                encoding="utf-8",
            )
        return result


def test_request_que_falhou_com_carga_ok_vira_partial_com_o_motivo(raw_runs_dir, log_path):
    attempts = rns.run_round(
        [SLUG_ALFA],
        ["siops"],
        log_path=log_path,
        runner=RunnerWithSoftFailure(raw_runs_dir),
        raw_runs_dir=raw_runs_dir,
    )

    assert attempts[0].status == "partial"
    assert "timeout na API" in attempts[0].error
    assert attempts[0].rows == 3  # a linha extraída segue contada para o relatório


def test_request_que_falhou_com_carga_recusada_continua_failed(raw_runs_dir, log_path):
    runner = RunnerWithSoftFailure(raw_runs_dir, failing_load={SLUG_ALFA})

    attempts = rns.run_round([SLUG_ALFA], ["siops"], log_path=log_path, runner=runner, raw_runs_dir=raw_runs_dir)

    assert attempts[0].status == "failed"
    assert "timeout na API" in attempts[0].error


def test_partial_conta_como_concluido_e_so_retry_partial_reprocessa(raw_runs_dir, log_path):
    rns.run_round(
        [SLUG_ALFA, SLUG_BETA],
        ["siops"],
        log_path=log_path,
        runner=RunnerWithSoftFailure(raw_runs_dir),
        raw_runs_dir=raw_runs_dir,
    )
    assert rns.read_completed(log_path) == {(SLUG_ALFA, "siops"), (SLUG_BETA, "siops")}

    pula = rns.run_round(
        [SLUG_ALFA], ["siops"], log_path=log_path, runner=FakeRunner(raw_runs_dir), raw_runs_dir=raw_runs_dir
    )
    refaz = rns.run_round(
        [SLUG_ALFA],
        ["siops"],
        log_path=log_path,
        retry_partial=True,
        runner=FakeRunner(raw_runs_dir),
        raw_runs_dir=raw_runs_dir,
    )

    assert pula == []
    assert [(a.portal_slug, a.status) for a in refaz] == [(SLUG_ALFA, "ok")]
    assert (SLUG_ALFA, "siops") in rns.read_completed(log_path, retry_partial=True)


def test_retry_partial_nao_repete_o_que_terminou_ok(raw_runs_dir, log_path):
    rns.run_round([SLUG_ALFA], ["siops"], log_path=log_path, runner=FakeRunner(raw_runs_dir), raw_runs_dir=raw_runs_dir)

    attempts = rns.run_round(
        [SLUG_ALFA],
        ["siops"],
        log_path=log_path,
        retry_partial=True,
        runner=FakeRunner(raw_runs_dir),
        raw_runs_dir=raw_runs_dir,
    )

    assert attempts == []


def test_partial_nao_faz_a_rodada_sair_com_erro(log_path, monkeypatch, capsys):
    monkeypatch.setenv("DATABASE_URL", "postgresql://u:p@localhost:5544/postgres")
    monkeypatch.setattr(rns, "load_dotenv", lambda: None)
    partial = rns.Attempt(SLUG_ALFA, "siops", "partial", "t0", "t1", 1.0, 3, {"t": 3}, "timeout na API")
    monkeypatch.setattr(rns, "run_round", lambda *_args, **_kwargs: [partial])

    assert rns.main(["--portal", SLUG_ALFA, "--log", str(log_path)]) == 0
    assert "partial" in capsys.readouterr().out


def test_linha_truncada_no_log_e_ignorada_e_nao_quebra_a_retomada(raw_runs_dir, log_path, caplog):
    rns.run_round([SLUG_ALFA], ["siops"], log_path=log_path, runner=FakeRunner(raw_runs_dir), raw_runs_dir=raw_runs_dir)
    with log_path.open("a", encoding="utf-8") as f:
        f.write('{"portal_slug": "beta-zz", "source": "siop')  # queda no meio do append

    with caplog.at_level("WARNING"):
        completed = rns.read_completed(log_path)

    assert completed == {(SLUG_ALFA, "siops")}
    assert "linha inválida" in caplog.text


def test_registro_sem_campos_obrigatorios_e_ignorado(log_path):
    log_path.parent.mkdir(parents=True)
    log_path.write_text('{"portal_slug": "alfa-zz"}\n[1, 2]\n', encoding="utf-8")

    assert rns.read_completed(log_path) == set()


def test_registro_novo_depois_de_linha_truncada_nao_cola_nela(raw_runs_dir, log_path):
    log_path.parent.mkdir(parents=True)
    log_path.write_text('{"portal_slug": "beta-zz", "source": "siop', encoding="utf-8")

    rns.run_round([SLUG_ALFA], ["siops"], log_path=log_path, runner=FakeRunner(raw_runs_dir), raw_runs_dir=raw_runs_dir)

    assert rns.read_completed(log_path) == {(SLUG_ALFA, "siops")}


class PharmacyRunner(FakeRunner):
    """A extração da farmácia grava o estoque e, sempre, o histórico de coletas."""

    def __init__(self, raw_runs_dir: Path, stock_rows: int):
        super().__init__(raw_runs_dir)
        self.stock_rows = stock_rows

    def __call__(self, command):
        result = super().__call__(command)
        if command[command.index("python") + 1].endswith("extract/run.py"):
            run_dir = max((self.raw_runs_dir / _arg(command, "--portal")).iterdir())
            pharmacy_dir = run_dir / "farmacia_sus"
            pharmacy_dir.mkdir(exist_ok=True)
            (pharmacy_dir / "estoque_medicamentos.json").write_text(
                json.dumps([{"n": i} for i in range(self.stock_rows)]), encoding="utf-8"
            )
            (pharmacy_dir / "coletas.json").write_text(
                json.dumps([{"status_coleta": "sem_dado" if not self.stock_rows else "sucesso"}]), encoding="utf-8"
            )
        return result


def test_farmacia_sem_estoque_e_no_data_mesmo_com_historico_de_coletas(raw_runs_dir, log_path):
    attempts = rns.run_round(
        [SLUG_ALFA],
        ["farmacia_sus"],
        log_path=log_path,
        runner=PharmacyRunner(raw_runs_dir, stock_rows=0),
        raw_runs_dir=raw_runs_dir,
    )

    assert (attempts[0].status, attempts[0].rows) == ("no_data", 0)
    assert rns.read_completed(log_path) == {(SLUG_ALFA, "farmacia_sus")}


def test_farmacia_com_estoque_conta_so_as_linhas_do_estoque(raw_runs_dir, log_path):
    attempts = rns.run_round(
        [SLUG_ALFA],
        ["farmacia_sus"],
        log_path=log_path,
        runner=PharmacyRunner(raw_runs_dir, stock_rows=5),
        raw_runs_dir=raw_runs_dir,
    )

    assert (attempts[0].status, attempts[0].rows) == ("ok", 5)
    assert attempts[0].rows_by_table == {"farmacia_sus": 5}


def test_fonte_de_script_proprio_roda_um_comando_so(raw_runs_dir, log_path):
    runner = FakeRunner(raw_runs_dir)

    attempts = rns.run_round(
        [SLUG_ALFA], ["saude_datasus"], log_path=log_path, runner=runner, raw_runs_dir=raw_runs_dir
    )

    assert attempts[0].status == "ok" and attempts[0].rows is None
    assert len(runner.commands) == 1
    assert "elt/extract/saude_datasus.py" in runner.commands[0]


def test_limit_pega_so_as_primeiras_cidades_pendentes_e_o_proximo_lote_segue_dali(raw_runs_dir, log_path):
    portals = [SLUG_ALFA, SLUG_BETA, SLUG_GAMA]
    runner = FakeRunner(raw_runs_dir)

    first = rns.run_round(portals, ["siops"], log_path=log_path, limit=2, runner=runner, raw_runs_dir=raw_runs_dir)
    second = rns.run_round(portals, ["siops"], log_path=log_path, limit=2, runner=runner, raw_runs_dir=raw_runs_dir)

    assert [a.portal_slug for a in first] == [SLUG_ALFA, SLUG_BETA]
    assert [a.portal_slug for a in second] == [SLUG_GAMA]


def test_lista_so_portais_sem_provider(tmp_path):
    (tmp_path / "sem-provedor-zz.yml").write_text("slug: sem-provedor-zz\nprovider: ''\n", encoding="utf-8")
    (tmp_path / "com-provedor-zz.yml").write_text("slug: com-provedor-zz\nprovider: fiorilli\n", encoding="utf-8")
    (tmp_path / "sem-campo-zz.yml").write_text("slug: sem-campo-zz\n", encoding="utf-8")

    assert rns.list_portals_without_provider(tmp_path) == ["sem-campo-zz", "sem-provedor-zz"]


@pytest.mark.parametrize(
    "url",
    [
        None,
        "",
        "postgresql://u:p@banco-remoto.invalid:5432/postgres",
        # O libpq usa estes parâmetros no lugar do host do endereço.
        "postgresql://u:p@localhost:5544/postgres?host=banco-remoto.invalid",
        "postgresql://u:p@localhost:5544/postgres?hostaddr=203.0.113.9",
        "postgresql://u:p@localhost:5544/postgres?sslmode=require&service=remoto",
        "postgresql://u:p@localhost:5544/postgres?HOST=banco-remoto.invalid",
        # Vários hosts: o libpq tenta os seguintes quando o primeiro falha.
        "postgresql://u:p@localhost:5544,banco-remoto.invalid:5432/postgres",
        # Sem host no endereço o libpq cai em PGHOST ou no socket padrão.
        "postgresql:///postgres",
        "host=banco-remoto.invalid dbname=postgres",
    ],
)
def test_recusa_banco_que_nao_e_local(url):
    with pytest.raises(rns.NonLocalDatabaseError):
        rns.assert_local_database(url)


def test_aceita_parametros_que_nao_mudam_o_host():
    rns.assert_local_database("postgresql://u:p@localhost:5544/postgres?sslmode=disable&connect_timeout=5")


@pytest.mark.parametrize("host", ["localhost", "127.0.0.1"])
def test_aceita_banco_local(host):
    rns.assert_local_database(f"postgresql://u:p@{host}:5544/postgres")


def test_main_recusa_executar_fora_do_banco_local_e_nao_roda_nada(monkeypatch, capsys):
    monkeypatch.setenv("DATABASE_URL", "postgresql://u:p@banco-remoto.invalid:5432/postgres")
    monkeypatch.setattr(rns, "load_dotenv", lambda: None)
    monkeypatch.setattr(rns, "run_round", _must_not_run)

    assert rns.main(["--portal", SLUG_ALFA]) == 2
    assert "banco local" in capsys.readouterr().err


def test_main_dry_run_mostra_o_plano_sem_executar_nem_exigir_banco(monkeypatch, capsys, log_path):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setattr(rns, "run_round", _must_not_run)

    code = rns.main(
        ["--portal", SLUG_ALFA, SLUG_BETA, "--source", "siops", "obrasgov", "--limit", "1", "--dry-run"]
        + ["--log", str(log_path)]
    )

    out = capsys.readouterr().out
    assert code == 0
    assert f"{SLUG_ALFA}: siops obrasgov" in out and SLUG_BETA not in out
