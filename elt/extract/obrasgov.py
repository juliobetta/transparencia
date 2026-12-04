"""Extrator client para a API oficial do ObrasGov.br.

Consome os endpoints de geometria, projetos de investimento,
execução física e histórico de paralisações para municípios por cod_ibge.
"""

from __future__ import annotations

import json
import logging
import time
from datetime import datetime, timezone
from typing import Any

import requests

logger = logging.getLogger(__name__)

OBRASGOV_BASE_URL = "https://api-publica.obrasgov.gestao.gov.br/obras"
DEFAULT_USER_AGENT = "TransparenciaPublica/1.0 (+https://github.com/maistransparencia/transparencia)"


OBRASGOV_TABLES = ("projetos", "geometrias", "execucoes_fisicas", "historico_paralisacoes", "empenhos")


def empty_obrasgov_rows() -> dict[str, list[dict[str, Any]]]:
    return {table: [] for table in OBRASGOV_TABLES}


def _text_or_none(value: Any) -> str | None:
    return str(value) if value is not None else None


def _geometry_row(
    portal_slug: str, pid: str, index: int, item: dict[str, Any], default_origin: str | None, now_iso: str
) -> dict[str, Any]:
    latitude = item.get("latitude")
    longitude = item.get("longitude")
    if isinstance(latitude, str):
        latitude = latitude.strip("()")
    if isinstance(longitude, str):
        longitude = longitude.strip("()")
    geometry_id = item.get("id_geometria")
    return {
        "portal_slug": portal_slug,
        "id_projeto_investimento": pid,
        "id_geometria": str(geometry_id) if geometry_id is not None else str(index),
        "latitude": _text_or_none(latitude),
        "longitude": _text_or_none(longitude),
        "pin": item.get("pin"),
        "origem_geometria": item.get("origem_geometria") or default_origin,
        "data_extracao": now_iso,
    }


