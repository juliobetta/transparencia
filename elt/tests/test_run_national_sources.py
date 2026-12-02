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
        failing_state: bool = False,
        pncp_requests: dict[str, dict] | None = None,
    ):
        self.raw_runs_dir = raw_runs_dir
        self.rows_by_source = rows_by_source or {}
        self.failing_extract = failing_extract or set()  # {(slug, fonte)}
        self.failing_load = failing_load or set()  # {slug}
        self.failing_state = failing_state
        self.pncp_requests = pncp_requests or {}  # {slug: conteúdo de pncp/requests.json}
        self.commands: list[list[str]] = []

    def __call__(self, command: list[str]) -> subprocess.CompletedProcess:
        self.commands.append(command)
        script = command[command.index("python") + 1]
        if script.endswith("saude_datasus.py"):
            return _result(1, "ftp indisponível") if self.failing_state else _result()
        slug = _arg(command, "--portal")
        if script.endswith("extract/run.py"):
            source = _arg(command, "--only")
            if (slug, source) in self.failing_extract:
                return _result(1, "Traceback\nRuntimeError: fonte fora do ar")
            run_dir = Path(_arg(command, "--run-dir"))
            (run_dir / f"tabela_{source}").mkdir(parents=True)
            rows = [{"n": i} for i in range(self.rows_by_source.get(source, 3))]
            (run_dir / f"tabela_{source}" / "rows.json").write_text(json.dumps(rows), encoding="utf-8")
            if source == "pncp" and slug in self.pncp_requests:
                (run_dir / "pncp").mkdir(exist_ok=True)
                (run_dir / "pncp" / "requests.json").write_text(json.dumps(self.pncp_requests[slug]), encoding="utf-8")
            return _result()
        if script.endswith("load/run.py"):
            return _result(1, "load quebrou") if slug in self.failing_load else _result()
        return _result()


@pytest.fixture(autouse=True)
def no_database(monkeypatch):
    """Nenhum teste deste arquivo consulta banco: a contagem do raw é sempre injetada."""
    monkeypatch.setattr(rns, "count_raw_rows", lambda *_args: 0)
    # UFs destes testes são fictícias: sem verificação de cobertura, a menos que o teste injete a sua.
    monkeypatch.setattr(rns, "STATE_COVERAGE_CHECKS", {})


@pytest.fixture
def raw_runs_dir(tmp_path: Path) -> Path:
    return tmp_path / "raw_runs"


@pytest.fixture
def log_path(tmp_path: Path) -> Path:
    return tmp_path / "rodadas" / "log.jsonl"


def _log(log_path: Path) -> list[dict]:
    return [json.loads(line) for line in log_path.read_text(encoding="utf-8").splitlines()]


def test_registra_inicio_fim_linhas_e_status_por_cidade_e_fonte(raw_runs_dir, log_path):
    runner = FakeRunner(raw_runs_dir, rows_by_source={"siope": 0})

    attempts = rns.run_round(
        [SLUG_ALFA], ["siope", "siconfi_rgf"], log_path=log_path, runner=runner, raw_runs_dir=raw_runs_dir
    )

    assert [(a.source, a.status, a.rows) for a in attempts] == [("siope", "no_data", 0), ("siconfi_rgf", "ok", 3)]
    entries = _log(log_path)
    assert [e["source"] for e in entries] == ["siope", "siconfi_rgf"]
    assert entries[1]["portal_slug"] == SLUG_ALFA
    assert entries[1]["rows_by_table"] == {"tabela_siconfi_rgf": 3}
    assert entries[1]["started_at"] <= entries[1]["finished_at"]
    assert entries[1]["duration_seconds"] >= 0


def test_extrai_a_fonte_pedida_e_carrega_a_rodada_recem_criada(raw_runs_dir, log_path):
    runner = FakeRunner(raw_runs_dir)

    rns.run_round([SLUG_ALFA], ["siope"], log_path=log_path, years=[2030], runner=runner, raw_runs_dir=raw_runs_dir)

    extract, load = runner.commands
    assert _arg(extract, "--only") == "siope"
    assert _arg(extract, "--years") == "2030"
    assert _arg(load, "--dir") == _arg(extract, "--run-dir")


def test_cada_fonte_da_cidade_tem_pasta_propria_e_carrega_exatamente_a_sua(raw_runs_dir, log_path):
    runner = FakeRunner(raw_runs_dir)

    rns.run_round([SLUG_ALFA], ["siope", "siconfi_rgf"], log_path=log_path, runner=runner, raw_runs_dir=raw_runs_dir)

    extract_siope, load_siope, extract_obras, load_obras = runner.commands
    assert _arg(extract_siope, "--run-dir") != _arg(extract_obras, "--run-dir")
    assert _arg(load_siope, "--dir") == _arg(extract_siope, "--run-dir")
    assert _arg(load_obras, "--dir") == _arg(extract_obras, "--run-dir")


def test_retomada_pula_o_que_terminou_e_repete_o_que_falhou(raw_runs_dir, log_path):
    first = FakeRunner(raw_runs_dir, failing_extract={(SLUG_ALFA, "siope")})
    rns.run_round([SLUG_ALFA], ["siope", "siconfi_rgf"], log_path=log_path, runner=first, raw_runs_dir=raw_runs_dir)

    second = FakeRunner(raw_runs_dir)
    attempts = rns.run_round(
        [SLUG_ALFA], ["siope", "siconfi_rgf"], log_path=log_path, runner=second, raw_runs_dir=raw_runs_dir
    )

    assert [(a.source, a.status) for a in attempts] == [("siope", "ok")]
    assert rns.read_completed(log_path) == {(SLUG_ALFA, "siope"), (SLUG_ALFA, "siconfi_rgf")}


