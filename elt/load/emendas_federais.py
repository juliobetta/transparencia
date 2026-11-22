"""Carregador do raw_emendas_federais: emendas parlamentares federais do município, colunas TEXT (Regra 16).

O arquivo da CGU não tem chave natural única por linha (a mesma emenda repete por favorecido e mês), então cada tabela
guarda a posição da linha e o hash do conteúdo. A carga substitui tudo de `portal_slug` em uma transação: reexecutar
nunca duplica nem deixa linha velha, e uma carga que falha no meio preserva o dado anterior.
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

SCHEMA = "raw_emendas_federais"

# Coluna do arquivo da CGU -> coluna do raw, por tabela.
COLUMNS_BY_TABLE: dict[str, dict[str, str]] = {
    "principal": {
        "Código da Emenda": "codigo_emenda",
        "Ano da Emenda": "ano_emenda",
        "Tipo de Emenda": "tipo_emenda",
        "Localidade de aplicação do recurso": "localidade_aplicacao",
        "Código Município IBGE": "codigo_municipio_ibge",
        "Município": "municipio",
        "UF": "uf",
        "Nome do Autor da Emenda": "nome_autor",
        "Código Função": "codigo_funcao",
        "Nome Função": "nome_funcao",
        "Nome Subfunção": "nome_subfuncao",
        "Nome Programa": "nome_programa",
        "Nome Ação": "nome_acao",
        "Valor Empenhado": "valor_empenhado",
        "Valor Liquidado": "valor_liquidado",
        "Valor Pago": "valor_pago",
    },
    "por_favorecido": {
        "Código da Emenda": "codigo_emenda",
        "Tipo de Emenda": "tipo_emenda",
        "Ano/Mês": "ano_mes",
        "Código do Favorecido": "codigo_favorecido",
        "Favorecido": "favorecido",
        "Natureza Jurídica": "natureza_juridica",
        "Tipo Favorecido": "tipo_favorecido",
        "UF Favorecido": "uf_favorecido",
        "Município Favorecido": "municipio_favorecido",
        "Valor Recebido": "valor_recebido",
    },
    "convenios": {
        "Código da Emenda": "codigo_emenda",
        "Localidade do gasto": "localidade_gasto",
        "Data Publicação Convênio": "data_publicacao",
        "Convenente": "convenente",
        "Objeto Convênio": "objeto",
        "Número Convênio": "numero_convenio",
        "Valor Convênio": "valor_convenio",
    },
    "parcerias": {
        "Emenda Parlamentar": "codigo_emenda",
        "Código da Parceria": "codigo_parceria",
        "Situação da Parceria": "situacao_parceria",
        "Beneficiário (Ente Recebedor)": "beneficiario",
        "CNPJ Beneficiário (Ente Recebedor)": "cnpj_beneficiario",
        "UF": "uf",
        "Município": "municipio",
        "Objeto": "objeto",
        "Início Período Execução": "inicio_execucao",
        "Fim Período Execução": "fim_execucao",
        "Valor (R$)": "valor_parceria",
    },
    "plano_transferencia_especial": {
        "Emenda Parlamentar": "codigo_emenda",
        "Situação do Plano de Ação": "situacao_plano_acao",
        "Plano de Ação": "plano_acao",
        "Detalhamento do Objeto": "detalhamento_objeto",
        "CNPJ do Beneficiário": "cnpj_beneficiario",
        "Beneficiário": "beneficiario",
        "UF do Beneficiário": "uf_beneficiario",
        "Valor": "valor_plano",
    },
}
KEY_COLUMNS = ["portal_slug", "ordem_linha"]
META_COLUMNS = ["data_arquivo", "hash_conteudo", "carregado_em"]


def ensure_emendas_federais_tables(engine: Engine, schema: str = SCHEMA) -> None:
    statements = [f'CREATE SCHEMA IF NOT EXISTS "{schema}"']
    for table, mapping in COLUMNS_BY_TABLE.items():
        columns = ",\n".join(f'"{column}" TEXT' for column in [*mapping.values(), *META_COLUMNS])
        statements.append(
            f'CREATE TABLE IF NOT EXISTS "{schema}"."{table}" (\n'
            '"portal_slug" TEXT NOT NULL,\n"ordem_linha" TEXT NOT NULL,\n'
            f'{columns},\nPRIMARY KEY ("portal_slug", "ordem_linha"))'
        )
    # Tabela criada antes de uma coluna entrar no mapeamento ganha a coluna nova (a carga seguinte a preenche).
    statements += [
        f'ALTER TABLE "{schema}"."{table}" ADD COLUMN IF NOT EXISTS "{column}" TEXT'
        for table, mapping in COLUMNS_BY_TABLE.items()
        for column in mapping.values()
    ]
    with engine.begin() as conn:
        for statement in statements:
            conn.execute(text(statement))


def _as_text(value: Any) -> str | None:
    return None if value is None else str(value)


def _content_hash(content: dict[str, str | None]) -> str:
    return hashlib.sha256(json.dumps(content, sort_keys=True, ensure_ascii=False).encode("utf-8")).hexdigest()


def _to_raw_rows(
    table: str, portal_slug: str, rows: list[dict[str, Any]], loaded_at: datetime
) -> list[dict[str, str | None]]:
    mapping = COLUMNS_BY_TABLE[table]
    contents = [{column: _as_text(row.get(field)) for field, column in mapping.items()} for row in rows]
    return [
        {
            "portal_slug": portal_slug,
            "ordem_linha": str(position),
            **content,
            "data_arquivo": _as_text(row.get("data_arquivo")),
            "hash_conteudo": _content_hash(content),
            "carregado_em": loaded_at.isoformat(),
        }
        for position, (row, content) in enumerate(zip(rows, contents, strict=True), start=1)
    ]


def load_emendas_federais(
    engine: Engine,
    table: str,
    portal_slug: str,
    rows: list[dict[str, Any]],
    loaded_at: datetime,
    schema: str = SCHEMA,
) -> int:
    """Substitui as linhas de `portal_slug` da tabela em uma transação e devolve o total gravado."""
    ensure_emendas_federais_tables(engine, schema)
    raw_rows = _to_raw_rows(table, portal_slug, rows, loaded_at)
    with engine.begin() as conn:
        conn.execute(
            text(f'DELETE FROM "{schema}"."{table}" WHERE "portal_slug" = :portal_slug'), {"portal_slug": portal_slug}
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
    logger.info("Loaded emendas_federais.%s / %s → %d raw rows", table, portal_slug, len(raw_rows))
    return len(raw_rows)
