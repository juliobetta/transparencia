"""Testes da cópia raw: travas sem conexão e cópia real entre dois bancos descartáveis da instância 5545.

Nunca toca o 5544 nem produção: os bancos `copiar_raw_origem_test` e `copiar_raw_destino_test` são criados e
apagados aqui, na instância efêmera de testes.
"""

import json
from argparse import Namespace
from pathlib import Path

import psycopg2
import pytest
import yaml
from psycopg2 import sql

from elt.core.db_guard import AdvisoryLockBusyError, NonLocalDatabaseError, mask_secrets, same_database
from elt.scripts import copiar_raw as copia

ADMIN_URL = "postgresql://postgres:postgres@localhost:5545/postgres"
SOURCE_DB, DESTINATION_DB = "copiar_raw_origem_test", "copiar_raw_destino_test"
SOURCE_URL = f"postgresql://postgres:postgres@localhost:5545/{SOURCE_DB}"
DESTINATION_URL = f"postgresql://postgres:postgres@localhost:5545/{DESTINATION_DB}"

CITIES = copia.load_cities()
CITY_X, CITY_Y, CITY_LEGACY = CITIES["angra-dos-reis-rj"], CITIES["aperibe-rj"], CITIES["natividade-rj"]

SCHEMA_DDL = """
CREATE SCHEMA raw_siconfi; CREATE SCHEMA raw_comprasgov; CREATE SCHEMA raw_pncp;
CREATE SCHEMA raw_farmacia_sus; CREATE SCHEMA raw_emendas_estaduais;
CREATE TABLE raw_siconfi.siconfi_rgf (portal_slug text, cod_ibge text, ano int, linha int, valor numeric,
  PRIMARY KEY (portal_slug, ano, linha));
CREATE TABLE raw_comprasgov.arquivos (url text PRIMARY KEY, linhas int, filtro text);
CREATE TABLE raw_comprasgov.compras (numero_controle_pncp text PRIMARY KEY, cod_ibge text, cnpj_orgao text, valor numeric);
CREATE TABLE raw_pncp.compras (numero_controle_pncp text PRIMARY KEY, cnpj_orgao text, valor numeric);
CREATE TABLE raw_farmacia_sus.municipios_por_sistema (codigo_ibge6 text, sigla text, PRIMARY KEY (codigo_ibge6, sigla));
CREATE TABLE raw_emendas_estaduais.emendas_detalhamento (codigo_fonte text, nome_arquivo text, identificador text,
  valor numeric, PRIMARY KEY (codigo_fonte, nome_arquivo, identificador));
"""


def _seed_city(conn, city, offset=0, legacy_slug=None):
    slug = legacy_slug or city.slug
    with conn.cursor() as cur:
        cur.executemany(
            "INSERT INTO raw_siconfi.siconfi_rgf VALUES (%s, %s, 2025, %s, %s)",
            [(slug, city.cod_ibge, n, n * 1.5) for n in range(1, 4)],
        )
        cur.execute(
            "INSERT INTO raw_comprasgov.compras VALUES (%s, %s, %s, 10.5)",
            (f"{city.cnpj}-1-{offset}", city.cod_ibge, city.cnpj),
        )
        cur.execute(
            "INSERT INTO raw_pncp.compras VALUES (%s, %s, 20.25)",
            (f"{city.cnpj}-2-{offset}", f"{city.cnpj[:2]}.{city.cnpj[2:]}"),
        )
        cur.execute("INSERT INTO raw_farmacia_sus.municipios_por_sistema VALUES (%s, 'HORUS')", (city.ibge6,))


