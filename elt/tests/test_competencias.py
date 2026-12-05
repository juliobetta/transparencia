"""Competências AAAAMM: validação e ordenação."""

import pytest

from elt.core.competencias import parse_competencias


@pytest.mark.parametrize(
    ("valores", "esperado"),
    [
        ([202510], [(2025, 10)]),
        ([202511, 202510, 202511], [(2025, 10), (2025, 11)]),
        ([202412, 202501], [(2024, 12), (2025, 1)]),
    ],
)
def test_parse_competencias_ordena_e_remove_repeticao(valores, esperado):
    assert parse_competencias(valores) == esperado


@pytest.mark.parametrize("invalido", [202513, 202500, 20251, 2025, 0, 2025100])
def test_parse_competencias_recusa_mes_ou_formato_invalido(invalido):
    with pytest.raises(ValueError, match="AAAAMM"):
        parse_competencias([invalido])
