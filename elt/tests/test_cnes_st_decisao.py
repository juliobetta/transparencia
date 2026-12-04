"""A decisão sobre o CNES ST fica registrada e coerente: a API só sai se o arquivo cobrir todos os campos."""

import yaml

from elt.extract.saude_datasus import CAMINHO_FONTES


def _decisao():
    return yaml.safe_load(CAMINHO_FONTES.read_text(encoding="utf-8"))["cnes_st"]


def test_cnes_st_so_e_adotado_quando_cobre_todos_os_campos_da_api():
    decisao = _decisao()

    cobre_tudo = not set(decisao["campos_necessarios"]) & set(decisao["campos_ausentes_no_arquivo"])

    assert decisao["adotado"] is cobre_tudo
    assert decisao["motivo"]
