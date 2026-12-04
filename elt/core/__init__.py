"""Núcleo do ELT. Os símbolos pesados são carregados sob demanda: importar `elt.core.config` não pode exigir banco nem portal."""

import importlib
from typing import Any

from elt.core.config import PortalConfig

_LAZY_EXPORTS = {
    "create_tables": "elt.core.db",
    "get_empresas": "elt.core.db",
    "get_engine": "elt.core.db",
    "get_metadata": "elt.core.db",
    "set_metadata": "elt.core.db",
    "upsert": "elt.core.db",
    "DatabaseLoader": "elt.core.pipeline",
    "PipelineHelper": "elt.core.pipeline",
    "load_from_dir": "elt.core.pipeline",
    "run": "elt.core.pipeline",
    "FlareSolverrClient": "elt.core.scraper",
    "fetch": "elt.core.scraper",
}

__all__ = ["PortalConfig", *_LAZY_EXPORTS]


def __getattr__(name: str) -> Any:
    if name in _LAZY_EXPORTS:
        return getattr(importlib.import_module(_LAZY_EXPORTS[name]), name)
    raise AttributeError(f"module 'elt.core' has no attribute '{name}'")
