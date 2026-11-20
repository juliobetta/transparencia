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