@pytest.fixture
def databases():
    try:
        admin = psycopg2.connect(ADMIN_URL)
    except psycopg2.OperationalError:
        pytest.skip("instância de teste (5545) indisponível")
    admin.autocommit = True
    with admin.cursor() as cur:
        for name in (SOURCE_DB, DESTINATION_DB):
            cur.execute(sql.SQL("DROP DATABASE IF EXISTS {} WITH (FORCE)").format(sql.Identifier(name)))
            cur.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(name)))
    source, destination = psycopg2.connect(SOURCE_URL), psycopg2.connect(DESTINATION_URL)
    for conn in (source, destination):
        with conn.cursor() as cur:
            cur.execute(SCHEMA_DDL)
        conn.commit()
    with source.cursor() as cur:
        cur.execute(
            "INSERT INTO raw_comprasgov.arquivos VALUES ('u1', 1, %s)",
            (copia.comprasgov_filter_signature([CITY_X, CITY_Y]),),
        )
        cur.execute("INSERT INTO raw_emendas_estaduais.emendas_detalhamento VALUES ('redeplan_rj', 'a.csv', 'i1', 5)")
    _seed_city(source, CITY_X)
    _seed_city(source, CITY_Y)
    source.commit()
    yield source, destination
    source.close()
    destination.close()
    with admin.cursor() as cur:
        for name in (SOURCE_DB, DESTINATION_DB):
            cur.execute(sql.SQL("DROP DATABASE IF EXISTS {} WITH (FORCE)").format(sql.Identifier(name)))
    admin.close()


def _args(tmp_path: Path, **overrides) -> Namespace:
    base = {
        "portal": ["angra-dos-reis-rj", "aperibe-rj"],
        "todas": False,
        "schema": None,
        "limit": None,
        "executar": True,
        "verify": False,
        "print_ddl": False,
        "revert_from_log": None,
        "log": tmp_path / "copia.jsonl",
        "allow_remote": False,
        "allow_pooler": False,
    }
    return Namespace(**{**base, **overrides})


ENVIRON = {"DATABASE_URL": SOURCE_URL, copia.DESTINATION_ENV: DESTINATION_URL}


def _count(conn, table, where="TRUE"):
    with conn.cursor() as cur:
        cur.execute(f"SELECT COUNT(*) FROM {table} WHERE {where}")
        return cur.fetchone()[0]


# --- travas, sem conexão -----------------------------------------------------------------------------------


def test_recusa_sem_destino():
    with pytest.raises(copia.CopyError, match="não definido"):
        copia.validate_connections(SOURCE_URL, None, allow_remote=False, allow_pooler=False, write=True)


def test_recusa_origem_nao_local():
    with pytest.raises(NonLocalDatabaseError):
        copia.validate_connections(
            "postgresql://u:p@db.exemplo.invalid:5432/x",
            DESTINATION_URL,
            allow_remote=True,
            allow_pooler=False,
            write=True,
        )


def test_recusa_destino_igual_a_origem():
    with pytest.raises(copia.CopyError, match="igual"):
        copia.validate_connections(SOURCE_URL, SOURCE_URL, allow_remote=False, allow_pooler=False, write=True)


def test_destino_remoto_exige_allow_remote():
    remote = "postgresql://u:p@db.exemplo.invalid:5432/x"
    with pytest.raises(copia.CopyError, match="--allow-remote"):
        copia.validate_connections(SOURCE_URL, remote, allow_remote=False, allow_pooler=False, write=True)
    copia.validate_connections(SOURCE_URL, remote, allow_remote=True, allow_pooler=False, write=True)


def test_pooler_transacao_recusado_na_escrita_mas_nao_na_leitura():
    pooler = "postgresql://u:p@aws-0-regiao.pooler.invalid:6543/x"
    with pytest.raises(copia.CopyError, match="pooler"):
        copia.validate_connections(SOURCE_URL, pooler, allow_remote=True, allow_pooler=False, write=True)
    copia.validate_connections(SOURCE_URL, pooler, allow_remote=True, allow_pooler=False, write=False)


def test_schema_raw_novo_fora_das_listas_e_detectado():
    present = [*copia.COPYABLE_SCHEMAS, "raw_fiorilli", "raw_natividade_prefeitura", "raw_fonte_nova"]
    assert copia.unclassified_raw_schemas(present, CITIES) == ["raw_fonte_nova"]


def test_fiorilli_e_legados_nunca_estao_na_allow_list():
    assert "raw_fiorilli" not in copia.COPYABLE_SCHEMAS
    assert not copia.legacy_schema_names(CITIES) & set(copia.COPYABLE_SCHEMAS)


# --- cópia entre bancos efêmeros ------------------------------------------------------------------------------


