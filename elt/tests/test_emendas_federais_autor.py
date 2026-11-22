"""Guarantee: the amendment author (who indicated it) is shown, only as the author's name and only from the author field.

Decision of Julio (2026-11-21, reversing the earlier "never bring it"): the name of the parliamentarian is public data of
the mandate (LAI). Only the name column is whitelisted: no author code, no rapporteur or other person fields; the
author is per amendment, never attached to a beneficiary, and free text is never built by concatenating columns.
"""

import re
from pathlib import Path

import yaml
from sqlalchemy import text

from elt.load.emendas_federais import COLUMNS_BY_TABLE

ROOT = Path(__file__).resolve().parents[1]
SOURCE_FILE = ROOT / "fontes" / "emendas_federais.yml"
MODELS = ROOT / "transform" / "models"
STAGING = MODELS / "staging" / "emendas_federais"
MARTS = [
    MODELS / "marts" / "fct_emendas_federais.sql",
    MODELS / "marts" / "fct_emendas_federais_favorecido.sql",
    MODELS / "marts" / "fct_emendas_federais_instrumento.sql",
]

AUTHOR_WORDS = re.compile(r"autor|parlamentar|deputad|senador|relator", re.IGNORECASE)
# "Emenda Parlamentar" is the amendment code column of the work-plan file, not a person.
ALLOWED_SOURCE_HEADERS = {"Emenda Parlamentar", "Nome do Autor da Emenda"}
ALLOWED_RAW_COLUMNS = {"nome_autor"}
# Leftovers of an old branch (they carried the author too), read by no current model.
OLD_TABLE_REFERENCES = ["pagamentos_favorecido", "stg_emendas_federais__emendas", "fct_emendas_conferencia"]


def _models_text() -> str:
    files = [*STAGING.glob("*.sql"), *STAGING.glob("*.yml"), *MARTS, MODELS / "marts" / "_fct_emendas_federais.yml"]
    return "\n".join(path.read_text(encoding="utf-8") for path in files)


def test_source_file_lists_only_the_author_name():
    config = yaml.safe_load(SOURCE_FILE.read_text(encoding="utf-8"))
    headers = {column for spec in config["arquivos"].values() for column in spec["colunas"]}

    assert {h for h in headers if AUTHOR_WORDS.search(h) and h not in ALLOWED_SOURCE_HEADERS} == set()
    assert "Nome do Autor da Emenda" in config["arquivos"]["principal"]["colunas"]
    # Only the main file carries the author: the beneficiary file does not.
    assert not any(AUTHOR_WORDS.search(c) for c in config["arquivos"]["por_favorecido"]["colunas"])


def test_loader_maps_the_author_name_to_nome_autor_only():
    mapped = {raw for mapping in COLUMNS_BY_TABLE.values() for raw in mapping.values()}

    assert {c for c in mapped if AUTHOR_WORDS.search(c)} == ALLOWED_RAW_COLUMNS
    assert COLUMNS_BY_TABLE["principal"]["Nome do Autor da Emenda"] == "nome_autor"


def test_author_exists_only_where_it_belongs(conn):
    rows = conn.execute(
        text(
            "SELECT table_schema, table_name, column_name FROM information_schema.columns "
            "WHERE table_schema = 'raw_emendas_federais' "
            "OR (table_schema = 'analytics' AND (table_name LIKE 'stg_emendas_federais__%' "
            "OR table_name LIKE 'fct_emendas_federais%'))"
        )
    ).fetchall()
    author_columns = {(row.table_name, row.column_name) for row in rows if AUTHOR_WORDS.search(row.column_name)}

    assert author_columns == {
        ("principal", "nome_autor"),
        ("stg_emendas_federais__principal", "nome_autor_emenda"),
        ("fct_emendas_federais", "nome_autor_emenda"),
    }


def test_free_text_is_never_built_by_concatenating_columns():
    lines = [
        line
        for path in [*STAGING.glob("*.sql"), *MARTS]
        for line in path.read_text(encoding="utf-8").splitlines()
        if re.search(r"objeto|detalhamento", line, re.IGNORECASE)
    ]

    assert [line for line in lines if "||" in line or re.search(r"concat", line, re.IGNORECASE)] == []


def test_no_current_model_reads_the_old_author_tables():
    models_text = _models_text()

    assert [name for name in OLD_TABLE_REFERENCES if name in models_text] == []
    sources = yaml.safe_load((STAGING / "_sources.yml").read_text(encoding="utf-8"))
    tables = {table["name"] for source in sources["sources"] for table in source["tables"]}
    assert tables == set(COLUMNS_BY_TABLE)
