"""Endpoints de um portal municipal, resolvidos pelo cadastro (yml): sem módulo nem constante por cidade."""

import importlib
from typing import Any, cast

from elt.extract.base import EndpointConfig


def endpoint_configs_for(portal: Any) -> list[EndpointConfig]:
    """Lista de endpoints do provedor do portal, com a URL base, o slug, o IBGE e o ano inicial do cadastro."""
    if not portal.provider:
        return []
    provider_endpoints = importlib.import_module(f"elt.extract.{portal.provider}.api_endpoints")
    return cast(
        list[EndpointConfig],
        provider_endpoints.get_endpoint_configs(
            base_url=portal.base_host,
            portal_slug=portal.slug,
            cod_ibge=portal.cod_ibge,
            ano_inicial=portal.ano_inicial,
        ),
    )