def build_project_rows(
    portal_slug: str,
    pid: str,
    proj_data: dict[str, Any],
    geometry_points: list[dict[str, Any]],
    execution_items: list[dict[str, Any]],
    history_items: list[dict[str, Any]],
    commitment_items: list[dict[str, Any]],
    now_iso: str,
) -> dict[str, list[dict[str, Any]]]:
    """Linhas raw de um projeto a partir do que a API devolveu; usada pela extração por cidade e pela nacional."""
    investimentos = proj_data.get("investimentos_previstos") or []
    vl_previsto_sum = (
        sum(float(inv.get("vl_investimento_previsto") or 0.0) for inv in investimentos if isinstance(inv, dict))
        if investimentos
        else None
    )
    vl_previsto = proj_data.get("valor_investimento_previsto") or (
        str(vl_previsto_sum) if vl_previsto_sum is not None else None
    )
    executores = proj_data.get("executores")
    repassadores = proj_data.get("repassadores")
    project_row = {
        "portal_slug": portal_slug,
        "id_projeto_investimento": pid,
        "desc_nome": proj_data.get("desc_nome") or proj_data.get("nome_obra"),
        "desc_funcao_social": proj_data.get("desc_funcao_social"),
        "desc_projeto": proj_data.get("desc_projeto"),
        "natureza_intervencao": proj_data.get("natureza_intervencao"),
        "especie_intervencao": proj_data.get("especie_intervencao"),
        "executores_json": json.dumps(executores, ensure_ascii=False) if executores else None,
        "repassadores_json": json.dumps(repassadores, ensure_ascii=False) if repassadores else None,
        "situacao": proj_data.get("situacao"),
        "organizacao_resp": proj_data.get("organizacao_resp") or proj_data.get("orgao_responsavel"),
        "valor_investimento_previsto": _text_or_none(vl_previsto),
        "dt_inicial_prevista": proj_data.get("dt_inicial_prevista") or proj_data.get("data_inicio_prevista"),
        "dt_final_prevista": proj_data.get("dt_final_prevista") or proj_data.get("data_fim_prevista"),
        "data_extracao": now_iso,
    }
    pins = proj_data.get("pins") or []
    geometries = (
        [_geometry_row(portal_slug, pid, index, pin, "pin", now_iso) for index, pin in enumerate(pins)]
        if pins
        else [
            _geometry_row(portal_slug, pid, index, point, None, now_iso) for index, point in enumerate(geometry_points)
        ]
    )
    executions = [
        {
            "portal_slug": portal_slug,
            "id_projeto_investimento": pid,
            "id_execucao_fisica": str(item.get("id_execucao_fisica")),
            "percentual_execucao_fisica": _text_or_none(item.get("percentual_execucao_fisica")),
            "dt_inicial_execucao": item.get("dt_inicial_execucao"),
            "dt_final_execucao": item.get("dt_final_execucao"),
            "tipo_instrumento": item.get("tipo_instrumento"),
            "tipo_forma_execucao": item.get("tipo_forma_execucao"),
            "dt_cadastro_execucao": item.get("dt_cadastro_execucao"),
            "dt_atualizacao_execucao": item.get("dt_atualizacao_execucao"),
            "data_medicao": item.get("data_medicao"),
            "data_extracao": now_iso,
        }
        for item in execution_items
    ]
    history = [
        {
            "portal_slug": portal_slug,
            "id_projeto_investimento": pid,
            "id_historico_situacao_investimento": str(item.get("id_historico_situacao_investimento")),
            "descricao_historico_situacao_investimento": item.get("descricao_historico_situacao_investimento"),
            "data_historico_situacao_investimento": item.get("data_historico_situacao_investimento"),
            "justificativa_cancelada_paralisada": item.get("justificativa_cancelada_paralisada"),
            "possui_tratativas_situacao_investimento": item.get("possui_tratativas_situacao_investimento"),
            "fase_tratativas_situacao_investimento": item.get("fase_tratativas_situacao_investimento"),
            "data_extracao": now_iso,
        }
        for item in history_items
    ]
    commitments = [
        {
            "portal_slug": portal_slug,
            "id_projeto_investimento": pid,
            "nr_empenho": str(item["nr_empenho"]),
            "ug_emitente": _text_or_none(item.get("ug_emitente")),
            "valor_empenho": _text_or_none(item.get("valor_empenho")),
            "data_emissao": item.get("data_emissao"),
            "sistema_origem_empenho": item.get("sistema_origem_empenho"),
            "natureza_despesa": _text_or_none(item.get("natureza_despesa")),
            "fonte": _text_or_none(item.get("fonte")),
            "programa_trabalho": _text_or_none(item.get("programa_trabalho")),
            "plano_interno": _text_or_none(item.get("plano_interno")),
            "acao_orcamentaria": _text_or_none(item.get("acao_orcamentaria")),
            "descricao_empenho": item.get("descricao_empenho"),
            "data_extracao": now_iso,
        }
        for item in commitment_items
        if item.get("nr_empenho")
    ]
    return {
        "projetos": [project_row],
        "geometrias": geometries,
        "execucoes_fisicas": executions,
        "historico_paralisacoes": history,
        "empenhos": commitments,
    }


