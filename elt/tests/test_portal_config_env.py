import pytest

from elt.core.config import PortalConfig


def test_from_env_requires_portal_slug_without_any_default(monkeypatch):
    monkeypatch.delenv("PORTAL_SLUG", raising=False)

    with pytest.raises(RuntimeError, match="PORTAL_SLUG"):
        PortalConfig.from_env()


def test_from_env_reads_the_slug_from_the_environment(monkeypatch):
    monkeypatch.setenv("PORTAL_SLUG", "porciuncula_prefeitura")

    assert PortalConfig.from_env().slug == "porciuncula_prefeitura"


@pytest.mark.parametrize("slug", ["", "   ", None])
def test_load_refuses_an_empty_slug(slug):
    with pytest.raises(ValueError, match="obrigatório"):
        PortalConfig.load(slug)  # type: ignore[arg-type]