def test_force_repete_o_que_ja_terminou(raw_runs_dir, log_path):
    runner = FakeRunner(raw_runs_dir)
    rns.run_round([SLUG_ALFA], ["siope"], log_path=log_path, runner=runner, raw_runs_dir=raw_runs_dir)

    attempts = rns.run_round(
        [SLUG_ALFA], ["siope"], log_path=log_path, force=True, runner=runner, raw_runs_dir=raw_runs_dir
    )

    assert len(attempts) == 1


def test_falha_de_uma_cidade_nao_derruba_as_outras(raw_runs_dir, log_path):
    runner = FakeRunner(raw_runs_dir, failing_extract={(SLUG_BETA, "siope")})

    attempts = rns.run_round(
        [SLUG_ALFA, SLUG_BETA, SLUG_GAMA], ["siope"], log_path=log_path, runner=runner, raw_runs_dir=raw_runs_dir
    )

    by_slug = {a.portal_slug: a for a in attempts}
    assert by_slug[SLUG_BETA].status == "failed"
    assert "fonte fora do ar" in by_slug[SLUG_BETA].error
    assert by_slug[SLUG_ALFA].status == by_slug[SLUG_GAMA].status == "ok"


def test_falha_na_carga_vira_failed_com_as_linhas_extraidas(raw_runs_dir, log_path):
    runner = FakeRunner(raw_runs_dir, failing_load={SLUG_ALFA})

    attempts = rns.run_round([SLUG_ALFA], ["siope"], log_path=log_path, runner=runner, raw_runs_dir=raw_runs_dir)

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
        ["siope"],
        log_path=log_path,
        runner=RunnerWithSoftFailure(raw_runs_dir),
        raw_runs_dir=raw_runs_dir,
    )

    assert attempts[0].status == "partial"
    assert "timeout na API" in attempts[0].error
    assert attempts[0].rows == 3  # a linha extraída segue contada para o relatório


def test_request_que_falhou_com_carga_recusada_continua_failed(raw_runs_dir, log_path):
    runner = RunnerWithSoftFailure(raw_runs_dir, failing_load={SLUG_ALFA})

    attempts = rns.run_round([SLUG_ALFA], ["siope"], log_path=log_path, runner=runner, raw_runs_dir=raw_runs_dir)

    assert attempts[0].status == "failed"
    assert "timeout na API" in attempts[0].error


def test_partial_conta_como_concluido_e_so_retry_partial_reprocessa(raw_runs_dir, log_path):
    rns.run_round(
        [SLUG_ALFA, SLUG_BETA],
        ["siope"],
        log_path=log_path,
        runner=RunnerWithSoftFailure(raw_runs_dir),
        raw_runs_dir=raw_runs_dir,
    )
    assert rns.read_completed(log_path) == {(SLUG_ALFA, "siope"), (SLUG_BETA, "siope")}

    pula = rns.run_round(
        [SLUG_ALFA], ["siope"], log_path=log_path, runner=FakeRunner(raw_runs_dir), raw_runs_dir=raw_runs_dir
    )
    refaz = rns.run_round(
        [SLUG_ALFA],
        ["siope"],
        log_path=log_path,
        retry_partial=True,
        runner=FakeRunner(raw_runs_dir),
        raw_runs_dir=raw_runs_dir,
    )

    assert pula == []
    assert [(a.portal_slug, a.status) for a in refaz] == [(SLUG_ALFA, "ok")]
    assert (SLUG_ALFA, "siope") in rns.read_completed(log_path, retry_partial=True)


def test_retry_partial_nao_repete_o_que_terminou_ok(raw_runs_dir, log_path):
    rns.run_round([SLUG_ALFA], ["siope"], log_path=log_path, runner=FakeRunner(raw_runs_dir), raw_runs_dir=raw_runs_dir)

    attempts = rns.run_round(
        [SLUG_ALFA],
        ["siope"],
        log_path=log_path,
        retry_partial=True,
        runner=FakeRunner(raw_runs_dir),
        raw_runs_dir=raw_runs_dir,
    )

    assert attempts == []


def test_partial_nao_faz_a_rodada_sair_com_erro(log_path, monkeypatch, capsys):
    monkeypatch.setenv("DATABASE_URL", "postgresql://u:p@localhost:5544/postgres")
    monkeypatch.setattr(rns, "load_dotenv", lambda: None)
    partial = rns.Attempt(SLUG_ALFA, "siope", "partial", "t0", "t1", 1.0, 3, {"t": 3}, "timeout na API")
    monkeypatch.setattr(rns, "run_round", lambda *_args, **_kwargs: [partial])

    assert rns.main(["--portal", SLUG_ALFA, "--log", str(log_path)]) == 0
    assert "partial" in capsys.readouterr().out


def test_linha_truncada_no_log_e_ignorada_e_nao_quebra_a_retomada(raw_runs_dir, log_path, caplog):
    rns.run_round([SLUG_ALFA], ["siope"], log_path=log_path, runner=FakeRunner(raw_runs_dir), raw_runs_dir=raw_runs_dir)
    with log_path.open("a", encoding="utf-8") as f:
        f.write('{"portal_slug": "beta-zz", "source": "siop')  # queda no meio do append

    with caplog.at_level("WARNING"):
        completed = rns.read_completed(log_path)

    assert completed == {(SLUG_ALFA, "siope")}
    assert "linha inválida" in caplog.text