class ObrasGovExtractor:
    """Cliente para extração dos dados abertos de obras públicas do ObrasGov.br."""

    def __init__(
        self,
        base_url: str = OBRASGOV_BASE_URL,
        user_agent: str = DEFAULT_USER_AGENT,
        min_interval_seconds: float = 0.5,
        max_retries: int = 4,
        timeout: int = 30,
    ) -> None:
        self.base_url = base_url.rstrip("/")
        self.user_agent = user_agent
        self.min_interval_seconds = min_interval_seconds
        self.max_retries = max_retries
        self.timeout = timeout
        self._last_request_time: float = 0.0

    def _wait_rate_limit(self) -> None:
        if self.min_interval_seconds <= 0:
            return
        elapsed = time.monotonic() - self._last_request_time
        if elapsed < self.min_interval_seconds:
            time.sleep(self.min_interval_seconds - elapsed)

    def _request(
        self,
        endpoint: str,
        params: dict[str, Any] | None = None,
        session: requests.Session | None = None,
    ) -> Any:
        url = f"{self.base_url}/{endpoint.lstrip('/')}"
        headers = {
            "User-Agent": self.user_agent,
            "Accept": "application/json",
        }
        http = session or requests
        last_err: Exception | None = None

        for attempt in range(1, self.max_retries + 1):
            self._wait_rate_limit()
            try:
                self._last_request_time = time.monotonic()
                resp = http.get(url, params=params, headers=headers, timeout=self.timeout)

                if resp.status_code == 200:
                    return resp.json()
                if resp.status_code in (204, 404):
                    logger.debug("Recurso não encontrado ou vazio (%d): %s", resp.status_code, url)
                    return None
                if resp.status_code == 429 or resp.status_code >= 500:
                    wait = 2**attempt
                    logger.warning(
                        "Tentativa %d/%d falhou com HTTP %d para %s. Aguardando %ds.",
                        attempt,
                        self.max_retries,
                        resp.status_code,
                        url,
                        wait,
                    )
                    time.sleep(wait)
                    continue

                resp.raise_for_status()
            except (requests.RequestException, json.JSONDecodeError) as e:
                last_err = e
                wait = 2**attempt
                logger.warning(
                    "Tentativa %d/%d falhou (%s) para %s. Aguardando %ds.",
                    attempt,
                    self.max_retries,
                    e,
                    url,
                    wait,
                )
                time.sleep(wait)

        if last_err:
            raise last_err
        raise RuntimeError(f"Falha ao consultar ObrasGov após {self.max_retries} tentativas: {url}")

    def fetch_page(
        self, endpoint: str, page: int, page_size: int, session: requests.Session | None = None
    ) -> dict[str, Any] | None:
        """Uma página do endpoint sem filtro (varredura nacional); `None` quando a API devolve vazio."""
        payload = self._request(endpoint, params={"pagina": page, "tamanho_da_pagina": page_size}, session=session)
        return payload if isinstance(payload, dict) else None

    def extract_geometrias_por_ibge(
        self,
        cod_ibge: int | str,
        session: requests.Session | None = None,
    ) -> list[dict[str, Any]]:
        """Extrai todas as geometrias cadastradas para o município especificado."""
        pagina = 1
        tamanho_pagina = 100
        pontos: list[dict[str, Any]] = []

        while True:
            payload = self._request(
                "geometria",
                params={"cod_ibge": str(cod_ibge), "pagina": pagina, "tamanho_da_pagina": tamanho_pagina},
                session=session,
            )
            if not payload or not isinstance(payload, dict):
                break

            items = payload.get("data", [])
            if not items:
                break

            pontos.extend(items)
            total_pages = int(payload.get("total_pages") or 1)
            if pagina >= total_pages:
                break
            pagina += 1

        return pontos

    def extract_projeto(
        self,
        id_projeto: str,
        session: requests.Session | None = None,
    ) -> dict[str, Any] | None:
        """Obtém detalhes do projeto de investimento a partir do seu identificador."""
        payload = self._request(
            "projeto-investimento",
            params={"id_projeto_investimento": id_projeto},
            session=session,
        )
        if not payload or not isinstance(payload, dict):
            return None
        items = payload.get("data", [])
        return items[0] if items else None

    def extract_execucoes_fisicas(
        self,
        id_projeto: str,
        session: requests.Session | None = None,
    ) -> list[dict[str, Any]]:
        """Extrai medições e histórico de execução física de um projeto de investimento."""
        pagina = 1
        tamanho_pagina = 50
        execucoes: list[dict[str, Any]] = []

        while True:
            payload = self._request(
                "execucao-fisica",
                params={"id_projeto_investimento": id_projeto, "pagina": pagina, "tamanho_da_pagina": tamanho_pagina},
                session=session,
            )
            if not payload or not isinstance(payload, dict):
                break
            items = payload.get("data", [])
            if not items:
                break
            execucoes.extend(items)
            total_pages = int(payload.get("total_pages") or 1)
            if pagina >= total_pages:
                break
            pagina += 1

        return execucoes

    def extract_historico_paralisacoes(
        self,
        id_projeto: str,
        session: requests.Session | None = None,
    ) -> list[dict[str, Any]]:
        """Extrai o histórico de cancelamento ou paralisação de um projeto de investimento."""
        pagina = 1
        tamanho_pagina = 50
        historicos: list[dict[str, Any]] = []

        while True:
            payload = self._request(
                "historico-situacao-cancelada-paralisada",
                params={"id_projeto_investimento": id_projeto, "pagina": pagina, "tamanho_da_pagina": tamanho_pagina},
                session=session,
            )
            if not payload or not isinstance(payload, dict):
                break
            items = payload.get("data", [])
            if not items:
                break
            historicos.extend(items)
            total_pages = int(payload.get("total_pages") or 1)
            if pagina >= total_pages:
                break
            pagina += 1

        return historicos

    def extract_empenhos(
        self,
        id_projeto: str,
        session: requests.Session | None = None,
    ) -> list[dict[str, Any]]:
        """Extrai empenhos federais (SIAFI / Transferegov.br) vinculados a um projeto de investimento."""
        pagina = 1
        tamanho_pagina = 50
        empenhos: list[dict[str, Any]] = []

        while True:
            payload = self._request(
                "empenho",
                params={"id_projeto_investimento": id_projeto, "pagina": pagina, "tamanho_da_pagina": tamanho_pagina},
                session=session,
            )
            if not payload or not isinstance(payload, dict):
                break
            items = payload.get("data", [])
            if not items:
                break
            empenhos.extend(items)
            try:
                total_pages = int(payload.get("total_pages") or 1)
            except (ValueError, TypeError):
                total_pages = 1
            if pagina >= total_pages or pagina >= 100:
                break
            pagina += 1

        return empenhos

    def extract(
        self,
        portal_slug: str,
        cod_ibge: int | str,
        max_projetos: int | None = None,
    ) -> dict[str, list[dict[str, Any]]]:
        """Extrai todas as obras e medições do município retornando listas estruturadas.

        Retorna:
            {
                "projetos": [...],
                "geometrias": [...],
                "execucoes_fisicas": [...],
                "historico_paralisacoes": [...]
            }
        """
        now_iso = datetime.now(timezone.utc).isoformat()
        session = requests.Session()

        try:
            logger.info("Iniciando extração ObrasGov para portal %s (cod_ibge: %s)...", portal_slug, cod_ibge)
            pontos = self.extract_geometrias_por_ibge(cod_ibge, session=session)

            if not pontos:
                logger.info(
                    "Nenhum ponto ou obra retornado pelo ObrasGov para o município IBGE %s (%s).",
                    cod_ibge,
                    portal_slug,
                )
                return empty_obrasgov_rows()

            # Agrupa geometrias iniciais por id de projeto
            pontos_por_projeto: dict[str, list[dict[str, Any]]] = {}
            for pt in pontos:
                pid = pt.get("id_projeto_investimento")
                if pid:
                    pontos_por_projeto.setdefault(pid, []).append(pt)

            ids_projetos = list(pontos_por_projeto.keys())
            if max_projetos is not None:
                ids_projetos = ids_projetos[:max_projetos]

            logger.info("Encontrados %d projetos únicos para extração de detalhes.", len(ids_projetos))

            rows = empty_obrasgov_rows()
            for pid in ids_projetos:
                try:
                    # 1. Detalhes do Projeto
                    proj_data = self.extract_projeto(pid, session=session)
                    if not proj_data:
                        logger.debug("Detalhes não encontrados para projeto %s", pid)
                        continue
                    project_rows = build_project_rows(
                        portal_slug,
                        pid,
                        proj_data,
                        pontos_por_projeto.get(pid, []),
                        self.extract_execucoes_fisicas(pid, session=session),
                        self.extract_historico_paralisacoes(pid, session=session),
                        self.extract_empenhos(pid, session=session),
                        now_iso,
                    )
                    for table, table_rows in project_rows.items():
                        rows[table].extend(table_rows)
                except Exception as e:
                    logger.warning("Erro ao extrair detalhes do projeto %s (%s): %s", pid, portal_slug, e)
                    continue

            return rows
        finally:
            session.close()
