"""Paridade do TCE-RJ (jsonfull contra o raw da paginação): comparação sem rede e sem banco."""

import pytest

from elt.scripts import conferir_tcerj_com_raw as paridade


@pytest.mark.parametrize(
    ("bruto", "esperado"),
    [
        (None, None),
        ("  texto  ", "texto"),
        ("2022-12-31T00:00:00.000", "2022-12-31"),
        ("2022-12-31", "2022-12-31"),
        (1000.0, "1000"),
        ("1000.0", "1000"),
        ("1000", "1000"),
        ("1234.50", "1234.5"),
        (23, "23"),
        ("00123", "00123"),
        ("12.345.678/0001-90", "12.345.678/0001-90"),
    ],
)
def test_normalizar_iguala_a_representacao_das_duas_vias_sem_mexer_em_codigos(bruto, esperado):
    assert paridade.normalizar(bruto) == esperado


def test_representacao_diferente_das_duas_vias_nao_vira_diferenca():
    via_nova = {
        "Ente": "X",
        "UnidadeGestora": 23,
        "DataAssinaturaContrato": "2022-10-04T00:00:00.000",
        "ValorPago": 10.0,
    }
    raw = {"ente": "X", "unidade_gestora": "23", "data_assinatura_contrato": "2022-10-04", "valor_pago": "10"}

    nova = paridade.conteudo_da_via_nova("contratos", via_nova)
    antiga = paridade.conteudo_do_raw("contratos", raw)

    assert paridade.comparar([nova], [antiga]).identico


def test_ignorar_remove_os_valores_que_a_fonte_atualiza_dos_dois_lados():
    via_nova = {"Ente": "X", "NumeroContrato": "1", "ValorPago": 20.0}
    raw = {"ente": "X", "numero_contrato": "1", "valor_pago": "10"}

    todos = paridade.comparar(
        [paridade.conteudo_da_via_nova("contratos", via_nova)], [paridade.conteudo_do_raw("contratos", raw)]
    )
    sem_valores = paridade.comparar(
        [paridade.conteudo_da_via_nova("contratos", via_nova, paridade.VALORES_QUE_MUDAM)],
        [paridade.conteudo_do_raw("contratos", raw, paridade.VALORES_QUE_MUDAM)],
    )

    assert (todos.so_no_raw, todos.so_na_via_nova) == (1, 1)
    assert sem_valores.identico


def test_comparar_conta_a_repeticao_de_linhas_iguais():
    linha = ("a", "b")

    resultado = paridade.comparar([linha, linha, linha], [linha, linha])

    assert (resultado.novas, resultado.existentes, resultado.iguais) == (3, 2, 2)
    assert (resultado.so_na_via_nova, resultado.so_no_raw) == (1, 0)
    assert not resultado.identico


def test_comparar_aponta_linha_so_de_um_lado():
    resultado = paridade.comparar([("a",), ("b",)], [("a",), ("c",)])

    assert (resultado.iguais, resultado.so_na_via_nova, resultado.so_no_raw) == (1, 1, 1)


def test_texto_traz_requisicoes_tempo_e_veredito():
    ok = paridade.Paridade(novas=2, existentes=2, iguais=2)
    texto = paridade.formatar("cidade-zz", [("contratos", 2024, ok, ok)], 10.04, 12)

    assert "12 requisições HTTP em 10.0 s" in texto
    assert "MESMAS LINHAS" in texto