def test_registro_sem_campos_obrigatorios_e_ignorado(log_path):
    log_path.parent.mkdir(parents=True)
    log_path.write_text('{"portal_slug": "alfa-zz"}\n[1, 2]\n', encoding="utf-8")

    assert rns.read_completed(log_path) == set()


def test_registro_novo_depois_de_linha_truncada_nao_cola_nela(raw_runs_dir, log_path):
    log_path.parent.mkdir(parents=True)
    log_path.write_text('{"portal_slug": "beta-zz", "source": "siop', encoding="utf-8")

    rns.run_round([SLUG_ALFA], ["siope"], log_path=log_path, runner=FakeRunner(raw_runs_dir), raw_runs_dir=raw_runs_dir)

    assert rns.read_completed(log_path) == {(SLUG_ALFA, "siope")}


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


UF_DO_PORTAL = {SLUG_ALFA: "ZA", SLUG_BETA: "ZA", SLUG_GAMA: "ZB"}


def _round_with_state(raw_runs_dir, log_path, portals, sources, runner, **kwargs):
    return rns.run_round(
        portals,
        sources,
        log_path=log_path,
        runner=runner,
        raw_runs_dir=raw_runs_dir,
        portal_uf=UF_DO_PORTAL.__getitem__,
        **kwargs,
    )


def test_fonte_de_uf_roda_uma_vez_por_uf_com_todas_as_cidades_pendentes_dela(raw_runs_dir, log_path):
    runner = FakeRunner(raw_runs_dir)

    attempts = _round_with_state(raw_runs_dir, log_path, [SLUG_ALFA, SLUG_BETA, SLUG_GAMA], ["saude_datasus"], runner)

    commands = [command[command.index("--portais") :] for command in runner.commands]
    assert commands == [["--portais", SLUG_ALFA, SLUG_BETA], ["--portais", SLUG_GAMA]]
    assert [(a.portal_slug, a.status, a.rows) for a in attempts] == [
        (SLUG_ALFA, "ok", None),
        (SLUG_BETA, "ok", None),
        (SLUG_GAMA, "ok", None),
    ]


def test_cada_cidade_da_uf_ganha_uma_linha_no_log_com_o_tempo_compartilhado(raw_runs_dir, log_path):
    _round_with_state(raw_runs_dir, log_path, [SLUG_ALFA, SLUG_BETA], ["saude_datasus"], FakeRunner(raw_runs_dir))

    entries = _log(log_path)
    assert [e["portal_slug"] for e in entries] == [SLUG_ALFA, SLUG_BETA]
    assert all(e["source"] == "saude_datasus" and e["shared_run"] is True for e in entries)
    assert entries[0]["started_at"] == entries[1]["started_at"]
    assert entries[0]["finished_at"] == entries[1]["finished_at"]
    assert entries[0]["duration_seconds"] == entries[1]["duration_seconds"]


def test_fonte_por_cidade_nao_e_marcada_como_compartilhada(raw_runs_dir, log_path):
    rns.run_round([SLUG_ALFA], ["siope"], log_path=log_path, runner=FakeRunner(raw_runs_dir), raw_runs_dir=raw_runs_dir)

    assert _log(log_path)[0]["shared_run"] is False


def test_fonte_de_uf_roda_depois_de_todas_as_fontes_por_cidade(raw_runs_dir, log_path):
    runner = FakeRunner(raw_runs_dir)

    attempts = _round_with_state(
        raw_runs_dir, log_path, [SLUG_ALFA, SLUG_BETA], ["saude_datasus", "siope", "siconfi_rgf"], runner
    )

    assert [(a.portal_slug, a.source) for a in attempts] == [
        (SLUG_ALFA, "siope"),
        (SLUG_ALFA, "siconfi_rgf"),
        (SLUG_BETA, "siope"),
        (SLUG_BETA, "siconfi_rgf"),
        (SLUG_ALFA, "saude_datasus"),
        (SLUG_BETA, "saude_datasus"),
    ]
    assert "--portais" in runner.commands[-1]


def test_falha_da_execucao_da_uf_marca_so_as_cidades_dela_e_a_retomada_repete(raw_runs_dir, log_path):
    broken = FakeRunner(raw_runs_dir, failing_state=True)
    attempts = _round_with_state(raw_runs_dir, log_path, [SLUG_ALFA, SLUG_BETA], ["saude_datasus"], broken)
    assert [(a.portal_slug, a.status) for a in attempts] == [(SLUG_ALFA, "failed"), (SLUG_BETA, "failed")]
    assert "ftp indisponível" in attempts[0].error

    retry = FakeRunner(raw_runs_dir)
    again = _round_with_state(raw_runs_dir, log_path, [SLUG_ALFA, SLUG_BETA], ["saude_datasus"], retry)

    assert [a.status for a in again] == ["ok", "ok"]
    assert len(retry.commands) == 1


