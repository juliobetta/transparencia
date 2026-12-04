"""As consultas SQL do esqueleto do relatório de viabilidade rodam contra o schema atual (só `SELECT`)."""

import re
from pathlib import Path

import pytest
from sqlalchemy import text

_REPORT = (
    Path(__file__).resolve().parents[2]
    / "_bmad-output"
    / "implementation-artifacts"
    / "viabilidade-28-7-noroeste-fluminense.md"
)


def _statements() -> list[str]:
    blocks = re.findall(r"```sql\n(.*?)```", _REPORT.read_text(encoding="utf-8"), flags=re.DOTALL)
    parts = [part.strip() for block in blocks for part in re.split(r";\s*(?:\n|$)", block)]
    return [part for part in parts if part and not all(line.startswith("--") for line in part.splitlines())]


def test_relatorio_tem_consultas():
    assert len(_statements()) >= 10


@pytest.mark.parametrize("statement", _statements(), ids=lambda s: " ".join(s.split())[:50])
def test_consulta_e_somente_leitura_e_roda_no_schema_atual(conn, statement):
    assert re.match(r"(?is)^(with|select)\b", re.sub(r"(?m)^--.*$", "", statement).strip())
    assert not re.search(r"(?i)\b(insert|update|delete|drop|alter|truncate|create)\b", statement)

    conn.execute(text(statement)).fetchall()
