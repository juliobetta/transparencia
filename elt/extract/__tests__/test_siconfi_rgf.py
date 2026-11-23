from unittest.mock import MagicMock, patch

import pytest
import requests
from elt.extract.siconfi_rgf import KEY_COLS, SiconfiRgfExtractor, normalizar_coluna

IBGE = 1234567


def _item(periodicidade: str, periodo: int, cod_conta: str, coluna: str, valor: float) -> dict:
    return {
        "exercicio": 2024,
        "periodo": periodo,
        "periodicidade": periodicidade,
        "cod_ibge": IBGE,
        "populacao": 1000,
        "anexo": "RGF-Anexo 01",
        "rotulo": "Padrão",
        "coluna": coluna,
        "cod_conta": cod_conta,
        "conta": cod_conta,
        "valor": valor,
    }


def _resp(items: list[dict]) -> MagicMock:
    resp = MagicMock()
    resp.status_code = 200
    resp.json.return_value = {"items": items, "hasMore": False}
    return resp


def test_fetch_page_envia_parametros_do_rgf_executivo_municipal():
    extractor = SiconfiRgfExtractor(min_interval_seconds=0)
    with patch("requests.get", return_value=_resp([])) as mock_get:
        extractor.fetch_page(IBGE, 2024, "Q", 3)
    params = mock_get.call_args.kwargs["params"]
    assert params["an_exercicio"] == "2024"
    assert params["in_periodicidade"] == "Q"
    assert params["nr_periodo"] == 3
    assert params["no_anexo"] == "RGF-Anexo 01"
    assert params["co_esfera"] == "M"
    assert params["co_poder"] == "E"
    assert params["id_ente"] == IBGE


def test_extract_ano_usa_o_que_a_api_devolve_sem_configuracao_por_municipio():
    extractor = SiconfiRgfExtractor(min_interval_seconds=0)

    def fake_get(url, params, headers, timeout):
        if params["in_periodicidade"] == "S" and params["nr_periodo"] == 2:
            return _resp([_item("S", 2, "DespesaComPessoalTotal", "Valor", 70.0)])
        return _resp([])

    with patch("requests.get", side_effect=fake_get):
        rows = extractor.extract_ano(IBGE, 2024)

    assert len(rows) == 1
    assert rows[0]["periodicidade"] == "S"
    assert rows[0]["periodo"] == 2
    assert rows[0]["valor"] == 70.0
    assert set(KEY_COLS) <= set(rows[0])


def test_extract_ano_sem_rgf_publicado_devolve_lista_vazia_sem_erro():
    extractor = SiconfiRgfExtractor(min_interval_seconds=0)
    with patch("requests.get", return_value=_resp([])):
        assert extractor.extract_ano(IBGE, 2024) == []


def test_extract_ano_remove_duplicatas_pela_chave():
    extractor = SiconfiRgfExtractor(min_interval_seconds=0)
    duplicado = _item("Q", 3, "DespesaComPessoalTotal", "Valor", 1.0)
    with patch("requests.get", return_value=_resp([duplicado, duplicado])):
        rows = extractor.extract_ano(IBGE, 2024)
    chaves = [tuple(r[c] for c in KEY_COLS) for r in rows]
    assert len(chaves) == len(set(chaves))


def test_extract_ano_consulta_o_rgf_simplificado_quando_o_completo_vem_vazio():
    extractor = SiconfiRgfExtractor(min_interval_seconds=0)

    def fake_get(url, params, headers, timeout):
        if (
            params["co_tipo_demonstrativo"] == "RGF Simplificado"
            and params["in_periodicidade"] == "S"
            and params["nr_periodo"] == 2
        ):
            return _resp([_item("S", 2, "DespesaComPessoalTotal", "% sobre a RCL Ajustada", 51.14)])
        return _resp([])

    with patch("requests.get", side_effect=fake_get):
        rows = extractor.extract_ano(IBGE, 2024)

    assert [(row["periodicidade"], row["periodo"], row["valor"]) for row in rows] == [("S", 2, 51.14)]


def test_extract_ano_falha_em_vez_de_devolver_periodos_faltando():
    extractor = SiconfiRgfExtractor(min_interval_seconds=0)

    def fake_get(url, params, headers, timeout):
        if params["in_periodicidade"] == "Q" and params["nr_periodo"] == 2:
            raise requests.ConnectionError("falha transitória")
        return _resp([_item("Q", 3, "DespesaComPessoalTotal", "Valor", 70.0)])

    with patch("requests.get", side_effect=fake_get), pytest.raises(RuntimeError, match="Q2"):
        extractor.extract_ano(IBGE, 2024)


