"""Migração de `portal_slug`: paridade por tabela, colisão, reexecução, reversão e linhas de `public`."""

import psycopg2
import pytest
import testing.postgresql

from elt.scripts import migrar_slug_portal as migracao

ANTIGO = "cidade_antiga"
NOVO = "cidade-nova"
OUTRO = "outra-cidade"
MAPA = {ANTIGO: NOVO}


@pytest.fixture(scope="module")
def instancia():
    with testing.postgresql.Postgresql() as postgres:
        yield postgres


@pytest.fixture
def conn(instancia):
    connection = psycopg2.connect(instancia.url())
    with connection.cursor() as cur:
        cur.execute(
            """
            DROP SCHEMA IF EXISTS raw_a, raw_b, public_x, analytics, "raw_cidade_antiga" CASCADE;
            CREATE SCHEMA raw_a; CREATE SCHEMA raw_b; CREATE SCHEMA analytics; CREATE SCHEMA "raw_cidade_antiga";
            CREATE TABLE raw_a.despesas (portal_slug text, ano int, valor numeric, chave text);
            CREATE TABLE raw_a.vazia (portal_slug text, valor numeric);
            CREATE TABLE raw_b.coletas (portal_slug text, quantidade double precision, PRIMARY KEY (portal_slug, quantidade));
            CREATE TABLE analytics.mart (portal_slug text, total numeric);
            CREATE TABLE raw_cidade_antiga.legado (portal_slug text, valor numeric);
            CREATE TABLE raw_a.sem_slug (valor numeric);
            INSERT INTO raw_a.despesas VALUES
              ('cidade_antiga', 2021, 10.50, 'cidade_antiga-1'), ('cidade_antiga', 2022, 20.25, 'x'),
              ('outra-cidade', 2021, 99, 'y');
            INSERT INTO raw_b.coletas VALUES ('cidade_antiga', 1.5), ('cidade_antiga', 2.5), ('outra-cidade', 7);
            INSERT INTO analytics.mart VALUES ('cidade_antiga', 5);
            INSERT INTO raw_cidade_antiga.legado VALUES ('cidade_antiga', 1);
            """
        )
    connection.commit()
    yield connection
    connection.close()


def tabelas(conn, exclude=()):
    return migracao.discover_tables(conn, schema_exclusions_for(exclude))


def schema_exclusions_for(extra):
    return migracao.schema_exclusions(MAPA, list(extra))


def test_descobre_tabelas_com_slug_e_exclui_schema_legado(conn):
    nomes = {t.qualified for t in tabelas(conn)}
    assert nomes == {"raw_a.despesas", "raw_a.vazia", "raw_b.coletas", "analytics.mart"}


def test_foto_conta_linhas_e_soma_exata(conn):
    foto = migracao.photo_all(conn, tabelas(conn), ANTIGO)
    assert set(foto) == {"raw_a.despesas", "raw_b.coletas", "analytics.mart"}
    assert foto["raw_a.despesas"]["rows"] == 2
    assert foto["raw_a.despesas"]["sums"]["valor"] == "30.75"
    assert foto["raw_b.coletas"]["sums"]["quantidade"] == "4"


def test_migra_com_paridade_e_preserva_outro_tenant(conn):
    antes = migracao.migrate_slug(conn, tabelas(conn), ANTIGO, NOVO)
    assert migracao.photo_all(conn, tabelas(conn), ANTIGO) == {}
    assert migracao.photo_diff(antes, migracao.photo_all(conn, tabelas(conn), NOVO)) == []
    assert migracao.photo_all(conn, tabelas(conn), OUTRO)["raw_a.despesas"]["rows"] == 1


def test_schema_legado_nao_e_tocado(conn):
    migracao.migrate_slug(conn, tabelas(conn), ANTIGO, NOVO)
    with conn.cursor() as cur:
        cur.execute("SELECT portal_slug FROM raw_cidade_antiga.legado")
        assert cur.fetchall() == [(ANTIGO,)]


def test_colisao_aborta_antes_de_escrever(conn):
    with conn.cursor() as cur:
        cur.execute("INSERT INTO raw_a.despesas VALUES ('cidade-nova', 2021, 1, 'z')")
    conn.commit()
    with pytest.raises(migracao.SlugMigrationError, match="já tem linhas"):
        migracao.migrate_slug(conn, tabelas(conn), ANTIGO, NOVO)
    assert migracao.photo_all(conn, tabelas(conn), ANTIGO)["raw_a.despesas"]["rows"] == 2


def test_falha_na_conferencia_desfaz_o_schema(conn, monkeypatch):
    original = migracao.photo_all

    def foto_errada(c, t, slug):
        foto = original(c, t, slug)
        if slug == NOVO and "raw_a.despesas" in foto:
            foto["raw_a.despesas"]["rows"] += 1
        return foto

    monkeypatch.setattr(migracao, "photo_all", foto_errada)
    with pytest.raises(migracao.SlugMigrationError, match="desfeito"):
        migracao.migrate_slug(conn, tabelas(conn), ANTIGO, NOVO)
    monkeypatch.undo()
    assert migracao.photo_all(conn, tabelas(conn), ANTIGO)["raw_a.despesas"]["rows"] == 2
    # Uma transação por schema: só o schema que falhou volta; o resto fica migrado e o estado vira "misto".
    assert "raw_a.despesas" not in migracao.photo_all(conn, tabelas(conn), NOVO)
    assert migracao.classify_state(conn, tabelas(conn), ANTIGO, NOVO) == "misto"


