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


def migrar(conn, de=ANTIGO, para=NOVO):
    """Migra e devolve a foto do slug antigo de antes (a que o novo deve ter depois)."""
    antes = migracao.photo_all(conn, tabelas(conn), de)
    migracao.move_slug(conn, tabelas(conn), de, para, antes)
    return antes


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
    antes = migrar(conn)
    assert migracao.photo_all(conn, tabelas(conn), ANTIGO) == {}
    assert migracao.photo_diff(antes, migracao.photo_all(conn, tabelas(conn), NOVO)) == []
    assert migracao.photo_all(conn, tabelas(conn), OUTRO)["raw_a.despesas"]["rows"] == 1


def test_schema_legado_nao_e_tocado(conn):
    migrar(conn)
    with conn.cursor() as cur:
        cur.execute("SELECT portal_slug FROM raw_cidade_antiga.legado")
        assert cur.fetchall() == [(ANTIGO,)]


def test_colisao_aborta_antes_de_escrever(conn, instancia, monkeypatch, tmp_path):
    with conn.cursor() as cur:
        cur.execute("INSERT INTO raw_a.despesas VALUES ('cidade-nova', 2021, 1, 'z')")
    conn.commit()
    rc = executar(monkeypatch, instancia, "--map", mapa_csv(tmp_path), "--snapshot-out", tmp_path / "f.json")
    assert rc == 1
    assert not (tmp_path / "f.json").exists()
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
        migrar(conn)
    monkeypatch.undo()
    assert migracao.photo_all(conn, tabelas(conn), ANTIGO)["raw_a.despesas"]["rows"] == 2
    # Uma transação por schema: só o schema que falhou volta; o resto fica migrado e o estado vira "misto".
    assert "raw_a.despesas" not in migracao.photo_all(conn, tabelas(conn), NOVO)
    assert "raw_a.despesas" in migracao.photo_all(conn, tabelas(conn), ANTIGO)


def test_reexecucao_e_no_op(conn):
    antes = migrar(conn)
    assert migracao.move_slug(conn, tabelas(conn), ANTIGO, NOVO, antes) == []


def test_ida_volta_e_verificacao_contra_a_foto(conn, tmp_path):
    foto_path = tmp_path / "foto.json"
    antes = migrar(conn)
    migracao.write_snapshot(foto_path, MAPA, {ANTIGO: antes})
    snapshot = migracao.read_snapshot(foto_path)
    mapa, fotos = snapshot.mapping, snapshot.photos
    assert mapa == MAPA
    assert not foto_path.with_name("foto.json.tmp").exists()
    assert migracao.verify_against_snapshot(conn, tabelas(conn), mapa, fotos) == {ANTIGO: "migrado"}
    migracao.move_slug(conn, tabelas(conn), ANTIGO, NOVO, fotos[ANTIGO], reverse=True)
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
        migrar(conn)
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


def test_varredura_de_texto_nao_trata_sublinhado_como_curinga(conn):
    with conn.cursor() as cur:
        cur.execute("INSERT INTO raw_a.despesas VALUES ('x', 2021, 1, 'cidade-antiga-2')")
    conn.commit()
    achados = migracao.scan_text_mentions(conn, tabelas(conn), ANTIGO)
    assert {"table": "raw_a.despesas", "column": "chave", "rows": 1} in achados


def mapa_csv(tmp_path):
    caminho = tmp_path / "mapa.csv"
    caminho.write_text(f"de,para\n{ANTIGO},{NOVO}\n")
    return caminho


def executar(monkeypatch, instancia, *argumentos):
    monkeypatch.setenv("DATABASE_URL", instancia.url())
    return migracao.main_with([*map(str, argumentos)])


@pytest.fixture
def gatilho_de_falha(conn):
    """Faz o UPDATE em raw_b.coletas falhar: o 3º schema da migração aborta depois de analytics e raw_a."""
    with conn.cursor() as cur:
        cur.execute(
            """
            CREATE FUNCTION raw_b.falha() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'falha simulada'; END $$;
            CREATE TRIGGER falha_no_update BEFORE UPDATE ON raw_b.coletas FOR EACH ROW EXECUTE FUNCTION raw_b.falha();
            """
        )
    conn.commit()

    def remover():
        with conn.cursor() as cur:
            cur.execute("DROP TRIGGER falha_no_update ON raw_b.coletas")
        conn.commit()

    return remover