def test_retomada_pula_a_uf_concluida_e_roda_so_a_cidade_nova_dela(raw_runs_dir, log_path):
    _round_with_state(raw_runs_dir, log_path, [SLUG_ALFA], ["saude_datasus"], FakeRunner(raw_runs_dir))

    skipped = FakeRunner(raw_runs_dir)
    nothing = _round_with_state(raw_runs_dir, log_path, [SLUG_ALFA], ["saude_datasus"], skipped)
    new_city = FakeRunner(raw_runs_dir)
    only_new = _round_with_state(raw_runs_dir, log_path, [SLUG_ALFA, SLUG_BETA], ["saude_datasus"], new_city)

    assert nothing == [] and skipped.commands == []
    assert [a.portal_slug for a in only_new] == [SLUG_BETA]
    assert new_city.commands[0][new_city.commands[0].index("--portais") :] == ["--portais", SLUG_BETA]


def test_anos_vao_para_a_execucao_da_uf(raw_runs_dir, log_path):
    runner = FakeRunner(raw_runs_dir)

    _round_with_state(raw_runs_dir, log_path, [SLUG_ALFA], ["saude_datasus"], runner, years=[2030])

    assert _arg(runner.commands[0], "--years") == "2030"


def test_portal_sem_uf_no_yml_falha_so_ele_e_a_outra_cidade_segue(raw_runs_dir, log_path):
    def portal_uf(slug):
        if slug == SLUG_ALFA:
            raise ValueError("portal sem uf no yml")
        return "ZB"

    runner = FakeRunner(raw_runs_dir)
    attempts = rns.run_round(
        [SLUG_ALFA, SLUG_GAMA],
        ["saude_datasus"],
        log_path=log_path,
        runner=runner,
        raw_runs_dir=raw_runs_dir,
        portal_uf=portal_uf,
    )

    assert [(a.portal_slug, a.status) for a in attempts] == [(SLUG_ALFA, "failed"), (SLUG_GAMA, "ok")]
    assert "sem uf" in attempts[0].error


def test_le_a_uf_do_yml_do_portal(tmp_path):
    (tmp_path / "alfa-zz.yml").write_text("slug: alfa-zz\nuf: ZA\n", encoding="utf-8")
    (tmp_path / "sem-uf-zz.yml").write_text("slug: sem-uf-zz\n", encoding="utf-8")

    assert rns.read_portal_uf("alfa-zz", tmp_path) == "ZA"
    with pytest.raises(ValueError, match="sem uf"):
        rns.read_portal_uf("sem-uf-zz", tmp_path)


def test_limit_pega_so_as_primeiras_cidades_pendentes_e_o_proximo_lote_segue_dali(raw_runs_dir, log_path):
    portals = [SLUG_ALFA, SLUG_BETA, SLUG_GAMA]
    runner = FakeRunner(raw_runs_dir)

    first = rns.run_round(portals, ["siope"], log_path=log_path, limit=2, runner=runner, raw_runs_dir=raw_runs_dir)
    second = rns.run_round(portals, ["siope"], log_path=log_path, limit=2, runner=runner, raw_runs_dir=raw_runs_dir)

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
        ["--portal", SLUG_ALFA, SLUG_BETA, "--source", "siope", "siconfi_rgf", "--limit", "1", "--dry-run"]
        + ["--log", str(log_path)]
    )

    out = capsys.readouterr().out
    assert code == 0
    assert f"{SLUG_ALFA}: siope siconfi_rgf" in out and SLUG_BETA not in out


# --- --months: atualização mensal da MSC ---


def test_months_vai_para_a_extracao_da_msc_e_nao_leva_years(raw_runs_dir, log_path):
    runner = FakeRunner(raw_runs_dir)

    attempts = rns.run_round(
        [SLUG_ALFA],
        ["siconfi_msc"],
        log_path=log_path,
        months=[202511, 202510],
        runner=runner,
        raw_runs_dir=raw_runs_dir,
    )

    extract = runner.commands[0]
    assert extract[extract.index("--months") + 1 :] == ["202511", "202510"]
    assert "--years" not in extract
    assert attempts[0].window == "202510 202511"
    assert _log(log_path)[0]["window"] == "202510 202511"


def test_sem_months_a_carga_anual_nao_leva_months_e_tem_janela_vazia(raw_runs_dir, log_path):
    runner = FakeRunner(raw_runs_dir)

    attempts = rns.run_round([SLUG_ALFA], ["siconfi_msc"], log_path=log_path, runner=runner, raw_runs_dir=raw_runs_dir)

    assert "--months" not in runner.commands[0]
    assert attempts[0].window == ""


def test_carga_anual_concluida_nao_pula_a_atualizacao_mensal_e_vice_versa(raw_runs_dir, log_path):
    rns.run_round(
        [SLUG_ALFA], ["siconfi_msc"], log_path=log_path, runner=FakeRunner(raw_runs_dir), raw_runs_dir=raw_runs_dir
    )

    mensal = FakeRunner(raw_runs_dir)
    primeira = rns.run_round(
        [SLUG_ALFA], ["siconfi_msc"], log_path=log_path, months=[202510], runner=mensal, raw_runs_dir=raw_runs_dir
    )
    repetida = rns.run_round(
        [SLUG_ALFA],
        ["siconfi_msc"],
        log_path=log_path,
        months=[202510],
        runner=FakeRunner(raw_runs_dir),
        raw_runs_dir=raw_runs_dir,
    )
    outro_mes = rns.run_round(
        [SLUG_ALFA],
        ["siconfi_msc"],
        log_path=log_path,
        months=[202511],
        runner=FakeRunner(raw_runs_dir),
        raw_runs_dir=raw_runs_dir,
    )
    anual_de_novo = rns.run_round(
        [SLUG_ALFA], ["siconfi_msc"], log_path=log_path, runner=FakeRunner(raw_runs_dir), raw_runs_dir=raw_runs_dir
    )

    assert len(primeira) == 1 and "--months" in mensal.commands[0]
    assert repetida == []  # mesma janela concluída: retomada pula
    assert len(outro_mes) == 1  # outra janela: roda
    assert anual_de_novo == []  # a anual continua concluída e não foi afetada pelas mensais


