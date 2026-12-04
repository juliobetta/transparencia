import json
from datetime import date
from pathlib import Path

import pytest
from sqlalchemy import text

from elt.scripts import relatorio_qualidade_onda as rq


def _summary(slug="alfa-zz", **overrides):
    base = {
        "portal_slug": slug,
        "cod_ibge": 9900011,
        "cod_ibge_orfao_ou_repetido": False,
        "periodos_pessoal_total": 6,
        "periodos_divida_total": 6,
        "periodos_pessoal_a_conferir": 0,
        "periodos_divida_a_conferir": 0,
        "series_pessoal_curtas": 0,
        "fontes_ausentes": [],
        "rgf_presente": True,
        "rgf_carregado_e_vencido": False,
        "tce_estadual_sem_registros": False,
        "siops_presente": True,
        "siope_presente": False,
        "siops_periodos_com_divergencia_entre_vias": 0,
    }
    return {**base, **overrides}


def _period(slug="alfa-zz", periodo=1):
    return {
        "portal_slug": slug,
        "dominio": "pessoal",
        "ano": 2024,
        "periodicidade": "semestre",
        "periodo": periodo,
        "motivo": "salto brusco",
    }


def test_serie_curta_e_divergencia_entre_vias_do_siops_entram_na_regua_e_a_excecao_libera_so_o_siops():
    resumo = _summary(series_pessoal_curtas=1, siops_periodos_com_divergencia_entre_vias=2)
    so_divergencia = _summary(siops_periodos_com_divergencia_entre_vias=2)
    excecao = {"alfa-zz": "nota de divergência exibida na tela"}

    bloqueada = rq.evaluate_city(resumo, [], {}, {})

    assert bloqueada.verdict == "carregada_nao_publicada"
    assert any("série curta" in r for r in bloqueada.reasons) and any("vias do SIOPS" in r for r in bloqueada.reasons)
    assert rq.evaluate_city(resumo, [], {}, excecao).verdict == "carregada_nao_publicada"
    assert rq.evaluate_city(so_divergencia, [], {}, excecao).verdict == "publica_por_excecao"


def test_cidade_com_rgf_siops_e_nada_marcado_publica():
    verdict = rq.evaluate_city(_summary(), [], {}, {})
    assert verdict.verdict == "publica" and verdict.reasons == ()


@pytest.mark.parametrize(
    ("campo", "trecho"),
    [("rgf_presente", "RGF"), ("siops_presente", "SIOPS"), ("cod_ibge_orfao_ou_repetido", "cod_ibge")],
)
def test_faltando_piso_ou_cadastro_a_cidade_fica_carregada_e_nao_publicada(campo, trecho):
    valor = campo == "cod_ibge_orfao_ou_repetido"
    verdict = rq.evaluate_city(_summary(**{campo: valor if valor else False}), [], {}, {})
    assert verdict.verdict == "carregada_nao_publicada"
    assert any(trecho in reason for reason in verdict.reasons)


def test_periodo_marcado_sem_classificacao_ou_indeterminado_nao_passa_e_classificado_passa():
    periodo = _period()
    chave = rq.period_key(periodo)
    assert rq.evaluate_city(_summary(), [periodo], {}, {}).verdict == "carregada_nao_publicada"
    assert rq.evaluate_city(_summary(), [periodo], {chave: "indeterminado"}, {}).verdict == "carregada_nao_publicada"
    for classificacao in ("erro_da_fonte", "variacao_real"):
        assert rq.evaluate_city(_summary(), [periodo], {chave: classificacao}, {}).verdict == "publica"


def test_classificacao_de_outra_cidade_nao_vale_para_esta():
    outra = _period(slug="beta-zz")
    verdict = rq.evaluate_city(_summary("alfa-zz"), [_period("alfa-zz")], {rq.period_key(outra): "erro_da_fonte"}, {})
    assert verdict.verdict == "carregada_nao_publicada"


def test_excecao_registrada_publica_mantendo_os_motivos():
    verdict = rq.evaluate_city(
        _summary(siops_periodos_com_divergencia_entre_vias=1), [], {}, {"alfa-zz": "decisão do Julio"}
    )
    assert verdict.verdict == "publica_por_excecao" and verdict.reasons