def test_reexecucao_e_estado_migrado(conn):
    migracao.migrate_slug(conn, tabelas(conn), ANTIGO, NOVO)
    assert migracao.classify_state(conn, tabelas(conn), ANTIGO, NOVO) == "migrado"


def test_ida_volta_e_verificacao_contra_a_foto(conn, tmp_path):
    foto_path = tmp_path / "foto.json"
    antes = migracao.migrate_slug(conn, tabelas(conn), ANTIGO, NOVO)
    migracao.write_snapshot(foto_path, MAPA, {ANTIGO: antes})
    mapa, fotos = migracao.read_snapshot(foto_path)
    assert mapa == MAPA
    assert migracao.verify_against_snapshot(conn, tabelas(conn), mapa, fotos) == {ANTIGO: "migrado"}
    migracao.migrate_slug(conn, tabelas(conn), NOVO, ANTIGO)
    assert migracao.verify_against_snapshot(conn, tabelas(conn), mapa, fotos) == {ANTIGO: "original"}


def test_verificacao_acusa_diferenca(conn):
    snapshot = {ANTIGO: migracao.photo_all(conn, tabelas(conn), ANTIGO)}
    with conn.cursor() as cur:
        cur.execute("UPDATE raw_a.despesas SET valor = 11 WHERE ano = 2021 AND portal_slug = 'cidade_antiga'")
    conn.commit()
    with pytest.raises(migracao.SlugMigrationError, match="soma diferente"):
        migracao.verify_against_snapshot(conn, tabelas(conn), MAPA, snapshot)


def test_varredura_de_texto_acha_chave_com_o_slug(conn):
    achados = migracao.scan_text_mentions(conn, tabelas(conn), ANTIGO)
    assert {"table": "raw_a.despesas", "column": "chave", "rows": 1} in achados


def test_tabelas_de_public_migram_com_contagem_por_municipio(conn):
    with conn.cursor() as cur:
        cur.execute(
            """
            CREATE SCHEMA IF NOT EXISTS public;
            CREATE TABLE public.newsletter_subscribers (id serial PRIMARY KEY, portal_slug text, email text);
            CREATE TABLE public.push_subscriptions (id serial PRIMARY KEY, portal_slug text, endpoint text UNIQUE);
            CREATE TABLE public.feedback_reports (id serial PRIMARY KEY, portal_slug text, mensagem text);
            INSERT INTO public.newsletter_subscribers (portal_slug, email) VALUES
              ('cidade_antiga','a@x'),('cidade_antiga','b@x'),('outra-cidade','c@x');
            INSERT INTO public.push_subscriptions (portal_slug, endpoint) VALUES ('cidade_antiga','e1');
            INSERT INTO public.feedback_reports (portal_slug, mensagem) VALUES ('cidade_antiga','m'),('outra-cidade','n');
            """
        )
    conn.commit()
    try:
        migracao.migrate_slug(conn, tabelas(conn), ANTIGO, NOVO)
        with conn.cursor() as cur:
            contagens = {}
            for tabela in ("newsletter_subscribers", "push_subscriptions", "feedback_reports"):
                cur.execute(f"SELECT portal_slug, count(*) FROM public.{tabela} GROUP BY 1 ORDER BY 1")
                contagens[tabela] = dict(cur.fetchall())
        assert contagens["newsletter_subscribers"] == {NOVO: 2, OUTRO: 1}
        assert contagens["push_subscriptions"] == {NOVO: 1}
        assert contagens["feedback_reports"] == {NOVO: 1, OUTRO: 1}
    finally:
        with conn.cursor() as cur:
            cur.execute("DROP TABLE public.newsletter_subscribers, public.push_subscriptions, public.feedback_reports")
        conn.commit()


def test_mapa_do_cadastro_usa_so_apelidos_presentes_no_banco(tmp_path):
    (tmp_path / "a.yml").write_text(f"slug: {NOVO}\nslugs_legados:\n  - {ANTIGO}\n  - apelido-sem-linhas\n")
    assert migracao.map_from_portals({ANTIGO, OUTRO}, tmp_path) == MAPA


def test_mapa_invalido_e_reversao():
    with pytest.raises(migracao.SlugMigrationError):
        migracao.validate_map({"a": "b", "b": "c"})
    with pytest.raises(migracao.SlugMigrationError):
        migracao.validate_map({})
    assert migracao.reverse_map(MAPA) == {NOVO: ANTIGO}


def test_recusa_banco_remoto(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "postgresql://u:p@db.exemplo.com:5432/x")
    args = migracao.build_parser().parse_args(["--map", "x.csv", "--dry-run"])
    with pytest.raises(Exception, match="só roda no banco local"):
        migracao.run(args)


def test_varredura_de_texto_nao_trata_sublinhado_como_curinga(conn):
    with conn.cursor() as cur:
        cur.execute("INSERT INTO raw_a.despesas VALUES ('x', 2021, 1, 'cidade-antiga-2')")
    conn.commit()
    achados = migracao.scan_text_mentions(conn, tabelas(conn), ANTIGO)
    assert {"table": "raw_a.despesas", "column": "chave", "rows": 1} in achados
