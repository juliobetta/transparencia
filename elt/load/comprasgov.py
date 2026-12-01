"""Carregador do repositório mensal do ComprasGov (PNCP) no schema raw_comprasgov, com colunas TEXT (Regra 16).

O schema espelha o `raw_pncp` (mesmos nomes de colunas) mais `arquivo_origem` (`AAAA_MM`), para o staging unir as duas
origens sem remapear. O `raw_pncp` (API) nunca é tocado aqui.
"""

import logging
from collections.abc import Iterable
from typing import Any

from sqlalchemy import text
from sqlalchemy.engine import Engine

logger = logging.getLogger(__name__)

SCHEMA = "raw_comprasgov"

COMPRAS_COLUMNS = (
    "numero_controle_pncp",
    "cnpj_orgao",
    "ano_compra",
    "sequencial_compra",
    "numero_compra",
    "processo",
    "objeto_compra",
    "link_sistema_origem",
    "modalidade_id",
    "modalidade_nome",
    "situacao_compra_id",
    "situacao_compra_nome",
    "data_publicacao_pncp",
    "data_abertura_proposta",
    "valor_total_estimado",
    "valor_total_homologado",
    "informacao_complementar",
    "srp",
    "razao_social_orgao",
    "nome_unidade_orgao",
    "data_atualizacao_global",
    "cod_ibge",
    "data_extracao",
)
ITENS_COLUMNS = (
    "numero_controle_pncp",
    "cnpj_orgao",
    "ano_compra",
    "sequencial_compra",
    "numero_compra",
    "numero_item",
    "descricao",
    "material_ou_servico",
    "quantidade",
    "unidade_medida",
    "valor_unitario_estimado",
    "valor_total_estimado",
    "situacao_item",
    "criterio_julgamento",
    "cod_ibge",
    "data_extracao",
)
RESULTADOS_COLUMNS = (
    "numero_controle_pncp",
    "cnpj_orgao",
    "ano_compra",
    "sequencial_compra",
    "numero_item",
    "sequencial_resultado",
    "fornecedor_cnpj_cpf",
    "fornecedor_nome",
    "valor_unitario_homologado",
    "valor_total_homologado",
    "percentual_desconto",
    "situacao_resultado",
    "data_resultado",
    "cod_ibge",
    "data_extracao",
)

TABLES: dict[str, tuple[tuple[str, ...], tuple[str, ...]]] = {
    "compras": (COMPRAS_COLUMNS, ("numero_controle_pncp",)),
    "itens": (ITENS_COLUMNS, ("numero_controle_pncp", "numero_item")),
    "itens_resultados": (RESULTADOS_COLUMNS, ("numero_controle_pncp", "numero_item", "sequencial_resultado")),
}


def _table_ddl(schema: str, name: str) -> str:
    columns, keys = TABLES[name]
    column_lines = ",\n        ".join(
        f'"{column}" TEXT{" NOT NULL" if column in keys else ""}' for column in (*columns, "arquivo_origem")
    )
    key_list = ", ".join(f'"{key}"' for key in keys)
    return f"""
    CREATE TABLE IF NOT EXISTS "{schema}"."{name}" (
        {column_lines},
        PRIMARY KEY ({key_list})
    );
    CREATE INDEX IF NOT EXISTS "{name}_arquivo_origem_idx" ON "{schema}"."{name}" ("arquivo_origem");
    """


def ensure_comprasgov_tables(engine: Engine, schema: str = SCHEMA) -> None:
    ddl = f"""
    CREATE SCHEMA IF NOT EXISTS "{schema}";
    {_table_ddl(schema, "compras")}
    {_table_ddl(schema, "itens")}
    {_table_ddl(schema, "itens_resultados")}
    CREATE TABLE IF NOT EXISTS "{schema}"."arquivos" (
        "url" TEXT NOT NULL,
        "last_modified" TEXT,
        "content_length" TEXT,
        "sha256" TEXT,
        "linhas" TEXT,
        "carregado_em" TEXT,
        "filtro" TEXT,
        PRIMARY KEY ("url")
    );
    ALTER TABLE "{schema}"."arquivos" ADD COLUMN IF NOT EXISTS "filtro" TEXT;
    """
    with engine.begin() as conn:
        conn.execute(text(ddl))