def test_le_classificacoes_e_recusa_valor_fora_do_conjunto(tmp_path: Path):
    cabecalho = "portal_slug,dominio,ano,periodicidade,periodo,classificacao,nota\n"
    bom = tmp_path / "bom.csv"
    bom.write_text(cabecalho + "alfa-zz,pessoal,2024,semestre,1,erro_da_fonte,\n", encoding="utf-8")
    ruim = tmp_path / "ruim.csv"
    ruim.write_text(cabecalho + "alfa-zz,pessoal,2024,semestre,1,talvez,\n", encoding="utf-8")

    assert rq.read_classifications(bom) == {rq.period_key(_period()): "erro_da_fonte"}
    with pytest.raises(ValueError, match="talvez"):
        rq.read_classifications(ruim)
    assert rq.read_classifications(None) == {}


def test_latest_attempts_pega_a_ultima_por_cidade_e_fonte_so_da_onda(tmp_path: Path):
    log = tmp_path / "rodada.jsonl"
    linhas = [
        {"portal_slug": "alfa-zz", "source": "siops", "status": "failed"},
        {"portal_slug": "alfa-zz", "source": "siops", "status": "ok", "rows": 5, "duration_seconds": 2.4},
        {"portal_slug": "fora-zz", "source": "siops", "status": "ok"},
    ]
    log.write_text("\n".join(json.dumps(linha) for linha in linhas), encoding="utf-8")

    resultado = rq.latest_attempts(log, {"alfa-zz"})

    assert set(resultado) == {("alfa-zz", "siops")} and resultado[("alfa-zz", "siops")]["status"] == "ok"
    assert rq.latest_attempts(tmp_path / "nao-existe.jsonl", {"alfa-zz"}) == {}


def test_latest_attempts_ignora_linha_truncada_do_log(tmp_path: Path):
    log = tmp_path / "rodada.jsonl"
    log.write_text(
        json.dumps({"portal_slug": "alfa-zz", "source": "siops", "status": "ok"})
        + '\n{"portal_slug": "alfa-zz", "sour',
        encoding="utf-8",
    )

    assert set(rq.latest_attempts(log, {"alfa-zz"})) == {("alfa-zz", "siops")}


def test_main_sem_database_url_imprime_erro_e_sai_com_1_sem_traceback(monkeypatch, capsys):
    monkeypatch.delenv("DATABASE_URL", raising=False)

    assert rq.main(["--onda", "x", "--portais", "alfa-zz"]) == 1
    assert "erro:" in capsys.readouterr().err


def test_sql_do_painel_roda_no_banco_de_teste_e_devolve_uma_linha_por_cidade(conn):
    slugs = [r[0] for r in conn.execute(text("select portal_slug from analytics.dim_portais order by 1 limit 2"))]

    resumo = rq.query_rows(conn, "painel_por_cidade.sql", slugs)
    periodos = rq.query_rows(conn, "periodos_a_conferir.sql", slugs)

    assert [r["portal_slug"] for r in resumo] == slugs
    assert all(r["rgf_presente"] is False and r["siops_presente"] is False for r in resumo)
    assert all(r["siops_periodos_com_divergencia_entre_vias"] == 0 for r in resumo)
    assert periodos == []
    assert rq.query_rows(conn, "painel_por_cidade.sql", [])  # vazio = todas as cidades


def test_relatorio_traz_tabela_veredito_periodos_rodada_e_limitacoes():
    periodo = _period()
    texto = rq.render_report(
        "onda de teste",
        [_summary("alfa-zz"), _summary("beta-zz", siops_presente=False, periodos_pessoal_a_conferir=1)],
        [periodo, _period("beta-zz")],
        {rq.period_key(periodo): "variacao_real"},
        {},
        {("alfa-zz", "siops"): {"status": "ok", "rows": 5, "duration_seconds": 2.4}},
        date(2026, 1, 2),
    )

    assert texto.startswith("# Qualidade da onda onda de teste")
    assert "| alfa-zz | sim | sim | não | 0 | 0 | - | publica |" in texto
    assert "**beta-zz**: carregada_nao_publicada (SIOPS ausente, vazio ou fora do prazo; 1 período(s)" in texto
    assert "variacao_real" in texto and "sem_classificacao" in texto
    assert "ok (5 linhas, 2 s)" in texto
    assert "Limitações aceitas" in texto and "falso negativo" in texto


