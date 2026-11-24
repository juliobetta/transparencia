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


def _item_anexo(anexo: str, periodicidade: str, periodo: int, cod_conta: str, coluna: str, valor: float) -> dict:
    return {**_item(periodicidade, periodo, cod_conta, coluna, valor), "anexo": anexo}


def _entrega(entregavel: str, periodicidade: str, periodo: int, instituicao: str = "Prefeitura Municipal") -> dict:
    return {
        "exercicio": 2024,
        "cod_ibge": IBGE,
        "instituicao": instituicao,
        "entregavel": entregavel,
        "periodicidade": periodicidade,
        "periodo": periodo,
    }


def _rgf_get(entregas: list[dict], rgf_por_periodo: dict | None = None):
    """`requests.get` falso: responde o extrato e, por (tipo, periodicidade, período), a lista de itens do RGF."""
    rgf_por_periodo = rgf_por_periodo or {}
    consultas: list[dict] = []

    def fake_get(url, params, headers, timeout):
        if url.endswith("/tt/extrato_entregas"):
            return _resp(entregas)
        consultas.append(params)
        return _resp(
            rgf_por_periodo.get((params["co_tipo_demonstrativo"], params["in_periodicidade"], params["nr_periodo"]), [])
        )

    fake_get.consultas = consultas  # type: ignore[attr-defined]
    return fake_get


def test_fetch_page_sem_anexo_nao_envia_no_anexo_e_envia_o_filtro_do_executivo_municipal():
    extractor = SiconfiRgfExtractor(min_interval_seconds=0)
    with patch("requests.get", return_value=_resp([])) as mock_get:
        extractor.fetch_page(IBGE, 2024, "Q", 3)
    params = mock_get.call_args.kwargs["params"]
    assert "no_anexo" not in params
    assert params["an_exercicio"] == "2024"
    assert params["in_periodicidade"] == "Q"
    assert params["nr_periodo"] == 3
    assert params["co_esfera"] == "M"
    assert params["co_poder"] == "E"
    assert params["id_ente"] == IBGE


def test_fetch_page_envia_o_anexo_quando_pedido():
    extractor = SiconfiRgfExtractor(min_interval_seconds=0)
    with patch("requests.get", return_value=_resp([])) as mock_get:
        extractor.fetch_page(IBGE, 2024, "Q", 3, anexo="RGF-Anexo 02")
    assert mock_get.call_args.kwargs["params"]["no_anexo"] == "RGF-Anexo 02"


def test_extract_ano_consulta_so_os_periodos_entregues_com_uma_chamada_por_periodo():
    extractor = SiconfiRgfExtractor(min_interval_seconds=0)
    fake = _rgf_get(
        [_entrega("Relatório de Gestão Fiscal", "Q", 1), _entrega("Relatório de Gestão Fiscal", "Q", 3)],
        {("RGF", "Q", 3): [_item_anexo("RGF-Anexo 01", "Q", 3, "DespesaComPessoalTotal", "Valor", 70.0)]},
    )

    with patch("requests.get", side_effect=fake):
        rows = extractor.extract_ano(IBGE, 2024)

    assert sorted((c["in_periodicidade"], c["nr_periodo"], c["co_tipo_demonstrativo"]) for c in fake.consultas) == [
        ("Q", 1, "RGF"),
        ("Q", 3, "RGF"),
    ]
    assert all("no_anexo" not in c for c in fake.consultas)
    assert [(r["periodicidade"], r["periodo"], r["valor"]) for r in rows] == [("Q", 3, 70.0)]
    assert extractor.http_requests == 3  # extrato + 2 períodos, contra 30 chamadas por ano na via antiga


def test_extract_ano_sem_entrega_do_rgf_devolve_lista_vazia_sem_consultar_o_rgf():
    extractor = SiconfiRgfExtractor(min_interval_seconds=0)
    fake = _rgf_get([_entrega("MSC Agregada", "M", 1)])
    with patch("requests.get", side_effect=fake):
        assert extractor.extract_ano(IBGE, 2024) == []
    assert fake.consultas == []