def test_a_ordem_dos_meses_nao_muda_a_janela():
    assert rns.window_of([202511, 202510, 202510]) == rns.window_of([202510, 202511]) == "202510 202511"
    assert rns.window_of(None) == ""


def test_main_months_usa_so_a_msc_por_padrao_no_plano(monkeypatch, capsys, log_path):
    monkeypatch.delenv("DATABASE_URL", raising=False)

    code = rns.main(["--portal", SLUG_ALFA, "--months", "202510", "--dry-run", "--log", str(log_path)])

    assert code == 0
    assert f"{SLUG_ALFA}: siconfi_msc" in capsys.readouterr().out


@pytest.mark.parametrize("source", ["siope", "siconfi_rgf", "saude_datasus"])
def test_main_months_recusa_fonte_sem_janela_mensal(source):
    with pytest.raises(SystemExit):
        rns.main(["--portal", SLUG_ALFA, "--source", source, "--months", "202510", "--dry-run"])


def test_main_months_recusa_competencia_invalida_e_months_com_years():
    with pytest.raises(SystemExit):
        rns.main(["--portal", SLUG_ALFA, "--months", "202513", "--dry-run"])
    with pytest.raises(SystemExit):
        rns.main(["--portal", SLUG_ALFA, "--months", "202510", "--years", "2025", "--dry-run"])


# --- vazio suspeito: sem linhas agora, mas o raw da cidade já tinha ---


def test_rgf_vazio_com_raw_ja_preenchido_continua_no_data_mas_com_aviso_de_suspeito(raw_runs_dir, log_path, caplog):
    runner = FakeRunner(raw_runs_dir, rows_by_source={"siconfi_rgf": 0})

    with caplog.at_level("WARNING"):
        attempts = rns.run_round(
            [SLUG_ALFA],
            ["siconfi_rgf"],
            log_path=log_path,
            runner=runner,
            raw_runs_dir=raw_runs_dir,
            raw_row_count=lambda _slug, _source: 4312,
        )

    assert (attempts[0].status, attempts[0].rows) == ("no_data", 0)
    assert "suspeito" in attempts[0].error and "4312" in attempts[0].error
    assert "suspeito" in caplog.text
    assert _log(log_path)[0]["error"] == attempts[0].error


def test_rgf_vazio_sem_nada_no_raw_e_ausencia_normal_sem_aviso(raw_runs_dir, log_path):
    runner = FakeRunner(raw_runs_dir, rows_by_source={"siconfi_rgf": 0})

    attempts = rns.run_round(
        [SLUG_ALFA],
        ["siconfi_rgf"],
        log_path=log_path,
        runner=runner,
        raw_runs_dir=raw_runs_dir,
        raw_row_count=lambda _slug, _source: 0,
    )

    assert (attempts[0].status, attempts[0].error) == ("no_data", None)


def test_fonte_com_linhas_nao_consulta_o_raw(raw_runs_dir, log_path):
    def nao_deveria_consultar(_slug, _source):
        raise AssertionError("não deveria consultar o raw")

    attempts = rns.run_round(
        [SLUG_ALFA],
        ["siconfi_rgf"],
        log_path=log_path,
        runner=FakeRunner(raw_runs_dir),
        raw_runs_dir=raw_runs_dir,
        raw_row_count=nao_deveria_consultar,
    )

    assert attempts[0].status == "ok"


def test_so_o_rgf_tem_checagem_de_vazio_suspeito(raw_runs_dir, log_path):
    def nao_deveria_consultar(_slug, _source):
        raise AssertionError("siops não tem checagem de vazio suspeito")

    attempts = rns.run_round(
        [SLUG_ALFA],
        ["siope"],
        log_path=log_path,
        runner=FakeRunner(raw_runs_dir, rows_by_source={"siope": 0}),
        raw_runs_dir=raw_runs_dir,
        raw_row_count=nao_deveria_consultar,
    )

    assert attempts[0].status == "no_data"


# --- UF sem fonte do DATASUS: não coberto, nunca ok ---


def _sem_fonte_em_zb(uf: str) -> str | None:
    return None if uf == "ZA" else f"UF {uf} sem fonte do DATASUS configurada (ufs_sem_fonte): não coberto"


def test_uf_sem_fonte_do_datasus_vira_no_data_com_o_motivo_e_nao_chama_o_extrator(raw_runs_dir, log_path):
    runner = FakeRunner(raw_runs_dir)

    attempts = rns.run_round(
        [SLUG_ALFA, SLUG_GAMA],
        ["saude_datasus"],
        log_path=log_path,
        runner=runner,
        raw_runs_dir=raw_runs_dir,
        portal_uf=UF_DO_PORTAL.__getitem__,
        state_coverage={"saude_datasus": _sem_fonte_em_zb},
    )

    por_slug = {a.portal_slug: a for a in attempts}
    assert por_slug[SLUG_ALFA].status == "ok"
    assert por_slug[SLUG_GAMA].status == "no_data"
    assert "não coberto" in por_slug[SLUG_GAMA].error and "ZB" in por_slug[SLUG_GAMA].error
    assert [c[c.index("--portais") :] for c in runner.commands] == [["--portais", SLUG_ALFA]]
    assert por_slug[SLUG_GAMA].rows is None and por_slug[SLUG_GAMA].shared_run is False


