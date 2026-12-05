"""Contrato: ter provedor municipal (elt/portals/<slug>.yml) e ter base_host (seed_portais.csv) são a mesma coisa.

A cobertura das seções lê base_host no dbt para decidir se uma fonte se aplica; a extração lê o provedor no Python.
Se as duas fontes divergirem, o portal passa a ser tratado de um jeito na coleta e de outro na tela.
"""

import csv
from pathlib import Path

import pytest

from elt.core.config import PortalConfig

ROOT = Path(__file__).resolve().parents[1]
SEED_PORTAIS = ROOT / "transform" / "seeds" / "seed_portais.csv"
PORTAL_SLUGS = sorted(path.stem for path in (ROOT / "portals").glob("*.yml"))


def _seed_base_hosts() -> dict[str, str]:
    with SEED_PORTAIS.open(newline="", encoding="utf-8") as f:
        return {row["portal_slug"]: row["base_host"].strip() for row in csv.DictReader(f)}


def test_every_portal_config_has_a_row_in_the_seed_and_vice_versa():
    assert set(_seed_base_hosts()) == set(PORTAL_SLUGS)


@pytest.mark.parametrize("slug", PORTAL_SLUGS)
def test_municipal_provider_is_present_exactly_when_the_seed_has_a_base_host(slug):
    portal = PortalConfig.load(slug)

    assert portal.has_municipal_provider == bool(_seed_base_hosts()[slug])


def _seed_legacy_slugs() -> dict[str, list[str]]:
    with SEED_PORTAIS.open(newline="", encoding="utf-8") as f:
        return {row["portal_slug"]: [s for s in row["slugs_legados"].split(";") if s] for row in csv.DictReader(f)}


@pytest.mark.parametrize("slug", PORTAL_SLUGS)
def test_legacy_slugs_in_yml_match_the_seed(slug):
    assert sorted(PortalConfig.load(slug).slugs_legados) == sorted(_seed_legacy_slugs()[slug])


def test_legacy_slugs_are_unique_and_never_collide_with_a_current_slug():
    legacy = [(owner, s) for owner, slugs in _seed_legacy_slugs().items() for s in slugs]

    assert len({s for _, s in legacy}) == len(legacy)
    assert not {s for _, s in legacy} & set(PORTAL_SLUGS)


def _seed_cnpjs() -> dict[str, str]:
    with SEED_PORTAIS.open(newline="", encoding="utf-8") as f:
        return {row["portal_slug"]: row["cnpj_prefeitura"].strip() for row in csv.DictReader(f)}


@pytest.mark.parametrize("slug", PORTAL_SLUGS)
def test_cnpj_prefeitura_in_yml_matches_the_seed(slug):
    assert (PortalConfig.load(slug).cnpj_prefeitura or "") == _seed_cnpjs()[slug]


def test_cnpj_prefeitura_is_optional_but_valid_and_unique_when_present():
    filled = [c for c in _seed_cnpjs().values() if c]

    assert all(c.isdigit() and len(c) == 14 for c in filled)
    assert len(set(filled)) == len(filled)


def _orgao_cnpjs_by_portal() -> dict[str, set[str]]:
    result: dict[str, set[str]] = {}
    for path in (ROOT / "transform" / "seeds").glob("seed_*_orgaos.csv"):
        with path.open(newline="", encoding="utf-8") as f:
            for row in csv.DictReader(f):
                digits = "".join(ch for ch in (row.get("cnpj") or "") if ch.isdigit())
                if digits:
                    result.setdefault(row["portal_slug"], set()).add(digits)
    return result


def test_cnpj_prefeitura_never_belongs_to_another_portals_entities():
    # A macro pncp_orgaos_por_cnpj resolve o tenant pelo CNPJ: o mesmo CNPJ em dois tenants contaminaria um deles.
    by_portal = _orgao_cnpjs_by_portal()
    clashes = [
        (slug, other)
        for slug, cnpj in _seed_cnpjs().items()
        if cnpj
        for other, cnpjs in by_portal.items()
        if other != slug and cnpj in cnpjs
    ]

    assert clashes == []


def test_entity_cnpj_is_not_shared_between_portals():
    by_portal = _orgao_cnpjs_by_portal()
    all_cnpjs = [c for cnpjs in by_portal.values() for c in cnpjs]

    assert len(set(all_cnpjs)) == len(all_cnpjs)


def test_cnpj_prefeitura_requires_empresa_padrao_because_pncp_marts_are_keyed_by_empresa_id():
    with SEED_PORTAIS.open(newline="", encoding="utf-8") as f:
        missing = [
            row["portal_slug"]
            for row in csv.DictReader(f)
            if row["cnpj_prefeitura"].strip() and not row["empresa_padrao"].strip()
        ]

    assert missing == []


def test_legacy_slugs_never_equal_another_portals_slug_or_repeat_across_portals():
    legacy = _seed_legacy_slugs()
    flat = [s for slugs in legacy.values() for s in slugs]

    assert len(flat) == len(set(flat))
    assert not set(flat) & set(legacy)
