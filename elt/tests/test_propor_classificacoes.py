from elt.scripts import propor_classificacoes as pc


def _row(ano, periodo, receita, base, motivos=None, dominio="pessoal", **extra):
    return {
        "portal_slug": "alfa-zz",
        "dominio": dominio,
        "ano": ano,
        "periodicidade": "quadrimestral",
        "periodo": periodo,
        "receita_corrente_liquida": receita,
        "valor_base": base,
        "percentual": 50,
        "percentual_siconfi": None,
        "desvio_limite_siconfi_percentual": 0,
        "motivos": motivos,
        **extra,
    }


def _serie(dominio="pessoal", marcado=None):
    """Seis períodos estáveis (receita 100, base 50); `marcado` = (posição, receita, base, motivos)."""
    linhas = [_row(2024 + i // 3, i % 3 + 1, 100e6, 50e6, dominio=dominio) for i in range(9)]
    if marcado:
        posicao, receita, base, motivos, extra = marcado
        linhas[posicao] = {
            **linhas[posicao],
            "receita_corrente_liquida": receita,
            "valor_base": base,
            "motivos": motivos,
            **extra,
        }
    return linhas


def _classificar(linhas):
    return {(p.ano, p.periodo): p for p in pc.propose(linhas)}


def test_receita_parcial_com_gasto_estavel_e_erro_da_fonte_com_a_evidencia_na_nota():
    propostas = _classificar(_serie(marcado=(3, 15e6, 51e6, "receita_destoa_dos_vizinhos", {})))

    proposta = propostas[(2025, 1)]
    assert proposta.classificacao == "erro_da_fonte"
    assert "15%" in proposta.nota and "gasto" in proposta.nota and "mediana" in proposta.nota


def test_receita_parcial_com_gasto_instavel_nao_decide():
    propostas = _classificar(_serie(marcado=(3, 15e6, 120e6, "receita_destoa_dos_vizinhos", {})))
    assert propostas[(2025, 1)].classificacao == "indeterminado"


def test_valor_coerente_com_a_serie_propria_marcado_pelos_vizinhos_e_variacao_real():
    propostas = _classificar(_serie(marcado=(3, 104e6, 52e6, "receita_destoa_dos_vizinhos", {})))
    assert propostas[(2025, 1)].classificacao == "variacao_real"


def test_divida_com_receita_parcial_e_erro_da_fonte_sem_exigir_saldo_estavel():
    propostas = _classificar(_serie("divida", marcado=(3, 15e6, -9e6, "receita_destoa_dos_vizinhos", {})))
    proposta = propostas[(2025, 1)]
    assert proposta.classificacao == "erro_da_fonte" and "denominador" in proposta.nota


def test_limite_do_siconfi_muito_fora_e_erro_e_pouco_fora_com_percentuais_iguais_e_variacao_real():
    erro = _classificar(
        _serie("divida", marcado=(3, 100e6, 5e6, "limite_siconfi_destoa", {"desvio_limite_siconfi_percentual": 50}))
    )
    leve = _classificar(
        _serie(
            "divida",
            marcado=(
                3,
                100e6,
                5e6,
                "limite_siconfi_destoa",
                {"desvio_limite_siconfi_percentual": 2.9, "percentual": 7.19, "percentual_siconfi": 7.2},
            ),
        )
    )
    assert erro[(2025, 1)].classificacao == "erro_da_fonte"
    assert leve[(2025, 1)].classificacao == "variacao_real"


def test_serie_sem_referencia_suficiente_e_valor_isolado_entre_marcados_sao_indeterminados():
    curta = [_row(2024, 1, 100e6, 50e6), _row(2024, 2, 15e6, 50e6, "receita_destoa_dos_vizinhos")]
    isolado = _serie(marcado=(3, 70e6, 50e6, "vizinhos_a_conferir", {}))

    assert _classificar(curta)[(2024, 2)].classificacao == "indeterminado"
    assert _classificar(isolado)[(2025, 1)].classificacao == "indeterminado"


def test_so_periodos_marcados_ganham_proposta_e_series_de_cidades_distintas_nao_se_misturam():
    outra = [
        {**r, "portal_slug": "beta-zz"} for r in _serie(marcado=(3, 15e6, 50e6, "receita_destoa_dos_vizinhos", {}))
    ]
    propostas = pc.propose([*_serie(), *outra])

    assert [(p.portal_slug, p.ano, p.periodo) for p in propostas] == [("beta-zz", 2025, 1)]


def test_csv_tem_as_colunas_que_o_relatorio_le(tmp_path):
    from elt.scripts import relatorio_qualidade_onda as rq

    propostas = pc.propose(_serie(marcado=(3, 15e6, 50e6, "receita_destoa_dos_vizinhos", {})))
    arquivo = tmp_path / "c.csv"
    pc.write_csv(arquivo, propostas)

    assert set(rq.read_classifications(arquivo).values()) == {"erro_da_fonte"}