def test_uf_nao_coberta_fica_concluida_e_nao_e_repetida_na_retomada(raw_runs_dir, log_path):
    kwargs = {
        "log_path": log_path,
        "raw_runs_dir": raw_runs_dir,
        "portal_uf": UF_DO_PORTAL.__getitem__,
        "state_coverage": {"saude_datasus": _sem_fonte_em_zb},
    }
    rns.run_round([SLUG_GAMA], ["saude_datasus"], runner=FakeRunner(raw_runs_dir), **kwargs)

    runner = FakeRunner(raw_runs_dir)
    again = rns.run_round([SLUG_GAMA], ["saude_datasus"], runner=runner, **kwargs)

    assert again == [] and runner.commands == []


def test_datasus_gap_le_a_configuracao_das_ufs_com_e_sem_fonte(tmp_path):
    config = tmp_path / "saude_datasus.yml"
    config.write_text(
        "ufs_sem_fonte:\n  - uf: ZB\n    motivo: Estado não publica o arquivo mensal\nfontes:\n  - uf: ZA\n",
        encoding="utf-8",
    )

    assert rns.datasus_gap("ZA", config) is None
    declarada = rns.datasus_gap("ZB", config)
    assert declarada is not None and "ZB" in declarada and "Estado não publica o arquivo mensal" in declarada
    assert "não coberto" in (rns.datasus_gap("ZC", config) or "")


def _ibge(_slug: str) -> str:
    return "3300000"


def _cnpjs(**by_slug: str | None):
    return lambda slug: by_slug.get(slug.replace("-", "_"))


def test_pncp_sem_cnpj_no_cadastro_nao_chama_nada_e_vira_no_data_com_o_motivo(raw_runs_dir, log_path):
    attempts = rns.run_round(
        [SLUG_ALFA],
        ["pncp"],
        log_path=log_path,
        runner=_must_not_run,
        raw_runs_dir=raw_runs_dir,
        cnpj_reader=_cnpjs(),
    )

    assert [(a.source, a.status, a.error) for a in attempts] == [("pncp", "no_data", "cnpj_prefeitura não cadastrado")]
    assert _log(log_path)[0]["status"] == "no_data"


def test_pncp_com_cnpj_extrai_carrega_e_conta_as_linhas(raw_runs_dir, log_path):
    runner = FakeRunner(raw_runs_dir, rows_by_source={"pncp": 5})

    attempts = rns.run_round(
        [SLUG_ALFA],
        ["pncp"],
        log_path=log_path,
        runner=runner,
        raw_runs_dir=raw_runs_dir,
        cnpj_reader=_cnpjs(alfa_zz="11222333000181"),
        ibge_reader=_ibge,
    )

    assert [(a.status, a.rows) for a in attempts] == [("ok", 5)]
    assert any("--only" in c and _arg(c, "--only") == "pncp" for c in runner.commands)
    assert any("elt/load/run.py" in c for c in runner.commands)


@pytest.mark.parametrize(
    ("reason", "expected"),
    [
        ("sem_publicacao_no_periodo", "sem publicação no período"),
        ("cnpj_cadastro_nao_confere", "CNPJ do cadastro não confere"),
        ("cnpj_nao_verificado", "não deu para conferir o CNPJ"),
    ],
)
def test_pncp_sem_compras_distingue_sem_publicacao_de_cnpj_que_nao_confere(raw_runs_dir, log_path, reason, expected):
    runner = FakeRunner(
        raw_runs_dir,
        rows_by_source={"pncp": 0},
        pncp_requests={SLUG_ALFA: {"reason": reason, "requests": 13}},
    )

    attempts = rns.run_round(
        [SLUG_ALFA],
        ["pncp"],
        log_path=log_path,
        runner=runner,
        raw_runs_dir=raw_runs_dir,
        cnpj_reader=_cnpjs(alfa_zz="11222333000181"),
        ibge_reader=_ibge,
    )

    assert attempts[0].status == "no_data"
    assert expected in (attempts[0].error or "")
    assert attempts[0].requests_log["requests"] == 13


def test_pncp_retomada_pula_quem_terminou_inclusive_sem_cnpj_e_so_cada_cidade_roda_com_o_seu_cnpj(
    raw_runs_dir, log_path
):
    runner = FakeRunner(raw_runs_dir, rows_by_source={"pncp": 2})
    cnpj_reader = _cnpjs(alfa_zz="11222333000181")  # beta-zz sem CNPJ

    rns.run_round(
        [SLUG_ALFA, SLUG_BETA],
        ["pncp"],
        log_path=log_path,
        runner=runner,
        raw_runs_dir=raw_runs_dir,
        cnpj_reader=cnpj_reader,
        ibge_reader=_ibge,
    )
    again = rns.run_round(
        [SLUG_ALFA, SLUG_BETA],
        ["pncp"],
        log_path=log_path,
        runner=_must_not_run,
        raw_runs_dir=raw_runs_dir,
        cnpj_reader=cnpj_reader,
        ibge_reader=_ibge,
    )

    assert again == []
    assert {c[c.index("--portal") + 1] for c in runner.commands if "--portal" in c} == {SLUG_ALFA}