def test_relatorio_mostra_a_nota_junto_da_classificacao(tmp_path: Path):
    periodo = _period()
    arquivo = tmp_path / "c.csv"
    arquivo.write_text(
        "portal_slug,dominio,ano,periodicidade,periodo,classificacao,nota\n"
        "alfa-zz,pessoal,2024,semestre,1,variacao_real,diferença de base de cálculo do limite\n",
        encoding="utf-8",
    )

    texto = rq.render_report(
        "x",
        [_summary()],
        [periodo],
        rq.read_classifications(arquivo),
        {},
        {},
        date(2026, 1, 2),
        rq.read_classification_notes(arquivo),
    )

    assert "| variacao_real | salto brusco | diferença de base de cálculo do limite |" in texto
    assert "nota da classificação" in texto


def test_relatorio_sem_periodos_nem_rodada_diz_isso():
    texto = rq.render_report("x", [_summary()], [], {}, {}, {}, date(2026, 1, 2))
    assert "Nenhum período marcado." in texto and "Sem registro da rodada" in texto


def test_periodo_antigo_nao_bloqueia_e_recente_bloqueia():
    antigo = {**_period(), "periodo_recente": False}
    recente = {**_period(periodo=2), "periodo_recente": True}

    assert rq.evaluate_city(_summary(), [antigo], {}, {}).verdict == "publica"
    assert rq.evaluate_city(_summary(), [antigo, recente], {}, {}).verdict == "carregada_nao_publicada"
    assert (
        rq.evaluate_city(_summary(), [antigo, recente], {rq.period_key(recente): "erro_da_fonte"}, {}).verdict
        == "publica"
    )


def test_indeterminado_em_ano_antigo_nao_bloqueia_e_fica_na_lista_de_ocultos():
    antigo = {**_period(), "periodo_recente": False}
    classificacoes = {rq.period_key(antigo): "indeterminado"}

    assert rq.evaluate_city(_summary(), [antigo], classificacoes, {}).verdict == "publica"
    assert rq.hidden_periods([antigo]) == [antigo]
    # A tela oculta todo período antigo marcado, qualquer classificação; recente nunca é oculto.
    assert rq.hidden_periods([antigo]) == [antigo]
    assert rq.hidden_periods([{**antigo, "periodo": 9}]) == [{**antigo, "periodo": 9}]
    assert rq.hidden_periods([{**antigo, "periodo_recente": True}]) == []


def test_siops_antigo_nao_bloqueia_mas_o_recente_so_passa_com_excecao():
    so_antigo = _summary(siops_periodos_com_divergencia_entre_vias=0, siops_periodos_antigos_com_divergencia=2)
    recente = _summary(siops_periodos_com_divergencia_entre_vias=1, siops_periodos_antigos_com_divergencia=2)

    assert rq.evaluate_city(so_antigo, [], {}, {}).verdict == "publica"
    assert rq.evaluate_city(recente, [], {}, {}).verdict == "carregada_nao_publicada"
    assert rq.evaluate_city(recente, [], {}, {"alfa-zz": "nota exibida"}).verdict == "publica_por_excecao"


def test_rgf_fora_do_prazo_segue_bloqueando_mesmo_sem_periodo_marcado():
    # Cidade cujo último RGF já saiu do prazo (ex.: sem o ano de referência esperado) continua carregada e não publicada.
    verdict = rq.evaluate_city(_summary(rgf_presente=False), [], {}, {})
    assert verdict.verdict == "carregada_nao_publicada" and any("RGF" in r for r in verdict.reasons)


def test_relatorio_lista_periodos_ocultos_por_ano_anterior_inclusive_siops():
    antigo = {**_period(), "periodo_recente": False}
    siops_antigo = {
        "portal_slug": "alfa-zz",
        "ano": 2022,
        "via_consulta_por_ano": 20,
        "via_tabnet": 40,
        "diferenca_pontos": 20,
        "periodo_recente": False,
    }

    texto = rq.render_report("onda-teste", [_summary()], [antigo], {}, {}, {}, date(2026, 11, 28), None, [siops_antigo])

    assert "## Períodos ocultos por ano anterior" in texto
    assert "| alfa-zz | RGF pessoal | 2024 |" in texto
    assert "| alfa-zz | SIOPS 3.1 | 2022 |" in texto
    assert "carregada_nao_publicada" not in texto


def test_sql_de_divergencia_do_siops_roda_no_banco_de_teste(conn):
    assert rq.query_rows(conn, "siops_divergencias_por_ano.sql", []) == []