def test_copia_cidade_vazia_pula_cidade_existente_e_contagens_batem(databases, tmp_path):
    source, destination = databases
    _seed_city(destination, CITY_Y)  # Y já está no destino
    destination.commit()
    before_y = _count(destination, "raw_siconfi.siconfi_rgf", f"portal_slug = '{CITY_Y.slug}'")

    assert copia.run(_args(tmp_path), ENVIRON) == 0

    for table, where_x in [
        ("raw_siconfi.siconfi_rgf", f"portal_slug = '{CITY_X.slug}'"),  # classe A
        ("raw_comprasgov.compras", f"cod_ibge = '{CITY_X.cod_ibge}'"),  # classe B
        ("raw_pncp.compras", f"numero_controle_pncp LIKE '{CITY_X.cnpj}%'"),  # classe C
    ]:
        assert _count(source, table, where_x) == _count(destination, table, where_x) == (3 if "rgf" in table else 1)
    assert _count(destination, "raw_pncp.compras", f"numero_controle_pncp LIKE '{CITY_X.cnpj}%'") == 1
    assert _count(destination, "raw_siconfi.siconfi_rgf", f"portal_slug = '{CITY_Y.slug}'") == before_y
    # classe D: controle de arquivos copiado (filtro confere) e referência da cidade copiada, sem duplicar
    assert _count(destination, "raw_comprasgov.arquivos") == 1
    assert _count(destination, "raw_emendas_estaduais.emendas_detalhamento") == 1
    entries = [json.loads(line) for line in (tmp_path / "copia.jsonl").read_text().splitlines()]
    assert {e["unit"] for e in entries if e["status"] == "copied"} >= {f"{CITY_X.slug}|raw_siconfi"}
    assert not any(e["unit"].startswith(CITY_Y.slug) and e["schema"] == "raw_siconfi" for e in entries)


def test_dry_run_nao_escreve(databases, tmp_path):
    _, destination = databases
    assert copia.run(_args(tmp_path, executar=False), ENVIRON) == 0
    assert _count(destination, "raw_siconfi.siconfi_rgf") == 0
    assert not (tmp_path / "copia.jsonl").exists()


def test_slug_legado_no_destino_recusa_a_cidade(databases, tmp_path):
    source, destination = databases
    _seed_city(source, CITY_LEGACY, offset=9)
    _seed_city(destination, CITY_LEGACY, offset=8, legacy_slug="natividade")
    source.commit()
    destination.commit()

    copia.run(_args(tmp_path, portal=[CITY_LEGACY.slug]), ENVIRON)

    assert _count(destination, "raw_siconfi.siconfi_rgf", f"portal_slug = '{CITY_LEGACY.slug}'") == 0


def test_preflight_aborta_com_coluna_diferente_e_print_ddl_nao_executa(databases, tmp_path, capsys):
    _, destination = databases
    with destination.cursor() as cur:
        cur.execute("ALTER TABLE raw_pncp.compras ADD COLUMN extra text")
        cur.execute("DROP TABLE raw_farmacia_sus.municipios_por_sistema")
    destination.commit()

    assert copia.run(_args(tmp_path), ENVIRON) == 3
    assert _count(destination, "raw_siconfi.siconfi_rgf") == 0
    assert "colunas ou tipos diferentes" in capsys.readouterr().err

    assert copia.run(_args(tmp_path, print_ddl=True, executar=False), ENVIRON) == 0
    assert 'CREATE TABLE "raw_farmacia_sus"."municipios_por_sistema"' in capsys.readouterr().out
    assert not copia.table_columns(destination, "raw_farmacia_sus", "municipios_por_sistema")


def test_falha_no_meio_desfaz_a_unidade_e_as_demais_seguem(databases, tmp_path):
    source, destination = databases
    # mesma PK de outra cidade (cod_ibge diferente): o COPY da unidade de X em raw_comprasgov conflita
    with destination.cursor() as cur:
        cur.execute(
            "INSERT INTO raw_comprasgov.compras VALUES (%s, 'outra', 'outra', 1)",
            (f"{CITY_X.cnpj}-1-0",),
        )
    destination.commit()

    assert copia.run(_args(tmp_path, portal=[CITY_X.slug]), ENVIRON) == 1

    assert _count(destination, "raw_comprasgov.compras", f"cod_ibge = '{CITY_X.cod_ibge}'") == 0
    assert _count(destination, "raw_siconfi.siconfi_rgf", f"portal_slug = '{CITY_X.slug}'") == 3  # outro schema seguiu


