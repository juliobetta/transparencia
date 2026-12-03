"""Extrator do RGF (Anexos 01, 02 e 06) via API SICONFI/STN, Poder Executivo municipal.

Por cidade e exercício: uma chamada ao extrato de entregas diz quais períodos e qual tipo de demonstrativo o ente
publicou; para cada um, uma chamada ao RGF sem `no_anexo` traz todos os anexos e o extrator guarda só os que o raw usa.
"""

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
# A API devolve todos os anexos (01 a 06) quando `no_anexo` é omitido; o raw guarda só estes três.
ANEXOS = (ANEXO_DESPESA_PESSOAL, ANEXO_DIVIDA_CONSOLIDADA, ANEXO_DEMONSTRATIVO_SIMPLIFICADO)
# Periodicidade Q (quadrimestral, 3 períodos) ou S (semestral, 2 períodos): o ente publica em uma delas e
# o extrato de entregas diz qual. Sem configuração por município.
PERIODOS_POR_PERIODICIDADE: dict[str, int] = {"Q": 3, "S": 2}
# Municípios pequenos podem entregar o RGF Simplificado (Anexo 01 com as mesmas contas e Anexo 06); o extrato de
# entregas diz qual dos dois tipos o ente publicou em cada período.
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


def read_periodos_carregados(portal_slug: str, ano: int) -> frozenset[tuple[str, int]]:
    """(periodicidade, período) que o raw já tem do portal no ano, em transação somente leitura.

    Sem acesso ao banco devolve vazio: o delta vira carga completa do ano, nunca perda de período.
    """
    try:
        from sqlalchemy import text

        from elt.core.db import get_engine

        with get_engine().connect() as connection:
            connection = connection.execution_options(postgresql_readonly=True)
            rows = connection.execute(
                text(
                    "SELECT DISTINCT periodicidade, periodo FROM raw_siconfi.siconfi_rgf "
                    "WHERE portal_slug = :slug AND ano = :ano"
                ),
                {"slug": portal_slug, "ano": ano},
            ).all()
        return frozenset((str(row[0]), int(row[1])) for row in rows)
    except Exception as err:
        logger.warning(
            "RGF %s/%s: não deu para ler o raw (%s); delta vira carga completa do ano", portal_slug, ano, err
        )
        return frozenset()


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
                # Extrato que não existe não é "o ente não entregou nada": o ano do RGF se perderia em silêncio.
                not_found_is_empty=False,
            )
            pagina = data.get("items", [])
            itens.extend(pagina)
            if not pagina or not data.get("hasMore"):
                return itens
            offset += len(pagina)

    def entregas_rgf(self, ibge: int, ano: int, session: requests.Session | None = None) -> list[tuple[str, str, int]]:
        """(tipo de demonstrativo, periodicidade, período) que o ente entregou no exercício, ordenados.

        O extrato mistura Poder Executivo e Legislativo: a união é inofensiva, a consulta ao RGF filtra o poder e
        devolve vazio para o que não existe. Entrega fora de periodicidade ou período conhecidos é ignorada com aviso.
        Extrato com 404 propaga como erro; extrato vazio (200 sem entregas do RGF) é um ente que não publicou.
        """
        entregas: set[tuple[str, str, int]] = set()
        for item in self.fetch_extrato(ibge, ano, session=session):
            nome = " ".join(str(item.get("entregavel") or "").split()).casefold()
            tipo = TIPO_POR_ENTREGAVEL.get(nome)
            periodicidade = str(item.get("periodicidade") or "")
            periodo = self._safe_int(item.get("periodo"), 0)
            if tipo is None:
                if "gestão fiscal" in nome:
                    # Nome novo ou retificação do RGF: sem este aviso o período sumiria sem ninguém notar.
                    logger.warning(
                        "Extrato de IBGE %s, ano %s: entregável do RGF fora da lista conhecida, ignorado: %r",
                        ibge,
                        ano,
                        item.get("entregavel"),
                    )
                continue
            if 1 <= periodo <= PERIODOS_POR_PERIODICIDADE.get(periodicidade, 0):
                entregas.add((tipo, periodicidade, periodo))
            else:
                logger.warning(
                    "Extrato de IBGE %s, ano %s: %r com periodicidade %r e período %s fora do esperado, ignorado",
                    ibge,
                    ano,
                    item.get("entregavel"),
                    periodicidade,
                    item.get("periodo"),
                )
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
        anexo: str | None = None,
    ) -> dict[str, Any]:
        """Uma página do RGF do Executivo municipal; sem `anexo`, a API devolve todos os anexos do período."""
        params: dict[str, str | int] = {
            "an_exercicio": str(ano),
            "in_periodicidade": periodicidade,
            "nr_periodo": periodo,
            "co_tipo_demonstrativo": tipo_demonstrativo,
            "co_esfera": "M",
            "co_poder": "E",
            "id_ente": ibge,
            "offset": offset,
            "limit": limit,
            **({"no_anexo": anexo} if anexo else {}),
        }
        return self._get_json(
            params,
            f"{tipo_demonstrativo} {anexo or 'todos os anexos'} IBGE {ibge}, ano {ano}, {periodicidade}{periodo}",
            session,
        )

    def _extract_tipo(
        self,
        ibge: int,
        ano: int,
        periodicidade: str,
        periodo: int,
        tipo_demonstrativo: str,
        limit: int,
        session: requests.Session | None,
    ) -> list[dict[str, Any]]:
        offset = 0
        raw_items: list[dict[str, Any]] = []
        while True:
            data = self.fetch_page(ibge, ano, periodicidade, periodo, offset, limit, session, tipo_demonstrativo)
            items = data.get("items", [])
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
        tipos: tuple[str, ...] = TIPOS_DEMONSTRATIVO,
    ) -> list[dict[str, Any]]:
        """Anexos 01, 02 e 06 do período, de uma chamada por tipo de demonstrativo (a API devolve todos os anexos)."""
        todos = [
            item
            for tipo in tipos
            for item in self._extract_tipo(ibge, ano, periodicidade, periodo, tipo, limit, session)
        ]
        raw_items = [item for item in todos if item.get("anexo") in ANEXOS]
        if len(raw_items) < len(todos):
            sem_anexo = sum(1 for item in todos if not item.get("anexo"))
            if sem_anexo:
                logger.warning(
                    "RGF IBGE %s, %s%s/%s: %d linha(s) sem anexo na resposta, descartadas",
                    ibge,
                    periodicidade,
                    periodo,
                    ano,
                    sem_anexo,
                )
        now_iso = datetime.now(timezone.utc).isoformat()
        return [self.normalize_item(item, ano=ano, ibge=ibge, extracted_at=now_iso) for item in raw_items]

    def extract_ano(
        self,
        ibge: int,
        ano: int,
        session: requests.Session | None = None,
        periodos_carregados: frozenset[tuple[str, int]] | None = None,
    ) -> list[dict[str, Any]]:
        """Consulta só os períodos que o extrato de entregas diz que o ente publicou; sem entrega, lista vazia.

        `periodos_carregados` (periodicidade, período) liga o modo delta: o que já está no raw não é baixado de novo.
        Falha ao ler o extrato propaga: sem ele não dá para distinguir "não publicou" de "não sei".
        """
        tipos_por_periodo: dict[tuple[str, int], list[str]] = {}
        for tipo, periodicidade, periodo in self.entregas_rgf(ibge, ano, session):
            if periodos_carregados and (periodicidade, periodo) in periodos_carregados:
                continue
            tipos_por_periodo.setdefault((periodicidade, periodo), []).append(tipo)
        rows: list[dict[str, Any]] = []
        falhas: list[str] = []
        for (periodicidade, periodo), tipos in sorted(tipos_por_periodo.items()):
            try:
                rows.extend(
                    self.extract_periodo(ibge, ano, periodicidade, periodo, session=session, tipos=tuple(tipos))
                )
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
