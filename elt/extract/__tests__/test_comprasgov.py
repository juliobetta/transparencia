import csv
import io
import zipfile
from datetime import date
from pathlib import Path

import pytest
from elt.extract import comprasgov as cg
from sqlalchemy import text

CNPJ_PREFEITURA = "11222333000181"
CNPJ_OUTRO = "99888777000166"
CNPJ_FORA_DO_CADASTRO = "55444333000122"

COMPRA_HEADER = [
    "numero_controle_PNCP",
    "orgao_entidade_cnpj",
    "ano_compra_pncp",
    "sequencial_compra_pncp",
    "objeto_compra",
    "data_publicacao_pncp",
    "valor_total_estimado",
    "contratacao_excluida",
    "ind_atual",
]
ITEM_HEADER = [
    "numero_controle_PNCP_compra",
    "orgao_entidade_cnpj",
    "numero_item_pncp",
    "descricao_resumida",
    "valor_total",
]
RESULTADO_HEADER = [
    "numero_controle_PNCP_compra",
    "orgao_entidade_cnpj",
    "numero_item_pncp",
    "sequencial_resultado",
    "nome_razao_social_fornecedor",
    "data_cancelamento_pncp",
]


def _zip_bytes(header: list[str], rows: list[list[str]]) -> bytes:
    buffer = io.StringIO()
    writer = csv.writer(buffer, delimiter=";", quoting=csv.QUOTE_ALL)
    writer.writerow(header)
    writer.writerows(rows)
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w") as archive:
        archive.writestr("dados.csv", "﻿" + buffer.getvalue())
    return out.getvalue()


def compra(key: str, cnpj: str = CNPJ_PREFEITURA, excluida: str = "False", atual: str = "True") -> list[str]:
    return [key, cnpj, "2026", "1", f"objeto {key}", "2026-10-02 10:00:00", "100.50000000", excluida, atual]


@pytest.fixture(autouse=True)
def clean_schema(engine):
    with engine.begin() as conn:
        conn.execute(text("drop schema if exists raw_comprasgov cascade"))


