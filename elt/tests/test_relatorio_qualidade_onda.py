import json
from datetime import date
from pathlib import Path

import pytest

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
        "siops_presente": True,
        "siope_presente": False,
        "licitacoes_tce_total": 10,
        "licitacoes_tce_sem_area": 2,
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
    verdict = rq.evaluate_city(_summary(siops_presente=False), [], {}, {"alfa-zz": "decisão do Julio"})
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
    assert "| alfa-zz | sim | sim | não | 0 | 0 | - | 2/10 | publica |" in texto
    assert "**beta-zz**: carregada_nao_publicada (SIOPS ausente, vazio ou fora do prazo; 1 período(s)" in texto
    assert "variacao_real" in texto and "sem_classificacao" in texto
    assert "ok (5 linhas, 2 s)" in texto
    assert "Limitações aceitas" in texto and "falso negativo" in texto


def test_relatorio_sem_periodos_nem_rodada_diz_isso():
    texto = rq.render_report("x", [_summary()], [], {}, {}, {}, date(2026, 1, 2))
    assert "Nenhum período marcado." in texto and "Sem registro da rodada" in texto