def test_pncp_sem_cod_ibge_no_cadastro_nao_chama_nada_e_vira_no_data_com_o_motivo(raw_runs_dir, log_path):
    attempts = rns.run_round(
        [SLUG_ALFA],
        ["pncp"],
        log_path=log_path,
        runner=_must_not_run,
        raw_runs_dir=raw_runs_dir,
        cnpj_reader=_cnpjs(alfa_zz="11222333000181"),
        ibge_reader=lambda _slug: None,
    )

    assert [(a.status, a.error) for a in attempts] == [("no_data", "cod_ibge não cadastrado")]


def test_pncp_com_erro_no_log_de_requisicoes_vira_failed_e_repete_na_retomada(raw_runs_dir, log_path):
    runner = FakeRunner(
        raw_runs_dir,
        rows_by_source={"pncp": 0},
        pncp_requests={SLUG_ALFA: {"error": "modalidade 6: coletados 1 de 3 registros", "requests": 5}},
    )
    kwargs = dict(
        log_path=log_path, raw_runs_dir=raw_runs_dir, cnpj_reader=_cnpjs(alfa_zz="11222333000181"), ibge_reader=_ibge
    )

    first = rns.run_round([SLUG_ALFA], ["pncp"], runner=runner, **kwargs)
    again = rns.run_round([SLUG_ALFA], ["pncp"], runner=FakeRunner(raw_runs_dir, rows_by_source={"pncp": 1}), **kwargs)

    assert [(a.status, a.error) for a in first] == [("failed", "modalidade 6: coletados 1 de 3 registros")]
    assert [a.status for a in again] == ["ok"]


def test_resumo_da_pausa_informa_as_cidades_pendentes(raw_runs_dir, log_path):
    runner = FakeRunner(
        raw_runs_dir,
        pncp_requests={SLUG_ALFA: {"rate_limited": True, "retry_after_seconds": 90, "responses_429": 2}},
    )
    paused: list[tuple[str, str]] = []

    rns.run_round(
        [SLUG_ALFA, SLUG_BETA, SLUG_GAMA],
        ["pncp"],
        log_path=log_path,
        runner=runner,
        raw_runs_dir=raw_runs_dir,
        cnpj_reader=_cnpjs(alfa_zz="11222333000181", beta_zz="22333444000192", gama_zz="33444555000103"),
        ibge_reader=_ibge,
        paused=paused,
    )

    assert paused == [(SLUG_BETA, "pncp"), (SLUG_GAMA, "pncp")]


def test_resumo_conta_como_pendente_a_cidade_que_causou_o_429_mesmo_numa_rodada_de_1_cidade(raw_runs_dir, log_path):
    runner = FakeRunner(
        raw_runs_dir,
        pncp_requests={SLUG_ALFA: {"rate_limited": True, "retry_after_seconds": 90, "responses_429": 2}},
    )
    paused: list[tuple[str, str]] = []

    attempts = rns.run_round(
        [SLUG_ALFA],
        ["pncp"],
        log_path=log_path,
        runner=runner,
        raw_runs_dir=raw_runs_dir,
        cnpj_reader=_cnpjs(alfa_zz="11222333000181"),
        ibge_reader=_ibge,
        paused=paused,
    )

    assert paused == []
    assert rns.pending_summary(attempts, paused) == (
        "1 cidades pendentes: rodada pausada por HTTP 429; esperar ~90s e rodar de novo (retomada pega só as pendentes)"
    )
    assert rns.pending_summary([], []) is None


def test_pncp_429_duplo_pausa_a_rodada_e_a_retomada_recomeca_na_cidade_sem_refazer_as_ok(raw_runs_dir, log_path):
    runner = FakeRunner(
        raw_runs_dir,
        rows_by_source={"pncp": 2},
        pncp_requests={SLUG_BETA: {"rate_limited": True, "retry_after_seconds": 30, "responses_429": 2}},
    )
    cnpj_reader = _cnpjs(alfa_zz="11222333000181", beta_zz="22333444000192", gama_zz="33444555000103")
    slug_gama = "gama-zz"

    attempts = rns.run_round(
        [SLUG_ALFA, SLUG_BETA, slug_gama],
        ["pncp"],
        log_path=log_path,
        runner=runner,
        raw_runs_dir=raw_runs_dir,
        cnpj_reader=cnpj_reader,
        ibge_reader=_ibge,
    )

    assert [(a.portal_slug, a.status) for a in attempts] == [(SLUG_ALFA, "ok"), (SLUG_BETA, "partial")]
    assert attempts[1].retry_after == 30
    assert attempts[1].requests_log["responses_429"] == 2
    assert not any(slug_gama in c for c in runner.commands)

    resumed_runner = FakeRunner(raw_runs_dir, rows_by_source={"pncp": 2})
    resumed = rns.run_round(
        [SLUG_ALFA, SLUG_BETA, slug_gama],
        ["pncp"],
        log_path=log_path,
        runner=resumed_runner,
        raw_runs_dir=raw_runs_dir,
        cnpj_reader=cnpj_reader,
        ibge_reader=_ibge,
    )

    assert [(a.portal_slug, a.status) for a in resumed] == [(SLUG_BETA, "ok"), (slug_gama, "ok")]