def test_advisory_lock_impede_segunda_escrita(databases, tmp_path):
    _, destination = databases
    holder = psycopg2.connect(DESTINATION_URL)
    try:
        copia.acquire_advisory_lock(holder, copia.ADVISORY_LOCK_KEY, "ocupado")
        with pytest.raises(AdvisoryLockBusyError):
            copia.run(_args(tmp_path), ENVIRON)
    finally:
        holder.close()


def test_verify_e_revert_from_log(databases, tmp_path):
    source, destination = databases
    copia.run(_args(tmp_path), ENVIRON)

    assert copia.run(_args(tmp_path, executar=False, verify=True), ENVIRON) == 0

    # alguém escreveu depois: a reversão da unidade é recusada e nada some
    with destination.cursor() as cur:
        cur.execute("INSERT INTO raw_siconfi.siconfi_rgf VALUES (%s, %s, 2026, 1, 1)", (CITY_X.slug, CITY_X.cod_ibge))
    destination.commit()
    assert copia.run(_args(tmp_path, executar=False, revert_from_log=tmp_path / "copia.jsonl"), ENVIRON) == 1
    assert _count(destination, "raw_siconfi.siconfi_rgf", f"portal_slug = '{CITY_X.slug}'") == 4

    with destination.cursor() as cur:
        cur.execute("DELETE FROM raw_siconfi.siconfi_rgf WHERE ano = 2026")
    destination.commit()
    assert copia.run(_args(tmp_path, executar=False, revert_from_log=tmp_path / "copia.jsonl"), ENVIRON) == 0
    assert _count(destination, "raw_comprasgov.arquivos") == 0  # controle compartilhado entre as duas cidades
    assert _count(destination, "raw_siconfi.siconfi_rgf") == 0
    assert _count(destination, "raw_pncp.compras") == 0


@pytest.mark.usefixtures("databases")
def test_aviso_quando_o_lote_nao_leva_o_controle_do_comprasgov(tmp_path, capsys):
    copia.run(_args(tmp_path, portal=[CITY_X.slug], executar=False), ENVIRON)
    assert "raw_comprasgov.arquivos não serão copiadas" in capsys.readouterr().err
    copia.run(_args(tmp_path, executar=False), ENVIRON)  # as duas cidades da assinatura: sem aviso
    assert "AVISO" not in capsys.readouterr().err


def _declared_raw_schemas() -> set[str]:
    sources_files = (copia.ROOT / "elt" / "transform" / "models" / "staging").glob("*/_sources.yml")
    found: set[str] = set()
    for path in sources_files:
        for source in (yaml.safe_load(path.read_text(encoding="utf-8")) or {}).get("sources") or []:
            if str(source.get("schema", "")).startswith("raw_"):
                found.add(source["schema"])
    return found


def test_schemas_raw_dos_sources_estao_todos_classificados_e_vice_versa():
    declared = _declared_raw_schemas()
    classified = set(copia.COPYABLE_SCHEMAS) | set(copia.EXCLUDED_SCHEMAS)
    assert declared - classified == set(), "schema raw_* novo precisa entrar em COPYABLE_SCHEMAS ou EXCLUDED_SCHEMAS"
    assert classified - declared == set(), "schema classificado sem declaração em _sources.yml"


def test_same_database_normaliza_localhost():
    assert same_database("postgresql://a:b@localhost:5545/x", "postgresql://c:d@127.0.0.1:5545/x")
    assert same_database("postgresql://a:b@[::1]:5545/x", "postgresql://a:b@localhost:5545/x")
    assert not same_database("postgresql://a:b@localhost:5545/x", "postgresql://a:b@localhost:5544/x")


def test_mask_secrets_esconde_credenciais_e_tokens():
    masked = mask_secrets("falha em postgresql://usuario:segredo@servidor/db com token=abc123 e password: xyz")
    assert "segredo" not in masked and "abc123" not in masked and "xyz" not in masked


@pytest.mark.usefixtures("databases")
def test_modos_sao_mutuamente_exclusivos_e_verify_exige_log(tmp_path):
    with pytest.raises(SystemExit):
        copia.build_parser().parse_args(["--todas", "--executar", "--verify"])
    with pytest.raises(copia.CopyError, match="--log"):
        copia.run(_args(tmp_path, executar=False, verify=True, log=None), ENVIRON)
    with pytest.raises(copia.CopyError, match="não encontrado"):
        copia.run(_args(tmp_path, executar=False, revert_from_log=tmp_path / "nao-existe.jsonl"), ENVIRON)


