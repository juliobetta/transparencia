"""Testes do suporte a nomes alternativos de entidades nos portais."""

from elt.core.config import PortalConfig


def test_nomes_entidade_inclui_alternativos_do_portal_natividade():
    config = PortalConfig.load("natividade-rj")
    assert config.nomes_entidade("5", "FUNDO MUNICIPAL DE EDUCAÇÃO E CULTURA") == [
        "FUNDO MUNICIPAL DE EDUCAÇÃO E CULTURA",
        "FUNDO MUNICIPAL DE EDUCAÇÃO",
    ]


def test_nomes_entidade_sem_alternativos_devolve_so_o_nome_do_seed():
    config = PortalConfig.load("natividade-rj")
    assert config.nomes_entidade("1", "prefeitura municipal de natividade") == ["PREFEITURA MUNICIPAL DE NATIVIDADE"]


def test_nome_ente_tcerj_usa_a_grafia_do_cadastro_e_cai_no_nome_limpo():
    base = dict(
        slug="alfa-zz",
        display_name="Prefeitura de Alfa",
        uf="ZZ",
        portal_url="",
        base_host="",
        cidade_clean="ALFA DO NORTE",
        ano_inicial=2021,
        empresa_padrao="1",
        assets={},
        cod_ibge=1,
    )

    assert PortalConfig(**base).nome_ente_tcerj == "ALFA DO NORTE"
    assert PortalConfig(**base, ente_tcerj="ALFA DO NORTE II").nome_ente_tcerj == "ALFA DO NORTE II"
