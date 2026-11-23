"""Extrator do RGF (Anexos 01, 02 e 06) via API SICONFI/STN, Poder Executivo municipal."""

import logging
from datetime import datetime, timezone
from typing import Any

import requests

from elt.extract.siconfi_msc import SiconfiApiClient

logger = logging.getLogger(__name__)

SICONFI_RGF_URL = "https://apidatalake.tesouro.gov.br/ords/siconfi/tt/rgf"
SICONFI_EXTRATO_URL = "https://apidatalake.tesouro.gov.br/ords/siconfi/tt/extrato_entregas"
ANEXO_DESPESA_PESSOAL = "RGF-Anexo 01"
ANEXO_DIVIDA_CONSOLIDADA = "RGF-Anexo 02"
ANEXO_DEMONSTRATIVO_SIMPLIFICADO = "RGF-Anexo 06"
# A API devolve vazio para o anexo que o tipo de demonstrativo não publica (ex.: Anexo 02 no Simplificado), então
# consultamos todas as combinações e guardamos o que vier.
ANEXOS = (ANEXO_DESPESA_PESSOAL, ANEXO_DIVIDA_CONSOLIDADA, ANEXO_DEMONSTRATIVO_SIMPLIFICADO)
# Periodicidade Q (quadrimestral, 3 períodos) ou S (semestral, 2 períodos): o ente publica em uma delas e
# a resposta da API diz qual. Sem configuração por município.
PERIODOS_POR_PERIODICIDADE: dict[str, int] = {"Q": 3, "S": 2}
# Municípios pequenos podem entregar o RGF Simplificado (Anexo 01 com as mesmas contas e Anexo 06). O ente
# entrega um dos dois tipos e a API devolve vazio para o outro.
TIPOS_DEMONSTRATIVO = ("RGF", "RGF Simplificado")
# Nome do relatório no extrato de entregas do ente -> tipo de demonstrativo da consulta ao RGF.
TIPO_POR_ENTREGAVEL: dict[str, str] = {
    "relatório de gestão fiscal": "RGF",
    "relatório de gestão fiscal simplificado": "RGF Simplificado",
}
KEY_COLS = ["ano", "cod_ibge", "periodicidade", "periodo", "anexo", "cod_conta", "coluna", "rotulo"]
# O mesmo conceito chega com nomes e caixas diferentes entre anexos ("Valor"/"VALOR", "% sobre a RCL Ajustada"/
# "% SOBRE A RCL AJUSTADA"). Só estas colunas conhecidas viram a forma canônica (a que o Anexo 01 já grava); as
# demais (ex.: saldos por quadrimestre) mantêm o texto da fonte, apenas sem espaços sobrando.
COLUNAS_CANONICAS: dict[str, str] = {
    "valor": "Valor",
    "% sobre a rcl": "% sobre a RCL",
    "% sobre a rcl ajustada": "% sobre a RCL Ajustada",
}


def normalizar_coluna(coluna: Any) -> str:
    texto = " ".join(str(coluna or "").split())
    return COLUNAS_CANONICAS.get(texto.casefold(), texto)