def test_relatorio_ordena_ocultos_por_classificacao():
    a, b, c = ({**_period(periodo=n), "periodo_recente": False} for n in (1, 2, 3))
    classificacoes = {rq.period_key(a): "variacao_real", rq.period_key(b): "erro_da_fonte"}

    texto = rq.render_report("onda-teste", [_summary()], [a, b, c], classificacoes, {}, {}, date(2026, 11, 28))

    ocultos = texto.split("## Períodos ocultos por ano anterior")[1]
    assert ocultos.index("semestre 3") < ocultos.index("semestre 2") < ocultos.index("semestre 1")


def test_excecao_do_siops_nao_libera_periodo_marcado_sem_classificacao():
    divergente = _summary(siops_periodos_com_divergencia_entre_vias=1, periodos_pessoal_a_conferir=1)
    pendente = {**_period(), "periodo_recente": True}

    verdict = rq.evaluate_city(divergente, [pendente], {}, {"alfa-zz": "nota exibida"})

    assert verdict.verdict == "carregada_nao_publicada"


def test_rgf_fora_do_prazo_com_outras_fontes_fiscais_no_prazo_publica_por_lacuna_de_fonte():
    resumo = _summary(rgf_presente=False, rgf_carregado_e_vencido=True, outras_fontes_fiscais_no_prazo=2)

    verdict = rq.evaluate_city(resumo, [], {}, {})

    assert verdict.verdict == "publica_por_lacuna_de_fonte"
    assert any("RGF fora do prazo na fonte" in reason for reason in verdict.reasons)


def test_rgf_fora_do_prazo_sem_siops_no_prazo_segue_bloqueando():
    resumo = _summary(
        rgf_presente=False, rgf_carregado_e_vencido=True, siops_presente=False, outras_fontes_fiscais_no_prazo=2
    )

    assert rq.evaluate_city(resumo, [], {}, {}).verdict == "carregada_nao_publicada"


def test_cidade_sem_rgf_algum_nao_publica_por_lacuna_de_fonte_mesmo_com_outras_fontes():
    # Sem RGF carregado não nasce o aviso rgf_ausente: publicar deixaria a tela vazia e sem explicação.
    resumo = _summary(
        rgf_presente=False,
        rgf_carregado_e_vencido=False,
        periodos_pessoal_total=0,
        periodos_divida_total=0,
        outras_fontes_fiscais_no_prazo=2,
    )

    verdict = rq.evaluate_city(resumo, [], {}, {})

    assert verdict.verdict == "carregada_nao_publicada" and any("RGF" in r for r in verdict.reasons)


def test_rgf_em_dia_mas_vazio_continua_bloqueada():
    # RGF no prazo, mas sem períodos de dívida: rgf_presente é falso e não há RGF vencido para explicar.
    resumo = _summary(
        rgf_presente=False, rgf_carregado_e_vencido=False, periodos_divida_total=0, outras_fontes_fiscais_no_prazo=2
    )

    assert rq.evaluate_city(resumo, [], {}, {}).verdict == "carregada_nao_publicada"


def test_rgf_vencido_sem_outra_fonte_fiscal_no_prazo_segue_bloqueando():
    resumo = _summary(rgf_presente=False, rgf_carregado_e_vencido=True, outras_fontes_fiscais_no_prazo=0)

    assert rq.evaluate_city(resumo, [], {}, {}).verdict == "carregada_nao_publicada"


def test_lacuna_de_fonte_com_excecao_do_siops_publica_por_excecao_e_mantem_os_dois_motivos():
    resumo = _summary(
        rgf_presente=False,
        rgf_carregado_e_vencido=True,
        outras_fontes_fiscais_no_prazo=1,
        siops_periodos_com_divergencia_entre_vias=1,
    )

    verdict = rq.evaluate_city(resumo, [], {}, {"alfa-zz": "nota exibida"})

    assert verdict.verdict == "publica_por_excecao"
    assert any("RGF fora do prazo na fonte" in r for r in verdict.reasons)
    assert any("vias do SIOPS" in r for r in verdict.reasons)


def test_excecao_do_siops_nao_cobre_o_rgf_ausente_sem_explicacao():
    resumo = _summary(rgf_presente=False, siops_periodos_com_divergencia_entre_vias=1)

    assert rq.evaluate_city(resumo, [], {}, {"alfa-zz": "nota exibida"}).verdict == "carregada_nao_publicada"