def read_loaded_files(engine: Engine, schema: str = SCHEMA) -> dict[str, tuple[str | None, str | None, str | None]]:
    """`{url: (last_modified, content_length, filtro)}` dos arquivos já carregados; vazio na primeira carga.

    `filtro` identifica o conjunto de municípios da carga: município novo no cadastro reabre o mês já carregado.
    """
    with engine.connect() as conn:
        rows = conn.execute(text(f'SELECT url, last_modified, content_length, filtro FROM "{schema}"."arquivos"')).all()
    return {row.url: (row.last_modified, row.content_length, row.filtro) for row in rows}


def _stringify(rows: Iterable[dict[str, Any]], columns: tuple[str, ...], arquivo_origem: str) -> list[dict[str, Any]]:
    return [
        {
            **{column: (None if row.get(column) is None else str(row[column])) for column in columns},
            "arquivo_origem": arquivo_origem,
        }
        for row in rows
    ]


def _upsert_sql(schema: str, name: str) -> str:
    columns, keys = TABLES[name]
    all_columns = (*columns, "arquivo_origem")
    column_list = ", ".join(f'"{column}"' for column in all_columns)
    placeholders = ", ".join(f":{column}" for column in all_columns)
    key_list = ", ".join(f'"{key}"' for key in keys)
    updates = ", ".join(f'"{column}" = EXCLUDED."{column}"' for column in all_columns if column not in keys)
    return (
        f'INSERT INTO "{schema}"."{name}" ({column_list}) VALUES ({placeholders}) '
        f"ON CONFLICT ({key_list}) DO UPDATE SET {updates}"
    )


def replace_month(
    engine: Engine,
    *,
    arquivo_origem: str,
    compras: list[dict[str, Any]],
    itens: list[dict[str, Any]],
    resultados: list[dict[str, Any]],
    excluded_keys: Iterable[str],
    cod_ibges: Iterable[str],
    controls: list[dict[str, str | None]],
    schema: str = SCHEMA,
) -> None:
    """Troca o mês inteiro em uma única transação (falha no meio não deixa mês pela metade, nem atualiza o controle).

    Apaga as linhas do `arquivo_origem` dos municípios da carga (cobre registro removido na reescrita; carga restrita a um município não toca nos outros), as compras excluídas na fonte (em
    qualquer mês) e os itens/resultados das compras que voltam neste arquivo (cobre compra que mudou de mês); depois
    insere o conteúdo novo com ON CONFLICT DO UPDATE e grava o controle de cada arquivo-fonte.
    """
    ensure_comprasgov_tables(engine, schema=schema)
    new_keys = [row["numero_controle_pncp"] for row in compras]
    removed_keys = list(excluded_keys)
    with engine.begin() as conn:
        for name in TABLES:
            conn.execute(
                text(
                    f'DELETE FROM "{schema}"."{name}" WHERE arquivo_origem = :arquivo_origem AND cod_ibge = ANY(:cod_ibges)'
                ),
                {"arquivo_origem": arquivo_origem, "cod_ibges": list(cod_ibges)},
            )
            doomed = [*removed_keys, *(new_keys if name != "compras" else [])]
            if doomed:
                conn.execute(
                    text(f'DELETE FROM "{schema}"."{name}" WHERE numero_controle_pncp = ANY(:keys)'),
                    {"keys": doomed},
                )
        for name, rows in (("compras", compras), ("itens", itens), ("itens_resultados", resultados)):
            if rows:
                conn.execute(text(_upsert_sql(schema, name)), _stringify(rows, TABLES[name][0], arquivo_origem))
        conn.execute(
            text(
                f'INSERT INTO "{schema}"."arquivos" (url, last_modified, content_length, sha256, linhas, carregado_em, filtro) '
                "VALUES (:url, :last_modified, :content_length, :sha256, :linhas, :carregado_em, :filtro) "
                "ON CONFLICT (url) DO UPDATE SET last_modified = EXCLUDED.last_modified, "
                "content_length = EXCLUDED.content_length, sha256 = EXCLUDED.sha256, linhas = EXCLUDED.linhas, "
                "carregado_em = EXCLUDED.carregado_em, filtro = EXCLUDED.filtro"
            ),
            controls,
        )
