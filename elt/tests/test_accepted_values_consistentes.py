"""Os `accepted_values` de colunas que repetem um valor de outro mart acompanham a origem."""

from pathlib import Path

import yaml

_MARTS = Path(__file__).resolve().parents[1] / "transform" / "models" / "marts"


def _accepted_values(yml_name: str, model: str, column: str) -> set[str]:
    schema = yaml.safe_load((_MARTS / yml_name).read_text(encoding="utf-8"))
    model_def = next(m for m in schema["models"] if m["name"] == model)
    column_def = next(c for c in model_def["columns"] if c["name"] == column)
    test = next(t["accepted_values"] for t in column_def["tests"] if isinstance(t, dict) and "accepted_values" in t)
    return set((test.get("arguments") or test)["values"])


def test_granularidade_da_cobertura_aceita_tudo_o_que_o_mart_de_coletas_emite():
    origem = _accepted_values("_fct_coletas_por_fonte.yml", "fct_coletas_por_fonte", "granularidade_periodo")
    cobertura = _accepted_values("_fct_cobertura_secao.yml", "fct_cobertura_secao", "granularidade_periodo")

    assert "bimestre" in origem
    assert origem <= cobertura
