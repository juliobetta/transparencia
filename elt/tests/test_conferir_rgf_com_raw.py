"""Comparação de paridade do RGF (via por extrato) com o raw atual: sem rede, sem banco."""

from decimal import Decimal

from elt.scripts import conferir_rgf_com_raw as paridade

BASE = {
    "ano": 2024,
    "cod_ibge": 1234567,
    "periodicidade": "Q",
    "periodo": 3,
    "anexo": "RGF-Anexo 01",
    "cod_conta": "DespesaComPessoalTotal",
    "coluna": "Valor",
    "rotulo": "Padrão",
    "conta": "DESPESA TOTAL COM PESSOAL",
    "valor": 70.0,
    "populacao": 1000,
    "data_extracao": "2026-11-23T00:00:00+00:00",
}


def _linha(**campos):
    return {**BASE, **campos}


def test_linhas_iguais_nao_dependem_de_data_nem_do_tipo_numerico_do_valor():
    nova = [_linha(data_extracao="2026-11-23")]
    raw = [_linha(valor=Decimal("70.0000"), data_extracao="2026-10-01")]

    resultado = paridade.comparar(nova, raw)

    assert resultado.identico
    assert (resultado.novas, resultado.existentes, resultado.iguais) == (1, 1, 1)


def test_aponta_linha_que_so_existe_de_um_lado():
    nova = [_linha(), _linha(cod_conta="DividaConsolidada", anexo="RGF-Anexo 02")]
    raw = [_linha(), _linha(periodo=2)]

    resultado = paridade.comparar(nova, raw)

    assert not resultado.identico
    assert [chave[4] for chave in resultado.so_na_via_nova] == ["RGF-Anexo 02"]
    assert [chave[3] for chave in resultado.so_no_raw] == [2]
    assert resultado.iguais == 1


def test_aponta_valor_conta_e_populacao_diferentes_na_mesma_chave():
    resultado = paridade.comparar([_linha(valor=71.0, conta="OUTRA", populacao=2000)], [_linha(valor=Decimal("70"))])

    assert {campo for _, campo, _, _ in resultado.diferentes} == {"valor", "conta", "populacao"}
    assert resultado.iguais == 0


def test_valor_nulo_so_e_igual_a_nulo():
    assert paridade.comparar([_linha(valor=None)], [_linha(valor=None)]).identico
    assert not paridade.comparar([_linha(valor=0.0)], [_linha(valor=None)]).identico


def test_o_texto_do_resultado_informa_requisicoes_segundos_e_o_veredito():
    texto = paridade.formatar("cidade-zz", [2023, 2024], paridade.comparar([_linha()], [_linha()]), 24, 31.4)

    assert "24 requisições HTTP e 31.4 s" in texto
    assert "resultado: IDÊNTICO" in texto
