from unittest.mock import MagicMock, patch

import pytest
from elt.extract.pncp import (
    PncpExtractor,
    extract_and_load_pncp,
)
from elt.load.pncp import (
    ensure_pncp_tables,
    load_pncp_compras,
    load_pncp_itens,
    load_pncp_itens_resultados,
)

CNPJ_EXEMPLO = "11222333000181"


def test_pncp_extractor_fetch_publicacoes():
    extractor = PncpExtractor(min_interval_seconds=0)

    mock_resp = MagicMock()
    mock_resp.status_code = 200
    mock_resp.json.return_value = {"totalRegistros": 1, "data": [{"numeroCompra": "001/2024"}]}

    with patch("requests.get", return_value=mock_resp) as mock_get:
        res = extractor.fetch_publicacoes("20240101", "20240131", CNPJ_EXEMPLO)
        assert res is not None
        assert res["totalRegistros"] == 1
        assert mock_get.call_count == 1
        call_kwargs = mock_get.call_args.kwargs
        assert call_kwargs["params"]["dataInicial"] == "20240101"
        assert call_kwargs["params"]["cnpj"] == CNPJ_EXEMPLO


def test_pncp_extractor_fetch_compra_and_itens():
    extractor = PncpExtractor(min_interval_seconds=0)

    mock_resp_compra = MagicMock()
    mock_resp_compra.status_code = 200
    mock_resp_compra.json.return_value = {"numeroControlePNCP": "123", "objetoCompra": "Objeto completo"}

    mock_resp_itens = MagicMock()
    mock_resp_itens.status_code = 200
    mock_resp_itens.json.return_value = [{"numeroItem": 1, "descricaoItem": "Item A"}]

    with patch("requests.get", side_effect=[mock_resp_compra, mock_resp_itens]):
        compra = extractor.fetch_compra(CNPJ_EXEMPLO, 2024, 1)
        assert compra["objetoCompra"] == "Objeto completo"

        itens = extractor.fetch_itens(CNPJ_EXEMPLO, 2024, 1)
        assert len(itens) == 1
        assert itens[0]["descricaoItem"] == "Item A"


def test_pncp_extractor_fetch_itens_pagination():
    extractor = PncpExtractor(min_interval_seconds=0)

    page1_items = [{"numeroItem": i, "descricaoItem": f"Item {i}"} for i in range(1, 11)]
    page2_items = [{"numeroItem": i, "descricaoItem": f"Item {i}"} for i in range(11, 16)]

    mock_resp_p1 = MagicMock()
    mock_resp_p1.status_code = 200
    mock_resp_p1.json.return_value = page1_items

    mock_resp_p2 = MagicMock()
    mock_resp_p2.status_code = 200
    mock_resp_p2.json.return_value = page2_items

    with patch("requests.get", side_effect=[mock_resp_p1, mock_resp_p2]) as mock_get:
        itens = extractor.fetch_itens(CNPJ_EXEMPLO, 2024, 1)
        assert len(itens) == 15
        assert itens[0]["numeroItem"] == 1
        assert itens[14]["numeroItem"] == 15
        assert mock_get.call_count == 2


def test_pncp_extractor_fetch_itens_explicit_page():
    extractor = PncpExtractor(min_interval_seconds=0)

    page2_items = [{"numeroItem": i, "descricaoItem": f"Item {i}"} for i in range(11, 21)]

    mock_resp = MagicMock()
    mock_resp.status_code = 200
    mock_resp.json.return_value = page2_items

    with patch("requests.get", return_value=mock_resp) as mock_get:
        itens = extractor.fetch_itens(CNPJ_EXEMPLO, 2024, 1, pagina=2)
        assert len(itens) == 10
        assert itens[0]["numeroItem"] == 11
        assert mock_get.call_count == 1
        call_kwargs = mock_get.call_args.kwargs
        assert call_kwargs["params"]["pagina"] == 2


def test_pncp_normalization():
    compra_raw = {
        "numeroControlePNCP": "11222333000181-1-000001/2024",
        "cnpjOrgao": "11222333000181",
        "anoCompra": 2024,
        "sequencialCompra": 1,
        "numeroCompra": "001/2024",
        "objetoCompra": "Aquisição integral de medicamentos",
        "linkSistemaOrigem": "https://pncp.gov.br/app/editais/1",
        "valorTotalEstimado": 150000.5,
    }
    norm_compra = PncpExtractor.normalize_compra(compra_raw)
    assert norm_compra["numero_controle_pncp"] == "11222333000181-1-000001/2024"
    assert norm_compra["objeto_compra"] == "Aquisição integral de medicamentos"
    assert norm_compra["link_sistema_origem"] == "https://pncp.gov.br/app/editais/1"

    item_raw = {
        "numeroControlePNCP": "11222333000181-1-000001/2024",
        "numeroItem": 1,
        "descricaoItem": "Dipirona 500mg",
        "quantidade": 1000,
        "unidadeMedida": "cx",
        "valorUnitarioEstimado": 10.5,
        "valorTotalEstimado": 10500.0,
    }
    norm_item = PncpExtractor.normalize_item(item_raw)
    assert norm_item["numero_item"] == "1"
    assert norm_item["descricao"] == "Dipirona 500mg"

    res_raw = {
        "numeroControlePNCP": "11222333000181-1-000001/2024",
        "numeroItem": 1,
        "sequencialResultado": 1,
        "fornecedor_nome": "Farma Distribuidora LTDA",
        "fornecedor_cnpj_cpf": "11.222.333/0001-44",
        "valorUnitarioHomologado": 9.5,
        "valorTotalHomologado": 9500.0,
        "percentualDesconto": 9.52,
    }
    norm_res = PncpExtractor.normalize_item_resultado(res_raw)
    assert norm_res["fornecedor_nome"] == "Farma Distribuidora LTDA"
    assert norm_res["valor_total_homologado"] == "9500.0"