def test_painel_conta_so_msc_e_siope_no_prazo_com_linhas_como_outras_fontes_fiscais(conn):
    # A view real continua sob outro nome (as views que dependem dela seguem apontando para ela); o painel enxerga a fixture.
    conn.execute(text("alter view analytics.fct_coletas_por_fonte rename to fct_coletas_por_fonte_real"))
    slugs = [r[0] for r in conn.execute(text("select portal_slug from analytics.dim_portais order by 1 limit 4"))]
    assert len(slugs) == 4
    msc_ok, so_tce, siope_e_msc, msc_sem_linhas = slugs
    fixture = [
        (msc_ok, "siconfi_msc", 10, True),
        (so_tce, "tce_estadual", 10, True),
        (siope_e_msc, "siope", 10, True),
        (siope_e_msc, "siconfi_msc", 10, True),
        (siope_e_msc, "siops", 10, True),
        (msc_sem_linhas, "siconfi_msc", 0, True),
        (msc_sem_linhas, "siope", 10, False),
    ]
    valores = ", ".join(
        f"('{slug}', '{fonte}', 'monitorado', {linhas}, date '2026-10-31', 'mes', {str(no_prazo).lower()})"
        for slug, fonte, linhas, no_prazo in fixture
    )
    conn.execute(
        text(
            "create view analytics.fct_coletas_por_fonte as select * from (values "
            + valores
            + ") as t(portal_slug, fonte, situacao_monitoramento, ultima_coleta_total_linhas, "
            "periodo_mais_recente_fim, granularidade_periodo, periodo_no_prazo)"
        )
    )

    resumo = {r["portal_slug"]: r for r in rq.query_rows(conn, "painel_por_cidade.sql", slugs)}
    conn.rollback()

    assert {slug: resumo[slug]["outras_fontes_fiscais_no_prazo"] for slug in slugs} == {
        msc_ok: 1,
        so_tce: 0,
        siope_e_msc: 2,
        msc_sem_linhas: 0,
    }


def _csv_de_classificacao(caminho: Path, linhas: list[str]) -> Path:
    caminho.write_text(
        "portal_slug,dominio,ano,periodicidade,periodo,classificacao,nota\n" + "\n".join(linhas) + "\n",
        encoding="utf-8",
    )
    return caminho


def test_classificacoes_de_varios_csvs_sao_unidas_com_as_notas(tmp_path: Path):
    onda = _csv_de_classificacao(
        tmp_path / "onda.csv", ["alfa-zz,pessoal,2024,quadrimestral,1,erro_da_fonte,nota da onda"]
    )
    pendentes = _csv_de_classificacao(
        tmp_path / "pendentes.csv", ["beta-zz,divida,2025,quadrimestral,2,variacao_real,nota dos pendentes"]
    )

    unidas = rq.read_classifications_from_files([onda, pendentes])
    notas = rq.read_classification_notes_from_files([onda, pendentes])

    assert sorted(unidas.values()) == ["erro_da_fonte", "variacao_real"]
    assert sorted(notas.values()) == ["nota da onda", "nota dos pendentes"]
    assert rq.read_classifications_from_files(None) == {}


def test_o_mesmo_periodo_com_classificacoes_diferentes_entre_csvs_e_recusado(tmp_path: Path):
    primeiro = _csv_de_classificacao(tmp_path / "a.csv", ["alfa-zz,pessoal,2024,quadrimestral,1,erro_da_fonte,x"])
    segundo = _csv_de_classificacao(tmp_path / "b.csv", ["alfa-zz,pessoal,2024,quadrimestral,1,variacao_real,y"])

    with pytest.raises(ValueError, match="classificações diferentes"):
        rq.read_classifications_from_files([primeiro, segundo])


def test_tce_estadual_sem_registros_vira_observacao_aprovada_e_nao_bloqueia():
    sem_contratos = _summary("alfa-zz", tce_estadual_sem_registros=True, fontes_ausentes=["tce_estadual"])
    com_contratos = _summary("beta-zz")

    assert rq.evaluate_city(sem_contratos, [], {}, {}).verdict == "publica"

    texto = rq.render_report("x", [sem_contratos, com_contratos], [], {}, {}, {}, date(2026, 1, 2))

    assert "## Observações aprovadas (não bloqueiam)" in texto
    assert "**alfa-zz**: `tce_estadual`" in texto
    assert "**beta-zz**: `tce_estadual`" not in texto


def test_sem_cidade_sem_contratos_no_tce_o_relatorio_nao_traz_a_secao_de_observacoes():
    texto = rq.render_report("x", [_summary()], [], {}, {}, {}, date(2026, 1, 2))

    assert "Observações aprovadas" not in texto