def test_preflight_exige_pk_nas_tabelas_de_controle(databases, tmp_path, capsys):
    _, destination = databases
    with destination.cursor() as cur:
        cur.execute("ALTER TABLE raw_comprasgov.arquivos DROP CONSTRAINT arquivos_pkey")
    destination.commit()
    assert copia.run(_args(tmp_path), ENVIRON) == 3
    assert "sem PK ou índice único" in capsys.readouterr().err
    assert _count(destination, "raw_siconfi.siconfi_rgf") == 0


def test_revert_recusa_destino_diferente_ou_foto_alterada(databases, tmp_path):
    _, destination = databases
    log = tmp_path / "copia.jsonl"
    copia.run(_args(tmp_path), ENVIRON)

    # mesmo número de linhas, valor alterado: a foto (soma) não confere
    with destination.cursor() as cur:
        cur.execute(
            "UPDATE raw_siconfi.siconfi_rgf SET valor = valor + 1 WHERE portal_slug = %s AND linha = 1", (CITY_X.slug,)
        )
    destination.commit()
    assert copia.run(_args(tmp_path, executar=False, revert_from_log=log), ENVIRON) == 1
    assert _count(destination, "raw_siconfi.siconfi_rgf", f"portal_slug = '{CITY_X.slug}'") == 3

    # log de outro destino é recusado inteiro
    entries = [json.loads(line) for line in log.read_text().splitlines()]
    other = tmp_path / "outro.jsonl"
    other.write_text("\n".join(json.dumps({**e, "destino": "outro-host:5432/x"}) for e in entries) + "\n")
    assert copia.run(_args(tmp_path, executar=False, revert_from_log=other), ENVIRON) == 1
    assert _count(destination, "raw_siconfi.siconfi_rgf", f"portal_slug = '{CITY_X.slug}'") == 3
    assert entries[0]["destino"].endswith(f"/{DESTINATION_DB}")
    assert "postgres:postgres" not in entries[0]["destino"]


def test_controle_preserva_precisao_numerica(databases, tmp_path):
    source, destination = databases
    with source.cursor() as cur:
        cur.execute(
            "INSERT INTO raw_emendas_estaduais.emendas_detalhamento VALUES "
            "('redeplan_rj', 'a.csv', 'i2', 12345678901234567890.123456789), ('redeplan_rj', 'a.csv', 'i3', 100.50)"
        )
    source.commit()

    copia.run(_args(tmp_path, portal=[CITY_X.slug]), ENVIRON)

    with destination.cursor() as cur:
        cur.execute("SELECT identificador, valor::text FROM raw_emendas_estaduais.emendas_detalhamento ORDER BY 1")
        assert cur.fetchall() == [("i1", "5"), ("i2", "12345678901234567890.123456789"), ("i3", "100.50")]


def test_revert_desfaz_a_unidade_quando_o_delete_apaga_menos_que_a_foto(databases, tmp_path):
    _, destination = databases
    log = tmp_path / "copia.jsonl"
    copia.run(_args(tmp_path, portal=[CITY_X.slug]), ENVIRON)
    with destination.cursor() as cur:
        cur.execute(
            "CREATE FUNCTION raw_siconfi.protege_linha_um() RETURNS trigger LANGUAGE plpgsql AS "
            "$$ BEGIN IF OLD.linha = 1 THEN RETURN NULL; END IF; RETURN OLD; END $$"
        )
        cur.execute(
            "CREATE TRIGGER protege BEFORE DELETE ON raw_siconfi.siconfi_rgf "
            "FOR EACH ROW EXECUTE FUNCTION raw_siconfi.protege_linha_um()"
        )
    destination.commit()

    assert copia.run(_args(tmp_path, executar=False, revert_from_log=log), ENVIRON) == 1

    # o DELETE parcial (2 de 3 linhas) foi desfeito: nada da unidade some
    assert _count(destination, "raw_siconfi.siconfi_rgf", f"portal_slug = '{CITY_X.slug}'") == 3


def test_mask_secrets_cobre_valor_com_aspas_e_espaco():
    masked = mask_secrets("senha: \"a b c\" e token='x y' fim")
    assert "a b c" not in masked and "x y" not in masked and masked.endswith("fim")
