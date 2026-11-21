"""Guarantee: the name of the parliamentarian (amendment author) never enters the pipeline or the portal.

The CGU files carry the author, but the project decided not to bring it (a person's name beside public money). The
extractor only loads the columns listed in the source file, so this test fails if an author column is ever listed,
mapped, stored in raw, staged or exposed by a mart, or if free text is built by concatenating columns.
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
MARTS = [MODELS / "marts" / "fct_emendas_federais.sql", MODELS / "marts" / "fct_emendas_federais_favorecido.sql"]

AUTHOR_WORDS = re.compile(r"autor|parlamentar|deputad|senador|relator", re.IGNORECASE)
# "Emenda Parlamentar" is the amendment code column of the work-plan file, not a person.
ALLOWED_SOURCE_HEADERS = {"Emenda Parlamentar"}
# Leftovers of an old branch, read by no current model.
OLD_TABLE_REFERENCES = ["pagamentos_favorecido", "stg_emendas_federais__emendas", "nome_autor", "nome_do_autor"]


def _models_text() -> str:
    files = [*STAGING.glob("*.sql"), *STAGING.glob("*.yml"), *MARTS, MODELS / "marts" / "_fct_emendas_federais.yml"]
    return "\n".join(path.read_text(encoding="utf-8") for path in files)


def test_source_file_lists_no_author_column():
    config = yaml.safe_load(SOURCE_FILE.read_text(encoding="utf-8"))
    headers = {column for spec in config["arquivos"].values() for column in spec["colunas"]}

    assert {h for h in headers if AUTHOR_WORDS.search(h) and h not in ALLOWED_SOURCE_HEADERS} == set()


def test_loader_maps_no_author_column():
    mapped = {raw for mapping in COLUMNS_BY_TABLE.values() for raw in mapping.values()}
    headers = {source for mapping in COLUMNS_BY_TABLE.values() for source in mapping}

    assert {c for c in mapped if AUTHOR_WORDS.search(c)} == set()
    assert {h for h in headers if AUTHOR_WORDS.search(h) and h not in ALLOWED_SOURCE_HEADERS} == set()


def test_raw_staging_and_marts_have_no_author_column(conn):
    rows = conn.execute(
        text(
            "SELECT table_schema, table_name, column_name FROM information_schema.columns "
            "WHERE table_schema = 'raw_emendas_federais' "
            "OR (table_schema = 'analytics' AND (table_name LIKE 'stg_emendas_federais__%' "
            "OR table_name LIKE 'fct_emendas_federais%'))"
        )
    ).fetchall()

    assert rows, "expected the federal amendments relations in the test database"
    assert [row for row in rows if AUTHOR_WORDS.search(row.column_name)] == []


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
