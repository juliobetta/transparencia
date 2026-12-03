"""Testes da atualização em fases das fontes nacionais, com runner falso (sem rede, sem banco)."""

import subprocess
import threading
import time
from datetime import date
from pathlib import Path

from elt.scripts import atualizar_fontes_nacionais as atualizacao

PORTALS = ["angra-dos-reis-rj", "aperibe-rj"]
SERIAL_SCRIPTS = ("pncp", "siconfi_msc", "comprasgov.py")


class FakeRunner:
    """Registra comandos e a maior sobreposição entre fontes que precisam ser seriais."""

    def __init__(self):
        self.commands: list[list[str]] = []
        self.running = 0
        self.max_serial_overlap = 0
        self.lock = threading.Lock()

    def __call__(self, command: list[str]):
        serial = any(part in SERIAL_SCRIPTS or part.endswith("comprasgov.py") for part in command)
        with self.lock:
            self.commands.append(command)
            if serial:
                self.running += 1
                self.max_serial_overlap = max(self.max_serial_overlap, self.running)
        time.sleep(0.01)
        if "--run-dir" in command:
            Path(command[command.index("--run-dir") + 1]).mkdir(parents=True, exist_ok=True)
        with self.lock:
            if serial:
                self.running -= 1
        return subprocess.CompletedProcess(command, 0, "", "")


def _update(tmp_path, runner, log_name="a.jsonl", workers=3, sources=atualizacao.DEFAULT_SOURCES):
    window = atualizacao.compute_window(date(2026, 12, 1))
    return atualizacao.run_update(
        PORTALS,
        sources,
        window=window,
        log_path=tmp_path / log_name,
        runner=runner,
        counter=lambda _source, _slug: 0,
        has_raw=lambda source, _slug: source == "pncp",
        workers=workers,
    )


def _count(runner, needle):
    return sum(needle in " ".join(command) for command in runner.commands)


def test_janela_e_ano_anterior_e_corrente_com_tres_meses_fechados():
    window = atualizacao.compute_window(date(2026, 12, 1))
    assert window.years == [2025, 2026]
    assert window.closed_months == [202609, 202610, 202611]
    assert atualizacao.compute_window(date(2027, 2, 10)).closed_months == [202611, 202612, 202701]


def test_pncp_msc_e_comprasgov_nunca_rodam_juntos(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    runner = FakeRunner()
    _update(tmp_path, runner)
    assert runner.max_serial_overlap == 1
    assert _count(runner, "comprasgov.py") == 1


def test_siops_e_saude_datasus_rodam_uma_vez_por_uf(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    runner = FakeRunner()
    _update(tmp_path, runner)
    assert _count(runner, "siops_lote.py") == 1  # as duas cidades são do RJ
    assert _count(runner, "saude_datasus.py") == 1


def test_mesmo_dia_retoma_e_dia_seguinte_atualiza_de_novo(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    first = FakeRunner()
    _update(tmp_path, first)
    second = FakeRunner()
    _update(tmp_path, second)  # mesmo log: o que terminou não repete
    assert _count(second, "extract/run.py") == 0
    third = FakeRunner()
    _update(tmp_path, third, log_name="b.jsonl")  # log novo (dia seguinte)
    assert _count(third, "extract/run.py") > 0


def test_pncp_incremental_so_para_quem_ja_tem_raw_e_msc_com_meses(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    runner = FakeRunner()
    _update(tmp_path, runner, sources=("pncp",))
    pncp = [c for c in runner.commands if "pncp" in c and "extract/run.py" in " ".join(c)]
    assert pncp and all("--incremental" in c for c in pncp)


def test_relatorio_mostra_antes_e_depois_e_sem_novidade():
    attempt = atualizacao.national.Attempt("aperibe-rj", "siope", "ok", "", "", 1.0, None, {})
    assert atualizacao.attempt_row(attempt, 10, 10).status == atualizacao.STATUS_NO_NEWS
    changed = atualizacao.attempt_row(attempt, 10, 14)
    assert (changed.status, changed.rows_before, changed.rows_after) == ("ok", 10, 14)


def test_celula_do_relatorio_escapa_barra_quebra_de_linha_e_segredo():
    cell = atualizacao.escape_cell("a|b\nc token=xyz senha: segredo")
    assert "|" not in cell.replace("\\|", "") and "\n" not in cell
    assert "xyz" not in cell and "segredo" not in cell


def test_fonte_de_comando_unico_mostra_a_soma_uma_vez_so():
    extra = [
        atualizacao.ReportRow("emendas_estaduais", "fonte_a", "ok", 0, 0, 1.0),
        atualizacao.ReportRow("emendas_estaduais", "fonte_b", "ok", 0, 0, 2.0),
    ]
    rows = atualizacao.report_rows([], extra, {}, lambda _source, _slug: 5, PORTALS)
    assert len(rows) == 1
    assert (rows[0].portal_slug, rows[0].rows_after, rows[0].duration_seconds) == ("(todas)", 10, 3.0)


def test_msc_so_dos_ultimos_tres_meses_fechados_para_quem_ja_tem_raw_e_serial(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    runner = FakeRunner()
    atualizacao.run_update(
        PORTALS,
        ("siconfi_msc",),
        window=atualizacao.compute_window(date(2026, 12, 1)),
        log_path=tmp_path / "msc.jsonl",
        runner=runner,
        counter=lambda _source, _slug: 0,
        has_raw=lambda _source, _slug: True,
        workers=3,
    )
    extracts = [c for c in runner.commands if "extract/run.py" in " ".join(c)]
    assert extracts and all(
        c[c.index("--months") + 1 : c.index("--months") + 4] == ["202609", "202610", "202611"] for c in extracts
    )
    assert atualizacao.DEFAULT_MSC_MONTHS == 3
    assert next(s for s in atualizacao.national.SOURCES if s.key == "siconfi_msc").max_concurrency == 1
