import csv
import io
import zipfile
from datetime import date
from pathlib import Path

import pytest
import yaml
from elt.extract import comprasgov as cg
from elt.load.comprasgov import ensure_comprasgov_tables
from sqlalchemy import text

CNPJ_PREFEITURA = "11222333000181"
CNPJ_OUTRO = "99888777000166"
IBGE_A = "3300001"
IBGE_B = "3300002"
IBGE_FORA = "3399999"
CNPJ_FORA_DO_CADASTRO = "55444333000122"

COMPRA_HEADER = [
    "numero_controle_PNCP",
    "orgao_entidade_cnpj",
    "orgao_entidade_esfera_id",
    "unidade_orgao_codigo_ibge",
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


def compra(key: str, ibge: str = IBGE_A, excluida: str = "False", atual: str = "True", esfera: str = "M") -> list[str]:
    return [
        key,
        CNPJ_PREFEITURA,
        esfera,
        ibge,
        "2026",
        "1",
        f"objeto {key}",
        "2026-10-02 10:00:00",
        "100.50000000",
        excluida,
        atual,
    ]


@pytest.fixture(autouse=True)
def clean_schema(engine):
    # trunca em vez de derrubar o schema: as views de staging do dbt dependem das tabelas
    ensure_comprasgov_tables(engine)
    with engine.begin() as conn:
        conn.execute(
            text(
                "truncate raw_comprasgov.compras, raw_comprasgov.itens, raw_comprasgov.itens_resultados, raw_comprasgov.arquivos"
            )
        )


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


def run_sync(engine, repo, cod_ibges=(IBGE_A, IBGE_B), since=date(2026, 10, 1), until=date(2026, 10, 1)):
    return cg.sync(engine, since, until, set(cod_ibges), head=repo.head, download=repo.download)


def count(engine, table):
    with engine.connect() as conn:
        return conn.execute(text(f'select count(*) from raw_comprasgov."{table}"')).scalar_one()


def test_filtra_por_municipio_e_esfera_exclui_excluida_e_descarta_item_e_resultado_orfaos(engine):
    repo = FakeRepository()
    repo.publish(
        2026,
        10,
        [
            compra("A"),
            compra("B", ibge=IBGE_FORA),
            compra("C", excluida="True"),
            compra("D", ibge=IBGE_B),
            compra("E", esfera="E"),
            compra("F", esfera="F"),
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
    assert keys == ["A", "D"]  # E (estadual) e F (federal) ficam de fora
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


def test_cod_ibge_do_cadastro_vem_do_yml_e_ignora_codigo_invalido(tmp_path):
    (tmp_path / "a-xx.yml").write_text(f"slug: a-xx\nano_inicial: 2023\ncod_ibge: {IBGE_A}\n")
    (tmp_path / "b-xx.yml").write_text("slug: b-xx\nano_inicial: 2021\ncod_ibge: 33\n")
    assert cg.read_cod_ibges(tmp_path) == {IBGE_A}
    assert cg.read_first_year(tmp_path) == 2021
    assert cg.month_range(date(2026, 11, 1), date(2027, 1, 1)) == [(2026, 11), (2026, 12), (2027, 1)]


def test_ibge_vazio_ou_de_seis_digitos_e_descartado_e_contado(engine):
    repo = FakeRepository()
    repo.publish(2026, 10, [compra("A"), compra("G", ibge=""), compra("H", ibge="330000")])
    run_sync(engine, repo)
    assert count(engine, "compras") == 1
    with engine.connect() as conn:
        assert conn.execute(text("select cod_ibge from raw_comprasgov.compras")).scalar_one() == IBGE_A
    counts = cg.load_month(
        engine,
        2026,
        10,
        {IBGE_A},
        {cg.source_url(k, 2026, 10): repo.head(cg.source_url(k, 2026, 10)) for k in cg.FILE_KINDS},
        repo.download,
        Path(__import__("tempfile").mkdtemp()),
    )
    assert counts["ibge_invalido"] == 2


def test_todo_municipio_do_cadastro_tem_cod_ibge_de_sete_digitos():
    codes = [
        str((yaml.safe_load(path.read_text(encoding="utf-8")) or {}).get("cod_ibge") or "")
        for path in sorted(cg.PORTALS_DIR.glob("*.yml"))
    ]
    assert codes and all(len(code) == 7 and code.isdigit() for code in codes)


def test_municipio_novo_reabre_o_mes_e_carga_restrita_nao_apaga_as_outras_cidades(engine):
    repo = FakeRepository()
    repo.publish(2026, 10, [compra("A"), compra("D", ibge=IBGE_B)])
    run_sync(engine, repo, cod_ibges=(IBGE_A,))
    assert count(engine, "compras") == 1
    summary = run_sync(engine, repo, cod_ibges=(IBGE_A, IBGE_B))
    assert summary["baixados"] == ["2026_10"] and count(engine, "compras") == 2
    repo.publish(2026, 10, [compra("A"), compra("D", ibge=IBGE_B)], version="v2")
    run_sync(engine, repo, cod_ibges=(IBGE_A,))
    assert count(engine, "compras") == 2


def test_head_com_erro_de_rede_vira_falha_do_mes_e_nao_derruba_os_outros(engine):
    repo = FakeRepository()
    repo.publish(2026, 9, [compra("A")])
    repo.publish(2026, 10, [compra("B")])
    broken = cg.source_url("compra", 2026, 9)

    def head(url):
        if url == broken:
            raise ConnectionError("sem rede")
        return repo.head(url)

    summary = cg.sync(engine, date(2026, 9, 1), date(2026, 11, 1), {IBGE_A}, head=head, download=repo.download)
    assert summary["falhas"] == ["2026_09"]
    assert summary["baixados"] == ["2026_10"] and summary["indisponiveis"] == ["2026_11"]
    assert count(engine, "compras") == 1