class FakeRepository:
    def __init__(self):
        self.files: dict[str, tuple[bytes, str]] = {}
        self.downloads: list[str] = []
        self.truncate: set[str] = set()

    def publish(self, year, month, compras, itens=(), resultados=(), version="v1"):
        for kind, header, rows in (
            ("compra", COMPRA_HEADER, compras),
            ("compra_item", ITEM_HEADER, itens),
            ("item_resultado", RESULTADO_HEADER, resultados),
        ):
            self.files[cg.source_url(kind, year, month)] = (_zip_bytes(header, list(rows)), version)

    def head(self, url):
        entry = self.files.get(url)
        return None if entry is None else cg.RemoteFile(entry[1], str(len(entry[0])))

    def download(self, url, destination: Path):
        self.downloads.append(url)
        data = self.files[url][0]
        destination.write_bytes(data[: len(data) // 2] if url in self.truncate else data)
        if url in self.truncate:
            raise OSError("download truncado")
        return "sha"


def run_sync(engine, repo, cnpjs=(CNPJ_PREFEITURA, CNPJ_OUTRO), since=date(2026, 10, 1), until=date(2026, 10, 1)):
    return cg.sync(engine, since, until, set(cnpjs), head=repo.head, download=repo.download)


def count(engine, table):
    with engine.connect() as conn:
        return conn.execute(text(f'select count(*) from raw_comprasgov."{table}"')).scalar_one()


def test_filtra_por_cnpj_exclui_excluida_e_descarta_item_e_resultado_orfaos(engine):
    repo = FakeRepository()
    repo.publish(
        2026,
        10,
        [
            compra("A"),
            compra("B", cnpj=CNPJ_FORA_DO_CADASTRO),
            compra("C", excluida="True"),
            compra("D", cnpj=CNPJ_OUTRO),
        ],
        itens=[
            ["A", CNPJ_PREFEITURA, "1", "caneta", "10"],
            ["B", CNPJ_FORA_DO_CADASTRO, "1", "lapis", "5"],
            ["C", CNPJ_PREFEITURA, "1", "x", "1"],
        ],
        resultados=[
            ["A", CNPJ_PREFEITURA, "1", "1", "Fornecedor Vencedor", ""],
            ["A", CNPJ_PREFEITURA, "1", "2", "Fornecedor Cancelado", "2026-10-05 00:00:00"],
            ["B", CNPJ_FORA_DO_CADASTRO, "1", "1", "Orfao", ""],
        ],
    )
    run_sync(engine, repo)
    with engine.connect() as conn:
        keys = [r[0] for r in conn.execute(text("select numero_controle_pncp from raw_comprasgov.compras order by 1"))]
        origem = conn.execute(text("select distinct arquivo_origem from raw_comprasgov.compras")).scalar_one()
        fornecedores = [r[0] for r in conn.execute(text("select fornecedor_nome from raw_comprasgov.itens_resultados"))]
    assert keys == ["A", "D"]
    assert origem == "2026_10"
    assert count(engine, "itens") == 1
    assert fornecedores == ["Fornecedor Vencedor"]


def test_segunda_execucao_sem_mudanca_nao_baixa_nem_escreve(engine):
    repo = FakeRepository()
    repo.publish(2026, 10, [compra("A")])
    run_sync(engine, repo)
    first_downloads = len(repo.downloads)
    with engine.connect() as conn:
        carregado_em = conn.execute(text("select max(carregado_em) from raw_comprasgov.arquivos")).scalar_one()
    summary = run_sync(engine, repo)
    assert len(repo.downloads) == first_downloads
    assert summary["sem_mudanca"] == ["2026_10"] and summary["baixados"] == []
    with engine.connect() as conn:
        assert conn.execute(text("select max(carregado_em) from raw_comprasgov.arquivos")).scalar_one() == carregado_em


def test_reescrita_do_mes_remove_compra_que_sumiu_e_exclusao_tira_a_ja_carregada(engine):
    repo = FakeRepository()
    repo.publish(2026, 10, [compra("A"), compra("B"), compra("C")], itens=[["B", CNPJ_PREFEITURA, "1", "x", "1"]])
    run_sync(engine, repo)
    assert count(engine, "compras") == 3
    repo.publish(2026, 10, [compra("A"), compra("C", excluida="True")], version="v2")
    run_sync(engine, repo)
    with engine.connect() as conn:
        keys = [r[0] for r in conn.execute(text("select numero_controle_pncp from raw_comprasgov.compras"))]
    assert keys == ["A"]
    assert count(engine, "itens") == 0


def test_compra_que_mudou_de_mes_fica_com_o_arquivo_novo_e_sem_item_velho(engine):
    repo = FakeRepository()
    repo.publish(2026, 9, [compra("A")], itens=[["A", CNPJ_PREFEITURA, "1", "velho", "1"]])
    run_sync(engine, repo, since=date(2026, 9, 1))
    repo.publish(2026, 10, [compra("A")], itens=[["A", CNPJ_PREFEITURA, "2", "novo", "1"]])
    run_sync(engine, repo, since=date(2026, 9, 1))
    with engine.connect() as conn:
        origem = conn.execute(text("select arquivo_origem from raw_comprasgov.compras")).scalar_one()
        itens = [r[0] for r in conn.execute(text("select numero_item from raw_comprasgov.itens"))]
    assert origem == "2026_10" and itens == ["2"]


def test_download_truncado_nao_deixa_mes_pela_metade_nem_atualiza_o_controle(engine):
    repo = FakeRepository()
    repo.publish(2026, 10, [compra("A")], itens=[["A", CNPJ_PREFEITURA, "1", "x", "1"]])
    repo.truncate.add(cg.source_url("compra_item", 2026, 10))
    summary = run_sync(engine, repo)
    assert summary["falhas"] == ["2026_10"]
    assert count(engine, "compras") == 0 and count(engine, "arquivos") == 0
    repo.truncate.clear()
    run_sync(engine, repo)
    assert count(engine, "compras") == 1 and count(engine, "itens") == 1


def test_mes_inexistente_vira_indisponivel_e_dry_run_so_lista(engine):
    repo = FakeRepository()
    repo.publish(2026, 10, [compra("A")])
    summary = cg.sync(
        engine,
        date(2026, 10, 1),
        date(2026, 11, 1),
        {CNPJ_PREFEITURA},
        head=repo.head,
        download=repo.download,
        dry_run=True,
    )
    assert summary["baixados"] == ["2026_10"] and summary["indisponiveis"] == ["2026_11"]
    assert repo.downloads == [] and count(engine, "compras") == 0


def test_duplicata_de_chave_prefere_a_linha_atual(engine):
    repo = FakeRepository()
    old = compra("A", atual="False")
    old[4] = "objeto antigo"
    repo.publish(2026, 10, [compra("A"), old])
    run_sync(engine, repo)
    with engine.connect() as conn:
        assert conn.execute(text("select objeto_compra from raw_comprasgov.compras")).scalar_one() == "objeto A"


def test_mapeamento_traz_as_colunas_do_raw_pncp():
    row = {"numero_controle_PNCP": "X-1", "orgao_entidade_cnpj": "11.222.333/0001-81", "modalidade_id_pncp": "8"}
    mapped = cg.map_compra(row, "2026-12-01")
    assert mapped["numero_controle_pncp"] == "X-1" and mapped["cnpj_orgao"] == CNPJ_PREFEITURA
    assert mapped["modalidade_id"] == "8" and mapped["objeto_compra"] is None


def test_cnpjs_do_cadastro_vem_do_yml_e_dos_seeds_sem_cnpj_invalido(tmp_path):
    (tmp_path / "portals").mkdir()
    (tmp_path / "seeds").mkdir()
    (tmp_path / "portals" / "a-xx.yml").write_text(
        f"slug: a-xx\nano_inicial: 2023\ncnpj_prefeitura: '{CNPJ_PREFEITURA}'\n"
    )
    (tmp_path / "portals" / "b-xx.yml").write_text("slug: b-xx\nano_inicial: 2021\n")
    (tmp_path / "seeds" / "seed_a_xx_orgaos.csv").write_text(
        f"portal_slug,empresa_id,nome,cnpj\na-xx,2,FUNDO,{CNPJ_OUTRO}\na-xx,3,SEM,\n"
    )
    (tmp_path / "seeds" / "seed_a_xx_siconfi_orgaos.csv").write_text("portal_slug,poder_orgao\na-xx,1\n")
    assert cg.read_cnpjs(tmp_path / "portals", tmp_path / "seeds") == {CNPJ_PREFEITURA, CNPJ_OUTRO}
    assert cg.read_first_year(tmp_path / "portals") == 2021
    assert cg.month_range(date(2026, 11, 1), date(2027, 1, 1)) == [(2026, 11), (2026, 12), (2027, 1)]
