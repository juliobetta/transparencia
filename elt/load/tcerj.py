"""Carregador do raw_tcerj: contratos e licitações municipais do TCE-RJ, colunas TEXT (Regra 16).

A API não tem chave natural única (o número do contrato se repete com contratados diferentes), então a tabela guarda
cada linha devolvida com a posição na resposta e o hash do conteúdo. A carga substitui tudo de (portal_slug, ano) em
uma transação: reexecutar nunca duplica nem deixa linha velha. Linha idêntica repetida pela API fica no raw; quem
deduplica é o staging.
"""

from __future__ import annotations

import hashlib
import json
import logging
from datetime import datetime
from typing import Any

from sqlalchemy import text
from sqlalchemy.engine import Engine

logger = logging.getLogger(__name__)

SCHEMA = "raw_tcerj"

# Campo da API -> coluna do raw, por tabela.
COLUMNS_BY_TABLE: dict[str, dict[str, str]] = {
    "contratos": {
        "Ente": "ente",
        "UnidadeGestora": "unidade_gestora",
        "NumeroContrato": "numero_contrato",
        "AnoContrato": "ano_contrato",
        "TipoPessoa": "tipo_pessoa",
        "CNPJCPFContratado": "cnpj_cpf_contratado",
        "Contratado": "contratado",
        "ProcessoLicitatorio": "processo_licitatorio",
        "Modalidade": "modalidade",
        "ProcessoDispensa": "processo_dispensa",
        "TipoContrato": "tipo_contrato",
        "Objeto": "objeto",
        "DataAssinaturaContrato": "data_assinatura_contrato",
        "DataVencimentoContrato": "data_vencimento_contrato",
        "ValorContrato": "valor_contrato",
        "ValorEmpenhado": "valor_empenhado",
        "ValorLiquidado": "valor_liquidado",
        "ValorPago": "valor_pago",
        "PercentualRecursosUniao": "percentual_recursos_uniao",
        "UtilizaLei14133": "utiliza_lei_14133",
        "PossuiRecursoDaUniao": "possui_recurso_da_uniao",
    },
    "licitacoes": {
        "Ente": "ente",
        "Unidade": "unidade",
        "Mes": "mes",
        "Modalidade": "modalidade",
        "Tipo": "tipo",
        "ProcessoLicitatorio": "processo_licitatorio",
        "NumeroEdital": "numero_edital",
        "PublicacaoOficial": "publicacao_oficial",
        "DataPublicacaoOficial": "data_publicacao_oficial",
        "DataHomologacao": "data_homologacao",
        "DataPublicacaoEdital": "data_publicacao_edital",
        "Objeto": "objeto",
        "Parecer": "parecer",
        "ValorEstimado": "valor_estimado",
        "AdiadoSineDie": "adiado_sine_die",
        "OrcamentoSigiloso": "orcamento_sigiloso",
        "PercentualRecursosUniao": "percentual_recursos_uniao",
    },
}
KEY_COLUMNS = ["portal_slug", "ano", "ordem_linha"]
META_COLUMNS = ["hash_conteudo", "carregado_em"]


def ensure_tcerj_tables(engine: Engine, schema: str = SCHEMA) -> None:
    statements = [f'CREATE SCHEMA IF NOT EXISTS "{schema}"']
    for table, mapping in COLUMNS_BY_TABLE.items():
        columns = ",\n".join(f'"{column}" TEXT' for column in [*mapping.values(), *META_COLUMNS])
        statements.append(
            f'CREATE TABLE IF NOT EXISTS "{schema}"."{table}" (\n'
            '"portal_slug" TEXT NOT NULL,\n"ano" TEXT NOT NULL,\n"ordem_linha" TEXT NOT NULL,\n'
            f'{columns},\nPRIMARY KEY ("portal_slug", "ano", "ordem_linha"))'
        )
    with engine.begin() as conn:
        for statement in statements:
            conn.execute(text(statement))


def _as_text(value: Any) -> str | None:
    return None if value is None else str(value)


def _content_hash(content: dict[str, str | None]) -> str:
    return hashlib.sha256(json.dumps(content, sort_keys=True, ensure_ascii=False).encode("utf-8")).hexdigest()


def _to_raw_rows(
    table: str, portal_slug: str, year: int, rows: list[dict[str, Any]], loaded_at: datetime
) -> list[dict[str, str | None]]:
    mapping = COLUMNS_BY_TABLE[table]
    contents = [{column: _as_text(row.get(field)) for field, column in mapping.items()} for row in rows]
    return [
        {
            "portal_slug": portal_slug,
            "ano": str(year),
            "ordem_linha": str(position),
            **content,
            "hash_conteudo": _content_hash(content),
            "carregado_em": loaded_at.isoformat(),
        }
        for position, content in enumerate(contents, start=1)
    ]


def load_tcerj_year(
    engine: Engine,
    table: str,
    portal_slug: str,
    year: int,
    rows: list[dict[str, Any]],
    loaded_at: datetime,
    schema: str = SCHEMA,
) -> int:
    """Substitui as linhas de (portal_slug, ano) em uma transação e devolve o total gravado."""
    ensure_tcerj_tables(engine, schema)
    raw_rows = _to_raw_rows(table, portal_slug, year, rows, loaded_at)
    distinct_rows = len({row["hash_conteudo"] for row in raw_rows})
    with engine.begin() as conn:
        conn.execute(
            text(f'DELETE FROM "{schema}"."{table}" WHERE "portal_slug" = :portal_slug AND "ano" = :ano'),
            {"portal_slug": portal_slug, "ano": str(year)},
        )
        if raw_rows:
            columns = [*KEY_COLUMNS, *COLUMNS_BY_TABLE[table].values(), *META_COLUMNS]
            quoted_columns = ", ".join(f'"{column}"' for column in columns)
            conn.execute(
                text(
                    f'INSERT INTO "{schema}"."{table}" ({quoted_columns}) '
                    f"VALUES ({', '.join(':' + c for c in columns)})"
                ),
                raw_rows,
            )
    logger.info(
        "Loaded tcerj.%s / %s / %d → %d raw rows (%d distinct)", table, portal_slug, year, len(raw_rows), distinct_rows
    )
    return len(raw_rows)