def test_extract_ano_do_rgf_simplificado_consulta_o_tipo_simplificado_e_preserva_valor_negativo():
    extractor = SiconfiRgfExtractor(min_interval_seconds=0)
    fake = _rgf_get(
        [_entrega("Relatório de Gestão Fiscal Simplificado", "S", 2)],
        {
            ("RGF Simplificado", "S", 2): [
                _item_anexo("RGF-Anexo 06", "S", 2, "DividaConsolidadaLiquidaDemonstrativoSimplificado", "VALOR", -5.5),
                _item_anexo("RGF-Anexo 06", "S", 2, "LimiteDefinidoPorResolucaoDoSenadoFederal", "VALOR", 400.0),
            ]
        },
    )

    with patch("requests.get", side_effect=fake):
        rows = extractor.extract_ano(IBGE, 2024)

    assert [c["co_tipo_demonstrativo"] for c in fake.consultas] == ["RGF Simplificado"]
    assert {(r["anexo"], r["periodicidade"], r["coluna"], r["valor"]) for r in rows} == {
        ("RGF-Anexo 06", "S", "Valor", -5.5),
        ("RGF-Anexo 06", "S", "Valor", 400.0),
    }


def test_extract_ano_guarda_so_os_anexos_01_02_e_06_e_nao_funde_anexos():
    extractor = SiconfiRgfExtractor(min_interval_seconds=0)
    fake = _rgf_get(
        [_entrega("Relatório de Gestão Fiscal", "Q", 3)],
        {
            ("RGF", "Q", 3): [
                _item_anexo("RGF-Anexo 01", "Q", 3, "DespesaComPessoalTotal", "Valor", 70.0),
                _item_anexo("RGF-Anexo 02", "Q", 3, "DividaConsolidadaLiquida", "Até o 3º Quadrimestre", -10.0),
                _item_anexo("RGF-Anexo 03", "Q", 3, "Garantias", "Valor", 1.0),
                _item_anexo("RGF-Anexo 04", "Q", 3, "OperacoesDeCredito", "Valor", 2.0),
                _item_anexo("RGF-Anexo 05", "Q", 3, "Disponibilidade", "Valor", 3.0),
            ]
        },
    )

    with patch("requests.get", side_effect=fake):
        rows = extractor.extract_ano(IBGE, 2024)

    assert sorted((row["anexo"], row["cod_conta"], row["valor"]) for row in rows) == [
        ("RGF-Anexo 01", "DespesaComPessoalTotal", 70.0),
        ("RGF-Anexo 02", "DividaConsolidadaLiquida", -10.0),
    ]


def test_linha_sem_anexo_na_resposta_e_descartada_porque_nao_da_para_saber_a_qual_pertence(caplog):
    extractor = SiconfiRgfExtractor(min_interval_seconds=0)
    sem_anexo = {k: v for k, v in _item("Q", 3, "DividaConsolidada", "Valor", 1.0).items() if k != "anexo"}
    fake = _rgf_get([_entrega("Relatório de Gestão Fiscal", "Q", 3)], {("RGF", "Q", 3): [sem_anexo]})

    with patch("requests.get", side_effect=fake), caplog.at_level("WARNING"):
        rows = extractor.extract_ano(IBGE, 2024)

    assert rows == []
    assert "sem anexo" in caplog.text


def test_extract_ano_remove_duplicatas_pela_chave():
    extractor = SiconfiRgfExtractor(min_interval_seconds=0)
    duplicado = _item("Q", 3, "DespesaComPessoalTotal", "Valor", 1.0)
    fake = _rgf_get([_entrega("Relatório de Gestão Fiscal", "Q", 3)], {("RGF", "Q", 3): [duplicado, duplicado]})
    with patch("requests.get", side_effect=fake):
        rows = extractor.extract_ano(IBGE, 2024)
    chaves = [tuple(r[c] for c in KEY_COLS) for r in rows]
    assert len(chaves) == len(set(chaves)) == 1


def test_extract_ano_falha_em_vez_de_devolver_periodos_faltando():
    extractor = SiconfiRgfExtractor(min_interval_seconds=0, max_retries=1)
    entregas = [_entrega("Relatório de Gestão Fiscal", "Q", 2), _entrega("Relatório de Gestão Fiscal", "Q", 3)]

    def fake_get(url, params, headers, timeout):
        if url.endswith("/tt/extrato_entregas"):
            return _resp(entregas)
        if params["nr_periodo"] == 2:
            raise requests.ConnectionError("falha transitória")
        return _resp([_item_anexo("RGF-Anexo 01", "Q", 3, "DespesaComPessoalTotal", "Valor", 70.0)])

    with patch("requests.get", side_effect=fake_get), pytest.raises(RuntimeError, match="Q2"):
        extractor.extract_ano(IBGE, 2024)