def test_falha_no_meio_grava_a_foto_antes_e_a_reversao_volta_ao_original(
    conn, instancia, monkeypatch, tmp_path, gatilho_de_falha
):
    foto = tmp_path / "foto.json"
    original = migracao.photo_all(conn, tabelas(conn), ANTIGO)

    rc = executar(monkeypatch, instancia, "--map", mapa_csv(tmp_path), "--snapshot-out", foto)

    assert rc == 1
    assert foto.exists(), "a foto precisa existir antes do primeiro UPDATE"
    # Misto: analytics e raw_a já migraram, raw_b voltou atrás.
    assert "raw_a.despesas" not in migracao.photo_all(conn, tabelas(conn), ANTIGO)
    assert "raw_b.coletas" in migracao.photo_all(conn, tabelas(conn), ANTIGO)
    snapshot = migracao.read_snapshot(foto)
    mapa, fotos = snapshot.mapping, snapshot.photos
    with pytest.raises(migracao.SlugMigrationError, match="estado misto"):
        migracao.verify_against_snapshot(conn, tabelas(conn), mapa, fotos)

    gatilho_de_falha()
    assert executar(monkeypatch, instancia, "--from-snapshot", foto, "--reverse") == 0
    assert migracao.photo_all(conn, tabelas(conn), ANTIGO) == original
    assert executar(monkeypatch, instancia, "--from-snapshot", foto, "--verify") == 0


def test_falha_no_meio_e_retomada_ate_concluir(conn, instancia, monkeypatch, tmp_path, gatilho_de_falha):
    foto = tmp_path / "foto.json"
    antes = migracao.photo_all(conn, tabelas(conn), ANTIGO)

    assert executar(monkeypatch, instancia, "--map", mapa_csv(tmp_path), "--snapshot-out", foto) == 1
    gatilho_de_falha()
    assert executar(monkeypatch, instancia, "--from-snapshot", foto) == 0

    assert migracao.photo_all(conn, tabelas(conn), ANTIGO) == {}
    assert migracao.photo_diff(antes, migracao.photo_all(conn, tabelas(conn), NOVO)) == []
    assert executar(monkeypatch, instancia, "--from-snapshot", foto, "--verify") == 0


def test_migracao_exige_foto_e_nao_sobrescreve_foto_existente(conn, instancia, monkeypatch, tmp_path):
    assert executar(monkeypatch, instancia, "--map", mapa_csv(tmp_path)) == 1
    foto = tmp_path / "foto.json"
    foto.write_text("{}")
    assert executar(monkeypatch, instancia, "--map", mapa_csv(tmp_path), "--snapshot-out", foto) == 1
    assert foto.read_text() == "{}"
    assert migracao.photo_all(conn, tabelas(conn), ANTIGO)["raw_a.despesas"]["rows"] == 2


def test_reverse_com_from_portais_erra_em_vez_de_dizer_que_nao_ha_o_que_migrar(instancia, monkeypatch):
    assert executar(monkeypatch, instancia, "--from-portais", "--reverse") == 1


def test_main_recusa_banco_remoto_com_erro_e_codigo_diferente_de_zero(monkeypatch, capsys):
    monkeypatch.setenv("DATABASE_URL", "postgresql://u:p@servidor-remoto.invalid:5432/x")
    assert migracao.main_with(["--map", "x.csv", "--dry-run"]) == 1
    assert "ERRO:" in capsys.readouterr().err


def test_preflight_nao_escreve_nada_quando_um_schema_diverge(conn, instancia, monkeypatch, tmp_path):
    foto = tmp_path / "foto.json"
    migracao.write_snapshot(foto, MAPA, {ANTIGO: migracao.photo_all(conn, tabelas(conn), ANTIGO)})
    with conn.cursor() as cur:
        cur.execute("UPDATE raw_b.coletas SET quantidade = quantidade + 10 WHERE portal_slug = 'cidade_antiga'")
    conn.commit()

    assert executar(monkeypatch, instancia, "--from-snapshot", foto) == 1

    # analytics e raw_a vêm antes de raw_b e bateriam com a foto, mas nada foi escrito neles.
    assert migracao.photo_all(conn, tabelas(conn), NOVO) == {}


