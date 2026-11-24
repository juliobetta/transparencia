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