class SiconfiRgfExtractor(SiconfiApiClient):
    """Extrai os Anexos 01, 02 e 06 do RGF do Executivo municipal; ente sem RGF publicado gera lista vazia."""

    def __init__(self, base_url: str = SICONFI_RGF_URL, extrato_url: str = SICONFI_EXTRATO_URL, **kwargs: Any) -> None:
        super().__init__(base_url=base_url, **kwargs)
        self.extrato_url = extrato_url

    def fetch_extrato(
        self, ibge: int, ano: int, limit: int = 5000, session: requests.Session | None = None
    ) -> list[dict[str, Any]]:
        """Extrato de entregas do ente no exercício (uma chamada): relatórios e matrizes que ele enviou ao Siconfi."""
        offset = 0
        itens: list[dict[str, Any]] = []
        while True:
            data = self._get_json(
                {"id_ente": ibge, "an_referencia": str(ano), "offset": offset, "limit": limit},
                f"extrato de entregas IBGE {ibge}, ano {ano}",
                session,
                url=self.extrato_url,
            )
            pagina = data.get("items", [])
            itens.extend(pagina)
            if not pagina or not data.get("hasMore"):
                return itens
            offset += len(pagina)

    def entregas_rgf(self, ibge: int, ano: int, session: requests.Session | None = None) -> list[tuple[str, str, int]]:
        """(tipo de demonstrativo, periodicidade, período) que o ente entregou no exercício, ordenados.

        O extrato mistura Poder Executivo e Legislativo: a união é inofensiva, a consulta ao RGF filtra o poder e
        devolve vazio para o que não existe. Entrega fora de periodicidade ou período conhecidos é ignorada.
        """
        entregas: set[tuple[str, str, int]] = set()
        for item in self.fetch_extrato(ibge, ano, session=session):
            tipo = TIPO_POR_ENTREGAVEL.get(" ".join(str(item.get("entregavel") or "").split()).casefold())
            periodicidade = str(item.get("periodicidade") or "")
            periodo = self._safe_int(item.get("periodo"), 0)
            if tipo and 1 <= periodo <= PERIODOS_POR_PERIODICIDADE.get(periodicidade, 0):
                entregas.add((tipo, periodicidade, periodo))
        return sorted(entregas)

    def fetch_page(
        self,
        ibge: int,
        ano: int,
        periodicidade: str,
        periodo: int,
        offset: int = 0,
        limit: int = 5000,
        session: requests.Session | None = None,
        tipo_demonstrativo: str = "RGF",
        anexo: str = ANEXO_DESPESA_PESSOAL,
    ) -> dict[str, Any]:
        params: dict[str, str | int] = {
            "an_exercicio": str(ano),
            "in_periodicidade": periodicidade,
            "nr_periodo": periodo,
            "co_tipo_demonstrativo": tipo_demonstrativo,
            "no_anexo": anexo,
            "co_esfera": "M",
            "co_poder": "E",
            "id_ente": ibge,
            "offset": offset,
            "limit": limit,
        }
        return self._get_json(
            params, f"{tipo_demonstrativo} {anexo} IBGE {ibge}, ano {ano}, {periodicidade}{periodo}", session
        )

    def _extract_tipo(
        self,
        ibge: int,
        ano: int,
        periodicidade: str,
        periodo: int,
        tipo_demonstrativo: str,
        anexo: str,
        limit: int,
        session: requests.Session | None,
    ) -> list[dict[str, Any]]:
        offset = 0
        raw_items: list[dict[str, Any]] = []
        while True:
            data = self.fetch_page(ibge, ano, periodicidade, periodo, offset, limit, session, tipo_demonstrativo, anexo)
            items = [{**item, "anexo": item.get("anexo") or anexo} for item in data.get("items", [])]
            if not items:
                break
            raw_items.extend(items)
            if "hasMore" in data:
                if not data["hasMore"]:
                    break
            elif len(items) < limit:
                break
            offset += len(items)
        return raw_items

    def extract_periodo(
        self,
        ibge: int,
        ano: int,
        periodicidade: str,
        periodo: int,
        limit: int = 5000,
        session: requests.Session | None = None,
    ) -> list[dict[str, Any]]:
        raw_items = [
            item
            for tipo in TIPOS_DEMONSTRATIVO
            for anexo in ANEXOS
            for item in self._extract_tipo(ibge, ano, periodicidade, periodo, tipo, anexo, limit, session)
        ]

        now_iso = datetime.now(timezone.utc).isoformat()
        return [self.normalize_item(item, ano=ano, ibge=ibge, extracted_at=now_iso) for item in raw_items]

    def extract_ano(
        self,
        ibge: int,
        ano: int,
        session: requests.Session | None = None,
    ) -> list[dict[str, Any]]:
        """Consulta todos os períodos de ambas as periodicidades; o que a API devolver é o que o ente publicou."""
        rows: list[dict[str, Any]] = []
        falhas: list[str] = []
        for periodicidade, quantidade in PERIODOS_POR_PERIODICIDADE.items():
            for periodo in range(1, quantidade + 1):
                try:
                    rows.extend(self.extract_periodo(ibge, ano, periodicidade, periodo, session=session))
                except Exception as err:
                    logger.error("Erro ao extrair RGF %s%s/%s: %s", periodicidade, periodo, ano, err)
                    falhas.append(f"{periodicidade}{periodo}")
        if falhas:
            # Falha parcial não pode virar período ausente: o run.py registra o ano em failed e não carrega parcial.
            raise RuntimeError(f"RGF IBGE {ibge}, ano {ano}: falha nos períodos {', '.join(falhas)}")
        deduplicated = {tuple(row[col] for col in KEY_COLS): row for row in rows}
        return list(deduplicated.values())

    @classmethod
    def normalize_item(
        cls,
        item: dict[str, Any],
        ano: int,
        ibge: int,
        extracted_at: str | None = None,
    ) -> dict[str, Any]:
        return {
            "ano": cls._safe_int(item.get("exercicio"), ano),
            "cod_ibge": cls._safe_int(item.get("cod_ibge"), ibge),
            "periodicidade": str(item.get("periodicidade") or ""),
            "periodo": cls._safe_int(item.get("periodo"), 0),
            "anexo": str(item.get("anexo") or ANEXO_DESPESA_PESSOAL),
            "cod_conta": str(item.get("cod_conta") or ""),
            "conta": str(item.get("conta") or ""),
            "coluna": normalizar_coluna(item.get("coluna")),
            "rotulo": str(item.get("rotulo") or ""),
            "valor": cls._safe_float(item.get("valor"), 0.0),
            "populacao": cls._safe_int(item.get("populacao"), 0),
            "data_extracao": extracted_at or datetime.now(timezone.utc).isoformat(),
        }
