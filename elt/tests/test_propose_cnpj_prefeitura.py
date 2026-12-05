import json
from unittest.mock import MagicMock

import pytest

from elt.scripts import propose_cnpj_prefeitura as pc

ENTES = [
    {"cod_ibge": 1100001, "ente": "Cidade A", "esfera": "M", "exercicio": 2025, "cnpj": "11111111000111"},
    {"cod_ibge": 1100001, "ente": "Cidade A", "esfera": "M", "exercicio": 2026, "cnpj": "11.111.111/0001-11"},
    {"cod_ibge": 1100002, "ente": "Cidade B", "esfera": "M", "exercicio": 2026, "cnpj": "22222222000122"},
    {"cod_ibge": 1100003, "ente": "Cidade C", "esfera": "M", "exercicio": 2026, "cnpj": None},
    {"cod_ibge": 11, "ente": "Estado", "esfera": "E", "exercicio": 2026, "cnpj": "99999999000199"},
]


def _seed(slug, ibge, cnpj=""):
    return {"portal_slug": slug, "cod_ibge": str(ibge), "cnpj_prefeitura": cnpj}


def test_situacao_de_cada_cidade_e_nunca_grava_no_cadastro():
    proposals = pc.build_proposals(
        [
            _seed("a-zz", 1100001, "11111111000111"),
            _seed("b-zz", 1100002, "00000000000000"),
            _seed("c-zz", 1100003),
            _seed("d-zz", 1100004),
            _seed("e-zz", 1100002),
            _seed("f-zz", "abc"),
            _seed("g-zz", ""),
        ],
        ENTES,
    )

    assert [(p.portal_slug, p.situacao) for p in proposals] == [
        ("a-zz", "confere"),
        ("b-zz", "divergente"),
        ("c-zz", "sem_proposta"),
        ("d-zz", "sem_proposta"),
        ("e-zz", "novo"),
        ("f-zz", "cod_ibge_invalido"),
        ("g-zz", "cod_ibge_invalido"),
    ]
    assert proposals[0].cnpj_proposto == "11111111000111"


def test_so_entes_municipais_entram_no_indice():
    assert 11 not in pc.index_by_ibge(ENTES)


def test_fetch_entes_pagina_ate_acabar():
    pages = [
        {"items": [{"cod_ibge": 1}], "hasMore": True},
        {"items": [{"cod_ibge": 2}], "hasMore": False},
    ]
    session = MagicMock()
    session.get.side_effect = [MagicMock(json=MagicMock(return_value=body)) for body in pages]

    assert [e["cod_ibge"] for e in pc.fetch_entes(session)] == [1, 2]
    assert session.get.call_args_list[1].kwargs["params"]["offset"] == 1


def test_fetch_entes_filtra_pela_faixa_de_codigo_ibge_do_estado():
    session = MagicMock()
    session.get.return_value = MagicMock(
        json=MagicMock(return_value={"items": [{"cod_ibge": 3300209}], "hasMore": False})
    )

    pc.fetch_entes(session, estado_prefix="33")

    filtro = json.loads(session.get.call_args.kwargs["params"]["q"])
    assert filtro == {"cod_ibge": {"$between": [3300000, 3399999]}}


def test_entidades_sem_seed_ficam_nao_levantadas(tmp_path):
    (tmp_path / "seed_a_zz_orgaos.csv").write_text(
        "portal_slug,empresa_id,nome,cnpj\na-zz,1,PREFEITURA,11.111.111/0001-11\n"
    )

    assert pc.registered_entities("a-zz", tmp_path) == [("1", "PREFEITURA", "11111111000111")]
    assert pc.registered_entities("b-zz", tmp_path) is None


@pytest.mark.parametrize(
    "cadastro,proposto,esperado", [("1", "1", "confere"), ("", "1", "novo"), ("1", "", "sem_proposta")]
)
def test_classify(cadastro, proposto, esperado):
    assert pc.classify(cadastro, proposto) == esperado


def _proposal(slug, situacao, cadastro="", proposto="11111111000111"):
    return pc.Proposal(slug, "1100001", "Cidade", cadastro, proposto, situacao)


def _cadastro(tmp_path):
    seed = tmp_path / "seed_portais.csv"
    seed.write_text(
        "portal_slug,cod_ibge,empresa_padrao,cnpj_prefeitura\n"
        "nova-zz,1,,\n"
        "igual-zz,2,7,22222222000122\n"
        "outra-zz,3,,33333333000133\n"
        "sem-zz,4,,\n",
        encoding="utf-8",
    )
    portals = tmp_path / "portals"
    portals.mkdir()
    for slug in ("nova-zz", "igual-zz", "outra-zz", "sem-zz"):
        (portals / f"{slug}.yml").write_text(f"slug: {slug}\nempresa_padrao: ''\n", encoding="utf-8")
    return seed, portals


def test_apply_grava_so_o_novo_e_poe_a_prefeitura_como_entidade_unica(tmp_path):
    seed, portals = _cadastro(tmp_path)
    proposals = [
        _proposal("nova-zz", "novo"),
        _proposal("igual-zz", "confere", "22222222000122", "22222222000122"),
        _proposal("outra-zz", "divergente", "33333333000133", "44444444000144"),
        _proposal("sem-zz", "sem_proposta", proposto=""),
    ]

    written = pc.apply_proposals(proposals, seed, portals)

    assert [p.portal_slug for p in written] == ["nova-zz"]
    rows = {r["portal_slug"]: r for r in pc.read_seed(seed)}
    assert (rows["nova-zz"]["cnpj_prefeitura"], rows["nova-zz"]["empresa_padrao"]) == ("11111111000111", "1")
    assert rows["igual-zz"]["empresa_padrao"] == "7"
    assert rows["outra-zz"]["cnpj_prefeitura"] == "33333333000133"
    assert rows["sem-zz"]["cnpj_prefeitura"] == ""
    assert "11111111000111" in (portals / "nova-zz.yml").read_text()
    assert "cnpj_prefeitura" not in (portals / "outra-zz.yml").read_text()


def test_apply_so_regrava_divergente_com_a_flag_explicita(tmp_path):
    seed, portals = _cadastro(tmp_path)
    divergente = _proposal("outra-zz", "divergente", "33333333000133", "44444444000144")

    assert pc.apply_proposals([divergente], seed, portals) == []
    written = pc.apply_proposals([divergente], seed, portals, allow_divergent=True)

    assert [p.portal_slug for p in written] == ["outra-zz"]
    assert {r["portal_slug"]: r for r in pc.read_seed(seed)}["outra-zz"]["cnpj_prefeitura"] == "44444444000144"