def test_pncp_load_into_db(engine):
    ensure_pncp_tables(engine)

    compra = PncpExtractor.normalize_compra(
        {
            "numeroControlePNCP": "11222333000181-1-000001/2024",
            "anoCompra": 2024,
            "numeroCompra": "001/2024",
            "objetoCompra": "Objeto completo PNCP",
            "linkSistemaOrigem": "https://pncp.gov.br/app/editais/test",
        }
    )
    count_compra = load_pncp_compras(engine, [compra])
    assert count_compra == 1

    item = PncpExtractor.normalize_item(
        {
            "numeroControlePNCP": "11222333000181-1-000001/2024",
            "anoCompra": 2024,
            "numeroCompra": "001/2024",
            "numeroItem": 1,
            "descricaoItem": "Item Teste",
            "quantidade": 10,
            "valorTotalEstimado": 100.0,
        }
    )
    count_item = load_pncp_itens(engine, [item])
    assert count_item == 1

    resultado = PncpExtractor.normalize_item_resultado(
        {
            "numeroControlePNCP": "11222333000181-1-000001/2024",
            "anoCompra": 2024,
            "numeroItem": 1,
            "sequencialResultado": 1,
            "fornecedor_nome": "Vencedor Teste",
            "valorTotalHomologado": 90.0,
            "percentualDesconto": 10.0,
        }
    )
    count_res = load_pncp_itens_resultados(engine, [resultado])
    assert count_res == 1


def test_normalize_item_sem_cnpj_fica_sem_orgao_em_vez_de_receber_um_padrao():
    assert PncpExtractor.normalize_item({"numeroControlePNCP": "x", "numeroItem": 1})["cnpj_orgao"] is None
    assert PncpExtractor.normalize_item_resultado({"numeroControlePNCP": "x"})["cnpj_orgao"] is None
    assert PncpExtractor.normalize_item({"cnpjOrgao": CNPJ_EXEMPLO})["cnpj_orgao"] == CNPJ_EXEMPLO


def test_normalize_compra_sem_cnpj_nao_inventa_orgao():
    assert PncpExtractor.normalize_compra({"anoCompra": 2024, "sequencialCompra": 1})["cnpj_orgao"] is None


@pytest.mark.parametrize("cnpj", ["", "   ", None])
def test_extract_and_load_exige_cnpj(cnpj):
    with pytest.raises(ValueError, match="CNPJ do órgão é obrigatório"):
        extract_and_load_pncp(cnpj=cnpj, years=[2024], extractor=MagicMock(), save_raw=False)


def test_varredura_nao_para_nos_60_e_avisa_quando_chega_no_teto(monkeypatch, caplog):
    import logging

    from elt.extract import pncp

    monkeypatch.setattr(pncp, "MAX_SEQUENCIAL", 3)
    extractor = MagicMock()
    extractor.fetch_itens.return_value = [{"numeroItem": 1}]
    extractor.fetch_item_resultados.return_value = []
    extractor.fetch_arquivos.return_value = []
    extractor.normalize_item.side_effect = lambda raw: {"cnpj_orgao": CNPJ_EXEMPLO}
    extractor.normalize_compra.side_effect = lambda raw: {"cnpj_orgao": CNPJ_EXEMPLO}

    with caplog.at_level(logging.WARNING):
        counts = extract_and_load_pncp(cnpj=CNPJ_EXEMPLO, years=[2025], extractor=extractor, save_raw=False)

    assert extractor.fetch_itens.call_count == 3
    assert any("teto" in r.message and "NÃO foram lidas" in r.message for r in caplog.records)
    assert counts["rejeitados_sem_cnpj"] == 0


def test_varredura_passa_de_60_compras_quando_a_cidade_tem_mais(monkeypatch):
    extractor = MagicMock()
    extractor.fetch_itens.side_effect = lambda cnpj, year, seq: [{"numeroItem": 1}] if seq <= 110 else []
    extractor.fetch_item_resultados.return_value = []
    extractor.fetch_arquivos.return_value = []
    extractor.normalize_item.side_effect = lambda raw: {"cnpj_orgao": CNPJ_EXEMPLO}
    extractor.normalize_compra.side_effect = lambda raw: {"cnpj_orgao": CNPJ_EXEMPLO}

    extract_and_load_pncp(cnpj=CNPJ_EXEMPLO, years=[2025], extractor=extractor, save_raw=False)

    assert extractor.normalize_compra.call_count == 110