def test_le_o_cnpj_do_yml_do_cadastro_so_com_digitos(tmp_path):
    (tmp_path / "com-zz.yml").write_text('slug: com-zz\ncnpj_prefeitura: "11.222.333/0001-81"\n', encoding="utf-8")
    (tmp_path / "sem-zz.yml").write_text("slug: sem-zz\n", encoding="utf-8")

    assert rns.read_cnpj_prefeitura("com-zz", tmp_path) == "11222333000181"
    assert rns.read_cnpj_prefeitura("sem-zz", tmp_path) is None


def _siops_runner(report: dict | None, returncode: int = 0):
    def runner(command):
        if command[command.index("python") + 1].endswith("siops_lote.py"):
            stdout = "INFO log\n" + (json.dumps({"siops_por_cidade": report}) if report is not None else "")
            return subprocess.CompletedProcess(args=[], returncode=returncode, stdout=stdout, stderr="")
        return _result()

    return runner


def test_siops_roda_um_lote_por_uf_e_cada_cidade_ganha_o_seu_status(raw_runs_dir, log_path):
    report = {
        SLUG_ALFA: {"status": "ok", "rows": 12, "error": None},
        SLUG_BETA: {"status": "failed", "rows": 0, "error": "indicador ausente"},
    }
    comandos: list[list[str]] = []

    def runner(command):
        comandos.append(command)
        return _siops_runner(report)(command)

    attempts = _round_with_state(raw_runs_dir, log_path, [SLUG_ALFA, SLUG_BETA], ["siops"], runner)

    assert len(comandos) == 1 and "--portais" in comandos[0]
    assert [(a.portal_slug, a.status, a.rows, a.error) for a in attempts] == [
        (SLUG_ALFA, "ok", 12, None),
        (SLUG_BETA, "failed", 0, "indicador ausente"),
    ]
    assert rns.read_completed(log_path) == {(SLUG_ALFA, "siops")}


def test_siops_cidade_ausente_do_relatorio_falha_e_repete_na_retomada(raw_runs_dir, log_path):
    attempts = _round_with_state(
        raw_runs_dir,
        log_path,
        [SLUG_ALFA],
        ["siops"],
        _siops_runner({SLUG_BETA: {"status": "ok", "rows": 1, "error": None}}),
    )

    assert attempts[0].status == "failed"
    assert rns.read_completed(log_path) == set()


def test_siops_lote_inteiro_falho_marca_todas_as_cidades(raw_runs_dir, log_path):
    attempts = _round_with_state(
        raw_runs_dir, log_path, [SLUG_ALFA, SLUG_BETA], ["siops"], _siops_runner(None, returncode=1)
    )

    assert [a.status for a in attempts] == ["failed", "failed"]


def test_siops_status_desconhecido_no_relatorio_vira_failed(raw_runs_dir, log_path):
    attempts = _round_with_state(
        raw_runs_dir,
        log_path,
        [SLUG_ALFA],
        ["siops"],
        _siops_runner({SLUG_ALFA: {"status": "talvez", "rows": 1, "error": None}}),
    )

    assert attempts[0].status == "failed" and "talvez" in attempts[0].error
    assert rns.read_completed(log_path) == set()


def test_format_summary_sem_tentativas_imprime_so_o_cabecalho():
    assert rns.format_summary([]).split() == ["portal_slug", "source", "status", "rows", "seconds", "error"]


def test_fonte_em_lote_roda_uma_vez_para_todas_as_cidades_mesmo_de_ufs_diferentes(raw_runs_dir, log_path):
    report = {
        SLUG_ALFA: {"status": "ok", "rows": 7, "error": None},
        SLUG_BETA: {"status": "no_data", "rows": 0, "error": None},
        SLUG_GAMA: {"status": "ok", "rows": 3, "error": None},
    }
    comandos: list[list[str]] = []

    def runner(command):
        comandos.append(command)
        stdout = "INFO log\n" + json.dumps({"por_cidade": report})
        return subprocess.CompletedProcess(args=[], returncode=0, stdout=stdout, stderr="")

    attempts = _round_with_state(
        raw_runs_dir, log_path, [SLUG_ALFA, SLUG_BETA, SLUG_GAMA], ["emendas_federais"], runner
    )

    assert len(comandos) == 1
    assert comandos[0][comandos[0].index("--portais") :] == ["--portais", SLUG_ALFA, SLUG_BETA, SLUG_GAMA]
    assert [(a.portal_slug, a.status, a.rows) for a in attempts] == [
        (SLUG_ALFA, "ok", 7),
        (SLUG_BETA, "no_data", 0),
        (SLUG_GAMA, "ok", 3),
    ]


def test_fonte_em_lote_ja_concluida_nao_roda_de_novo(raw_runs_dir, log_path):
    comandos: list[list[str]] = []

    def runner(command):
        comandos.append(command)
        stdout = json.dumps({"por_cidade": {SLUG_ALFA: {"status": "ok", "rows": 1, "error": None}}})
        return subprocess.CompletedProcess(args=[], returncode=0, stdout=stdout, stderr="")

    _round_with_state(raw_runs_dir, log_path, [SLUG_ALFA], ["emendas_federais"], runner)
    _round_with_state(raw_runs_dir, log_path, [SLUG_ALFA], ["emendas_federais"], runner)

    assert len(comandos) == 1