def test_foto_guarda_os_schemas_excluidos_e_comandos_seguintes_precisam_ser_coerentes(
    conn, instancia, monkeypatch, tmp_path
):
    foto = tmp_path / "foto.json"
    mapa = mapa_csv(tmp_path)
    assert executar(monkeypatch, instancia, "--map", mapa, "--snapshot-out", foto, "--exclude-schema", "analytics") == 0
    assert migracao.read_snapshot(foto).exclude_schemas == ("analytics",)
    assert "analytics.mart" in migracao.photo_all(conn, tabelas(conn), ANTIGO)

    assert executar(monkeypatch, instancia, "--from-snapshot", foto, "--verify") == 0
    assert executar(monkeypatch, instancia, "--from-snapshot", foto, "--verify", "--exclude-schema", "analytics") == 0
    assert executar(monkeypatch, instancia, "--from-snapshot", foto, "--verify", "--exclude-schema", "raw_a") == 1


@pytest.fixture
def tabelas_public(conn):
    with conn.cursor() as cur:
        cur.execute(
            """
            DROP TABLE IF EXISTS public.newsletter_subscribers, public.push_subscriptions, public.feedback_reports;
            CREATE TABLE public.newsletter_subscribers (id serial PRIMARY KEY, portal_slug text, email text);
            CREATE TABLE public.push_subscriptions (id serial PRIMARY KEY, portal_slug text, endpoint text UNIQUE);
            CREATE TABLE public.feedback_reports (id serial PRIMARY KEY, portal_slug text, mensagem text);
            INSERT INTO public.newsletter_subscribers (portal_slug, email) VALUES
              ('cidade_antiga','a@x'),('cidade_antiga','b@x'),('outra-cidade','c@x');
            INSERT INTO public.push_subscriptions (portal_slug, endpoint) VALUES ('cidade_antiga','e1');
            """
        )
    conn.commit()
    yield
    with conn.cursor() as cur:
        cur.execute("DROP TABLE public.newsletter_subscribers, public.push_subscriptions, public.feedback_reports")
    conn.commit()


@pytest.mark.usefixtures("tabelas_public")
def test_rollback_depois_do_deploy_aceita_linhas_novas_em_public_so_com_a_flag(conn, instancia, monkeypatch, tmp_path):
    foto = tmp_path / "foto.json"
    assert executar(monkeypatch, instancia, "--map", mapa_csv(tmp_path), "--snapshot-out", foto) == 0
    with conn.cursor() as cur:
        # Depois do deploy: inscritos e feedback chegam já com o slug novo (feedback_reports estava vazia na foto).
        cur.execute("INSERT INTO public.newsletter_subscribers (portal_slug, email) VALUES ('cidade-nova','novo@x')")
        cur.execute("INSERT INTO public.push_subscriptions (portal_slug, endpoint) VALUES ('cidade-nova','e2')")
        cur.execute("INSERT INTO public.feedback_reports (portal_slug, mensagem) VALUES ('cidade-nova','oi')")
    conn.commit()

    # Sem a flag o crescimento é divergência: recusa e não escreve nada (pré-voo).
    assert executar(monkeypatch, instancia, "--from-snapshot", foto, "--reverse") == 1
    assert migracao.photo_all(conn, tabelas(conn), ANTIGO) == {}
    assert executar(monkeypatch, instancia, "--from-snapshot", foto, "--verify") == 1

    assert executar(monkeypatch, instancia, "--from-snapshot", foto, "--reverse", "--allow-growth-public") == 0
    assert executar(monkeypatch, instancia, "--from-snapshot", foto, "--verify", "--allow-growth-public") == 0

    with conn.cursor() as cur:
        cur.execute("SELECT portal_slug, email FROM public.newsletter_subscribers ORDER BY id")
        assert cur.fetchall() == [
            (ANTIGO, "a@x"),
            (ANTIGO, "b@x"),
            (OUTRO, "c@x"),
            (ANTIGO, "novo@x"),
        ]
        cur.execute("SELECT portal_slug, endpoint FROM public.push_subscriptions ORDER BY id")
        assert cur.fetchall() == [(ANTIGO, "e1"), (ANTIGO, "e2")]
        cur.execute("SELECT portal_slug, mensagem FROM public.feedback_reports")
        assert cur.fetchall() == [(ANTIGO, "oi")]
    # Os demais schemas voltaram igual à foto.
    assert migracao.photo_all(conn, tabelas(conn), NOVO) == {}