def _item_anexo(anexo: str, periodicidade: str, periodo: int, cod_conta: str, coluna: str, valor: float) -> dict:
    return {**_item(periodicidade, periodo, cod_conta, coluna, valor), "anexo": anexo}


def test_extract_periodo_consulta_os_anexos_01_02_e_06_em_ambos_os_tipos():
    extractor = SiconfiRgfExtractor(min_interval_seconds=0)
    with patch("requests.get", return_value=_resp([])) as mock_get:
        extractor.extract_periodo(IBGE, 2024, "Q", 3)
    consultas = {
        (c.kwargs["params"]["co_tipo_demonstrativo"], c.kwargs["params"]["no_anexo"]) for c in mock_get.call_args_list
    }
    assert consultas == {
        (tipo, anexo)
        for tipo in ("RGF", "RGF Simplificado")
        for anexo in ("RGF-Anexo 01", "RGF-Anexo 02", "RGF-Anexo 06")
    }


def test_fetch_page_envia_o_anexo_pedido():
    extractor = SiconfiRgfExtractor(min_interval_seconds=0)
    with patch("requests.get", return_value=_resp([])) as mock_get:
        extractor.fetch_page(IBGE, 2024, "Q", 3, anexo="RGF-Anexo 02")
    assert mock_get.call_args.kwargs["params"]["no_anexo"] == "RGF-Anexo 02"


def test_extract_ano_guarda_o_anexo_de_cada_linha_e_nao_funde_anexos():
    extractor = SiconfiRgfExtractor(min_interval_seconds=0)

    def fake_get(url, params, headers, timeout):
        if params["in_periodicidade"] != "Q" or params["nr_periodo"] != 3 or params["co_tipo_demonstrativo"] != "RGF":
            return _resp([])
        if params["no_anexo"] == "RGF-Anexo 02":
            return _resp(
                [_item_anexo("RGF-Anexo 02", "Q", 3, "DividaConsolidadaLiquida", "Até o 3º Quadrimestre", -10.0)]
            )
        if params["no_anexo"] == "RGF-Anexo 01":
            return _resp([_item_anexo("RGF-Anexo 01", "Q", 3, "DespesaComPessoalTotal", "Valor", 70.0)])
        return _resp([])

    with patch("requests.get", side_effect=fake_get):
        rows = extractor.extract_ano(IBGE, 2024)

    assert sorted((row["anexo"], row["cod_conta"], row["valor"]) for row in rows) == [
        ("RGF-Anexo 01", "DespesaComPessoalTotal", 70.0),
        ("RGF-Anexo 02", "DividaConsolidadaLiquida", -10.0),
    ]


def test_extract_ano_do_rgf_simplificado_traz_o_anexo_06_e_preserva_valor_negativo():
    extractor = SiconfiRgfExtractor(min_interval_seconds=0)

    def fake_get(url, params, headers, timeout):
        if (
            params["co_tipo_demonstrativo"] == "RGF Simplificado"
            and params["in_periodicidade"] == "S"
            and params["nr_periodo"] == 2
            and params["no_anexo"] == "RGF-Anexo 06"
        ):
            return _resp(
                [
                    _item_anexo(
                        "RGF-Anexo 06", "S", 2, "DividaConsolidadaLiquidaDemonstrativoSimplificado", "VALOR", -5.5
                    ),
                    _item_anexo("RGF-Anexo 06", "S", 2, "LimiteDefinidoPorResolucaoDoSenadoFederal", "VALOR", 400.0),
                ]
            )
        return _resp([])

    with patch("requests.get", side_effect=fake_get):
        rows = extractor.extract_ano(IBGE, 2024)

    assert {(r["anexo"], r["periodicidade"], r["coluna"], r["valor"]) for r in rows} == {
        ("RGF-Anexo 06", "S", "Valor", -5.5),
        ("RGF-Anexo 06", "S", "Valor", 400.0),
    }


def test_anexo_ausente_na_resposta_assume_o_anexo_consultado():
    extractor = SiconfiRgfExtractor(min_interval_seconds=0)
    sem_anexo = {k: v for k, v in _item("Q", 3, "DividaConsolidada", "Valor", 1.0).items() if k != "anexo"}

    def fake_get(url, params, headers, timeout):
        if (
            params["co_tipo_demonstrativo"] == "RGF"
            and params["no_anexo"] == "RGF-Anexo 02"
            and params["nr_periodo"] == 3
        ):
            return _resp([sem_anexo])
        return _resp([])

    with patch("requests.get", side_effect=fake_get):
        rows = extractor.extract_ano(IBGE, 2024)

    assert [r["anexo"] for r in rows] == ["RGF-Anexo 02"]