def test_extract_ano_falha_quando_o_extrato_nao_pode_ser_lido():
    extractor = SiconfiRgfExtractor(min_interval_seconds=0, max_retries=1)
    with patch("requests.get", side_effect=requests.ConnectionError("fora do ar")), pytest.raises(RuntimeError):
        extractor.extract_ano(IBGE, 2024)


def test_extract_periodo_consulta_cada_tipo_pedido_uma_vez_sem_filtrar_anexo():
    extractor = SiconfiRgfExtractor(min_interval_seconds=0)
    with patch("requests.get", return_value=_resp([])) as mock_get:
        extractor.extract_periodo(IBGE, 2024, "Q", 3)
    consultas = [
        (c.kwargs["params"]["co_tipo_demonstrativo"], "no_anexo" in c.kwargs["params"]) for c in mock_get.call_args_list
    ]
    assert consultas == [("RGF", False), ("RGF Simplificado", False)]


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


def _resp_status(status: int) -> MagicMock:
    resp = MagicMock()
    resp.status_code = status
    return resp


def test_extrato_404_propaga_e_o_ano_do_rgf_falha_em_vez_de_virar_ente_sem_entrega():
    extractor = SiconfiRgfExtractor(min_interval_seconds=0)
    with patch("requests.get", return_value=_resp_status(404)):
        with pytest.raises(RuntimeError, match="404"):
            extractor.fetch_extrato(IBGE, 2024)
        with pytest.raises(RuntimeError, match="404"):
            extractor.extract_ano(IBGE, 2024)


def test_404_do_proprio_rgf_continua_sendo_periodo_sem_dado():
    extractor = SiconfiRgfExtractor(min_interval_seconds=0)

    def fake_get(url, params, headers, timeout):
        if url.endswith("/tt/extrato_entregas"):
            return _resp([_entrega("Relatório de Gestão Fiscal", "Q", 3)])
        return _resp_status(404)

    with patch("requests.get", side_effect=fake_get):
        assert extractor.extract_ano(IBGE, 2024) == []


def test_extrato_vazio_com_200_e_ente_que_nao_publicou_sem_erro():
    extractor = SiconfiRgfExtractor(min_interval_seconds=0)
    fake = _rgf_get([])
    with patch("requests.get", side_effect=fake):
        assert extractor.entregas_rgf(IBGE, 2024) == []
        assert extractor.extract_ano(IBGE, 2024) == []
    assert fake.consultas == []


def test_entregavel_do_rgf_com_nome_novo_e_ignorado_com_aviso_e_os_outros_relatorios_nao_geram_ruido(caplog):
    extractor = SiconfiRgfExtractor(min_interval_seconds=0)
    extrato = [
        _entrega("Relatório de Gestão Fiscal Retificado", "Q", 3),
        _entrega("MSC Agregada", "M", 1),
        _entrega("Relatório Resumido de Execução Orçamentária", "B", 1),
        _entrega("Relatório de Gestão Fiscal", "Q", 1),
    ]
    with patch("requests.get", return_value=_resp(extrato)), caplog.at_level("WARNING"):
        entregas = extractor.entregas_rgf(IBGE, 2024)

    assert entregas == [("RGF", "Q", 1)]
    avisos = [r.getMessage() for r in caplog.records]
    assert len(avisos) == 1 and "Retificado" in avisos[0] and "fora da lista conhecida" in avisos[0]


def test_entrega_do_rgf_com_periodo_fora_do_esperado_e_ignorada_com_aviso(caplog):
    extractor = SiconfiRgfExtractor(min_interval_seconds=0)
    with (
        patch("requests.get", return_value=_resp([_entrega("Relatório de Gestão Fiscal", "Q", 4)])),
        caplog.at_level("WARNING"),
    ):
        assert extractor.entregas_rgf(IBGE, 2024) == []

    assert "fora do esperado" in caplog.text