def test_duas_execucoes_de_escrita_ao_mesmo_tempo_nao_sao_permitidas(instancia, monkeypatch, tmp_path):
    outra = psycopg2.connect(instancia.url())
    try:
        with outra.cursor() as cur:
            cur.execute("SELECT pg_advisory_lock(%s)", (migracao.ADVISORY_LOCK_KEY,))
        foto = tmp_path / "foto.json"
        assert executar(monkeypatch, instancia, "--map", mapa_csv(tmp_path), "--snapshot-out", foto) == 1
        assert not foto.exists()
    finally:
        outra.close()


@pytest.fixture
def public_sem_linhas_da_cidade(conn):
    """`public` existe, mas a cidade não tem nenhuma linha nele na hora da foto (só outro município)."""
    with conn.cursor() as cur:
        cur.execute(
            """
            DROP TABLE IF EXISTS public.newsletter_subscribers;
            CREATE TABLE public.newsletter_subscribers (id serial PRIMARY KEY, portal_slug text, email text);
            INSERT INTO public.newsletter_subscribers (portal_slug, email) VALUES ('outra-cidade','c@x');
            """
        )
    conn.commit()
    yield
    with conn.cursor() as cur:
        cur.execute("DROP TABLE public.newsletter_subscribers")
    conn.commit()


@pytest.mark.usefixtures("public_sem_linhas_da_cidade")
def test_rollback_planeja_public_mesmo_ausente_da_foto(conn, instancia, monkeypatch, tmp_path):
    foto = tmp_path / "foto.json"
    assert executar(monkeypatch, instancia, "--map", mapa_csv(tmp_path), "--snapshot-out", foto) == 0
    assert not any(name.startswith("public.") for name in migracao.read_snapshot(foto).photos[ANTIGO])
    with conn.cursor() as cur:
        cur.execute("INSERT INTO public.newsletter_subscribers (portal_slug, email) VALUES ('cidade-nova','novo@x')")
    conn.commit()

    assert executar(monkeypatch, instancia, "--from-snapshot", foto, "--reverse", "--allow-growth-public") == 0

    with conn.cursor() as cur:
        cur.execute("SELECT portal_slug, email FROM public.newsletter_subscribers ORDER BY id")
        assert cur.fetchall() == [(OUTRO, "c@x"), (ANTIGO, "novo@x")]
    assert migracao.photo_all(conn, tabelas(conn), NOVO) == {}
    assert executar(monkeypatch, instancia, "--from-snapshot", foto, "--verify", "--allow-growth-public") == 0


@pytest.mark.usefixtures("public_sem_linhas_da_cidade")
def test_verify_acusa_public_com_os_dois_slugs_mesmo_ausente_da_foto(conn, instancia, monkeypatch, tmp_path):
    foto = tmp_path / "foto.json"
    assert executar(monkeypatch, instancia, "--map", mapa_csv(tmp_path), "--snapshot-out", foto) == 0
    with conn.cursor() as cur:
        cur.execute("INSERT INTO public.newsletter_subscribers (portal_slug, email) VALUES ('cidade-nova','n@x')")
        cur.execute("INSERT INTO public.newsletter_subscribers (portal_slug, email) VALUES ('cidade_antiga','a@x')")
    conn.commit()

    assert executar(monkeypatch, instancia, "--from-snapshot", foto, "--verify", "--allow-growth-public") == 1


def test_escrita_recusa_pooler_e_leitura_nao(monkeypatch, tmp_path, capsys):
    monkeypatch.setenv("DATABASE_URL", "postgresql://u:p@localhost:6543/x")
    assert migracao.main_with(["--map", str(mapa_csv(tmp_path)), "--snapshot-out", str(tmp_path / "f.json")]) == 1
    assert "pooler" in capsys.readouterr().err
    assert migracao.looks_like_pooler("postgresql://u:p@aws-0-regiao.pooler.invalid:5432/x")
    assert not migracao.looks_like_pooler("postgresql://u:p@localhost:5432/x")


def test_falha_do_banco_durante_a_escrita_tambem_mostra_como_recuperar(
    instancia, monkeypatch, tmp_path, gatilho_de_falha, capsys
):
    assert executar(monkeypatch, instancia, "--map", mapa_csv(tmp_path), "--snapshot-out", tmp_path / "f.json") == 1
    assert "INTERROMPIDO" in capsys.readouterr().err
    gatilho_de_falha()