@pytest.mark.parametrize(
    ("bruto", "esperado"),
    [
        ("Valor", "Valor"),
        ("VALOR", "Valor"),
        ("  valor ", "Valor"),
        ("% sobre a RCL Ajustada", "% sobre a RCL Ajustada"),
        ("% SOBRE A RCL AJUSTADA", "% sobre a RCL Ajustada"),
        ("% SOBRE A RCL", "% sobre a RCL"),
        ("%  sobre a RCL   Ajustada", "% sobre a RCL Ajustada"),
        ("SALDO DO EXERCÍCIO ANTERIOR", "SALDO DO EXERCÍCIO ANTERIOR"),
        ("Até o 1º Quadrimestre", "Até o 1º Quadrimestre"),
        (None, ""),
    ],
)
def test_normalizar_coluna_unifica_caixa_e_espacos_so_das_colunas_conhecidas(bruto, esperado):
    assert normalizar_coluna(bruto) == esperado


def test_normalize_item_aplica_a_coluna_canonica_e_mantem_a_chave_estavel_entre_caixas():
    caixa_alta = SiconfiRgfExtractor.normalize_item(
        _item_anexo("RGF-Anexo 02", "Q", 3, "DividaConsolidada", "VALOR", 1.0), ano=2024, ibge=IBGE
    )
    caixa_mista = SiconfiRgfExtractor.normalize_item(
        _item_anexo("RGF-Anexo 02", "Q", 3, "DividaConsolidada", "Valor", 1.0), ano=2024, ibge=IBGE
    )
    assert tuple(caixa_alta[c] for c in KEY_COLS) == tuple(caixa_mista[c] for c in KEY_COLS)


def _entrega(entregavel: str, periodicidade: str, periodo: int, instituicao: str = "Prefeitura Municipal") -> dict:
    return {
        "exercicio": 2024,
        "cod_ibge": IBGE,
        "instituicao": instituicao,
        "entregavel": entregavel,
        "periodicidade": periodicidade,
        "periodo": periodo,
    }


def test_fetch_extrato_envia_ente_e_exercicio_ao_endpoint_do_extrato():
    extractor = SiconfiRgfExtractor(min_interval_seconds=0)
    with patch("requests.get", return_value=_resp([_entrega("MSC Agregada", "M", 1)])) as mock_get:
        itens = extractor.fetch_extrato(IBGE, 2024)

    assert len(itens) == 1
    assert mock_get.call_args.args[0].endswith("/tt/extrato_entregas")
    assert mock_get.call_args.kwargs["params"]["id_ente"] == IBGE
    assert mock_get.call_args.kwargs["params"]["an_referencia"] == "2024"
    assert extractor.http_requests == 1


def test_fetch_extrato_segue_as_paginas_ate_hasmore_falso():
    extractor = SiconfiRgfExtractor(min_interval_seconds=0)
    paginas = [
        {"items": [_entrega("MSC Agregada", "M", 1)], "hasMore": True},
        {"items": [_entrega("MSC Agregada", "M", 2)], "hasMore": False},
    ]
    respostas = [MagicMock(status_code=200, json=MagicMock(return_value=p)) for p in paginas]
    with patch("requests.get", side_effect=respostas) as mock_get:
        itens = extractor.fetch_extrato(IBGE, 2024, limit=1)

    assert [i["periodo"] for i in itens] == [1, 2]
    assert [c.kwargs["params"]["offset"] for c in mock_get.call_args_list] == [0, 1]


def test_entregas_rgf_traduz_o_extrato_em_tipo_periodicidade_e_periodo():
    extractor = SiconfiRgfExtractor(min_interval_seconds=0)
    extrato = [
        _entrega("Relatório de Gestão Fiscal", "Q", 1),
        _entrega("Relatório de Gestão Fiscal", "Q", 3),
        _entrega("Relatório de Gestão Fiscal", "Q", 3, instituicao="Câmara de Vereadores"),
        _entrega("Relatório de Gestão Fiscal Simplificado", "S", 2),
        _entrega("MSC Agregada", "M", 5),
        _entrega("Relatório Resumido de Execução Orçamentária", "B", 1),
        _entrega("Relatório de Gestão Fiscal", "Q", 4),
        _entrega("Relatório de Gestão Fiscal", "X", 1),
    ]
    with patch("requests.get", return_value=_resp(extrato)):
        entregas = extractor.entregas_rgf(IBGE, 2024)

    assert entregas == [("RGF", "Q", 1), ("RGF", "Q", 3), ("RGF Simplificado", "S", 2)]


def test_entregas_rgf_sem_relatorio_do_rgf_devolve_vazio():
    extractor = SiconfiRgfExtractor(min_interval_seconds=0)
    with patch("requests.get", return_value=_resp([_entrega("MSC Agregada", "M", 1)])):
        assert extractor.entregas_rgf(IBGE, 2024) == []
