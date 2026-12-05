"""Cadastro de município novo: slug `nome-uf`, brasão pelo Wikidata, seed e yml idempotentes."""

import csv
from pathlib import Path
from unittest.mock import MagicMock, patch

import pytest
import yaml

from elt.core.config import PortalConfig, resolve_raw_schema
from elt.scripts import preencher_regiao_portais as preencher
from elt.scripts import registrar_municipio as rm

COD_IBGE = 1234567
PAGINA_COMMONS = "https://commons.wikimedia.org/wiki/File:Brasao_exemplo.svg"


def _resp(status: int = 200, json_body=None, content: bytes = b"") -> MagicMock:
    resp = MagicMock()
    resp.status_code = status
    resp.json.return_value = json_body
    resp.content = content
    return resp


def _ibge(nome: str = "Cidade Exemplo", uf: str = "ZZ", regiao: str = "Região Exemplo") -> MagicMock:
    return _resp(
        json_body=[
            {"id": COD_IBGE, "nome": nome, "microrregiao": {"mesorregiao": {"nome": regiao, "UF": {"sigla": uf}}}}
        ]
    )


def _wikidata(file_name: str | None = "Brasao_exemplo.svg") -> MagicMock:
    bindings = (
        [{"image": {"value": f"http://commons.wikimedia.org/wiki/Special:FilePath/{file_name}"}}] if file_name else []
    )
    return _resp(json_body={"results": {"bindings": bindings}})


@pytest.fixture(autouse=True)
def sem_espera_do_wikimedia(monkeypatch):
    """Sem sleep real e com o intervalo mínimo zerado: os testes não esperam o throttle do Wikimedia."""
    esperas: list[float] = []
    monkeypatch.setattr(rm.time, "sleep", esperas.append)
    monkeypatch.setattr(rm, "_ultima_chamada_wikimedia", 0.0)
    return esperas


@pytest.fixture
def paths(tmp_path: Path) -> dict:
    seed = tmp_path / "seed_portais.csv"
    seed.write_text(
        ",".join(rm.SEED_COLUMNS)
        + "\nantigo_prefeitura,Prefeitura Antiga,ZZ,,,ANTIGA,2020,1,brasao-antigo.png,true,,,,[],7654321,false,,,,,,,\n",
        encoding="utf-8",
    )
    return {"seed_path": seed, "portals_dir": tmp_path / "portals", "brasoes_dir": tmp_path / "public" / "brasoes"}


def _run(paths: dict, *, ibge=None, wikidata=None, download=b"<svg/>", dry_run=False) -> dict:
    responses = [ibge or _ibge(), wikidata or _wikidata()]
    if download is not None:
        responses.append(_resp(content=download))
    (paths["portals_dir"]).mkdir(exist_ok=True)
    with patch.object(rm.requests, "get", side_effect=responses) as get:
        summary = rm.registrar(COD_IBGE, dry_run=dry_run, **paths)
    return {**summary, "calls": get.call_count}


def _seed_rows(paths: dict) -> list[dict]:
    with open(paths["seed_path"], newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


@pytest.mark.parametrize(
    ("nome", "uf", "esperado"),
    [
        ("Santa Bárbara d'Oeste", "SP", "santa-barbara-doeste-sp"),
        ("São João del-Rei", "MG", "sao-joao-del-rei-mg"),
        ("Cidade Exemplo", "ZZ", "cidade-exemplo-zz"),
    ],
)
def test_slug_normaliza_acento_espaco_e_apostrofo(nome, uf, esperado):
    assert rm.build_slug(nome, uf) == esperado


def test_homonimos_em_ufs_diferentes_tem_slugs_distintos():
    assert rm.build_slug("Bom Jesus", "RJ") != rm.build_slug("Bom Jesus", "PI")


def test_municipio_novo_com_brasao_grava_seed_yml_e_arquivo(paths):
    resumo = _run(paths)

    assert resumo["slug"] == "cidade-exemplo-zz"
    assert resumo["acao"] == "criado"
    linha = next(r for r in _seed_rows(paths) if r["portal_slug"] == "cidade-exemplo-zz")
    assert linha["brasao_asset"] == "brasoes/cidade-exemplo-zz.svg"
    assert linha["brasao_fonte_url"] == PAGINA_COMMONS
    assert linha["cod_ibge"] == str(COD_IBGE)
    assert linha["regiao"] == "Região Exemplo"
    assert linha["ano_inicial"] == "2020"  # herdado do seed existente, sem ano fixo no código
    assert (paths["brasoes_dir"] / "cidade-exemplo-zz.svg").read_bytes() == b"<svg/>"
    yml = yaml.safe_load((paths["portals_dir"] / "cidade-exemplo-zz.yml").read_text(encoding="utf-8"))
    assert yml["provider"] == ""
    assert yml["assets"] == {"brasao": "brasoes/cidade-exemplo-zz.svg"}
    # linha antiga intacta
    assert (
        next(r for r in _seed_rows(paths) if r["portal_slug"] == "antigo_prefeitura")["brasao_asset"]
        == "brasao-antigo.png"
    )


def test_sem_brasao_no_wikidata_cria_cadastro_sem_falhar(paths):
    resumo = _run(paths, wikidata=_wikidata(None), download=None)

    assert resumo["acao"] == "criado"
    linha = next(r for r in _seed_rows(paths) if r["portal_slug"] == "cidade-exemplo-zz")
    assert linha["brasao_asset"] == "" and linha["brasao_fonte_url"] == ""
    yml = yaml.safe_load((paths["portals_dir"] / "cidade-exemplo-zz.yml").read_text(encoding="utf-8"))
    assert yml["assets"] == {}


def test_repeticao_nao_duplica_nem_baixa_de_novo(paths):
    _run(paths)
    antes = paths["seed_path"].read_text(encoding="utf-8")

    resumo = _run(paths, download=None)

    assert resumo["acao"] == "sem_mudanca"
    assert resumo["calls"] == 2  # só IBGE e Wikidata, nenhum download
    assert paths["seed_path"].read_text(encoding="utf-8") == antes
    assert sum(r["portal_slug"] == "cidade-exemplo-zz" for r in _seed_rows(paths)) == 1


def test_repeticao_sem_p94_mantem_brasao_guardado(paths):
    _run(paths)

    resumo = _run(paths, wikidata=_wikidata(None), download=None)

    assert resumo["acao"] == "sem_mudanca"
    linha = next(r for r in _seed_rows(paths) if r["portal_slug"] == "cidade-exemplo-zz")
    assert linha["brasao_asset"] == "brasoes/cidade-exemplo-zz.svg"
    assert (paths["brasoes_dir"] / "cidade-exemplo-zz.svg").exists()


def test_repeticao_com_fonte_nova_baixa_e_atualiza(paths):
    _run(paths)

    resumo = _run(paths, wikidata=_wikidata("Outro_brasao.png"), download=b"png")

    assert resumo["acao"] == "brasao_atualizado"
    linha = next(r for r in _seed_rows(paths) if r["portal_slug"] == "cidade-exemplo-zz")
    assert linha["brasao_asset"] == "brasoes/cidade-exemplo-zz.png"
    assert linha["brasao_fonte_url"].endswith("File:Outro_brasao.png")
    assert not (paths["brasoes_dir"] / "cidade-exemplo-zz.svg").exists()


def test_arquivo_sumido_e_baixado_de_novo(paths):
    _run(paths)
    (paths["brasoes_dir"] / "cidade-exemplo-zz.svg").unlink()

    resumo = _run(paths)

    assert resumo["acao"] == "brasao_atualizado"
    assert (paths["brasoes_dir"] / "cidade-exemplo-zz.svg").exists()


def test_dry_run_nao_grava_nada(paths):
    antes = paths["seed_path"].read_text(encoding="utf-8")

    resumo = _run(paths, dry_run=True, download=None)

    assert resumo["slug"] == "cidade-exemplo-zz"
    assert paths["seed_path"].read_text(encoding="utf-8") == antes
    assert not paths["brasoes_dir"].exists()
    assert not list(paths["portals_dir"].glob("*.yml"))


def test_codigo_inexistente_nao_grava_e_falha(paths):
    antes = paths["seed_path"].read_text(encoding="utf-8")
    with patch.object(rm.requests, "get", return_value=_resp(json_body=[])):
        with pytest.raises(rm.ErroRegistroMunicipio, match="não existe"):
            rm.registrar(COD_IBGE, **paths)
    assert paths["seed_path"].read_text(encoding="utf-8") == antes


def test_api_do_ibge_fora_do_ar_falha_sem_gravar(paths):
    with patch.object(rm.requests, "get", return_value=_resp(status=503)):
        with pytest.raises(rm.ErroRegistroMunicipio, match="503"):
            rm.registrar(COD_IBGE, **paths)


def test_main_devolve_saida_diferente_de_zero_em_erro(capsys):
    with patch.object(rm, "registrar", side_effect=rm.ErroRegistroMunicipio("falhou")):
        assert rm.main(["--cod-ibge", "1"]) == 1
    assert "falhou" in capsys.readouterr().err


def test_codigo_ja_cadastrado_com_outro_slug_e_recusado(paths):
    texto = paths["seed_path"].read_text(encoding="utf-8").replace("7654321", str(COD_IBGE))
    paths["seed_path"].write_text(texto, encoding="utf-8")
    with patch.object(rm.requests, "get", side_effect=[_ibge(), _wikidata()]):
        with pytest.raises(rm.ErroRegistroMunicipio, match="antigo_prefeitura"):
            rm.registrar(COD_IBGE, **paths)


def test_portal_sem_provider_carrega_e_nao_tem_schema_raw(tmp_path):
    dados = rm.build_portal_yml(rm.Municipio(COD_IBGE, "Cidade Exemplo", "ZZ"), "2020", "")
    portais = tmp_path / "portals"
    portais.mkdir()
    (portais / "cidade-exemplo-zz.yml").write_text(yaml.safe_dump(dados), encoding="utf-8")
    config = PortalConfig(**yaml.safe_load((portais / "cidade-exemplo-zz.yml").read_text()))

    assert config.provider == ""
    with pytest.raises(ValueError, match="não tem provedor"):
        resolve_raw_schema(config)


def test_portal_config_exige_cod_ibge():
    with pytest.raises(TypeError, match="cod_ibge"):
        PortalConfig(
            slug="x", display_name="X", uf="ZZ", portal_url="", base_host="", cidade_clean="X",
            ano_inicial=2020, empresa_padrao="", assets={},
        )  # fmt: skip


def test_yml_ausente_com_seed_existente_e_recriado(paths):
    _run(paths)
    (paths["portals_dir"] / "cidade-exemplo-zz.yml").unlink()

    resumo = _run(paths, download=None)

    assert resumo["acao"] == "yml_recriado"
    yml = yaml.safe_load((paths["portals_dir"] / "cidade-exemplo-zz.yml").read_text(encoding="utf-8"))
    assert yml["assets"] == {"brasao": "brasoes/cidade-exemplo-zz.svg"}


# --- Modo em lote (mesorregião e vários códigos), API do IBGE e Wikidata mockadas ---

MESORREGIAO_ID = 9901
COD_ALFA, COD_BETA, COD_GAMA = 1100001, 1100002, 1100003


def _item_ibge(cod: int, nome: str) -> dict:
    return {"id": cod, "nome": nome, "microrregiao": {"mesorregiao": {"UF": {"sigla": "ZZ"}}}}


def _populacao_body(populacoes: dict[int, int]) -> list:
    series = [{"localidade": {"id": str(cod)}, "serie": {"2000": str(pop)}} for cod, pop in populacoes.items()]
    return [{"resultados": [{"series": series}]}]


def _roteador(
    municipios: dict[int, str],
    *,
    mesorregiao: list[int] | None = None,
    populacoes: dict[int, int] | None = None,
    sem_brasao: frozenset[int] = frozenset(),
    wikidata_fora_para: frozenset[int] = frozenset(),
    download_fora_para: frozenset[int] = frozenset(),
    wikidata_status_fora: int = 503,
    wikidata_cabecalhos: dict[str, str] | None = None,
):
    """`requests.get` falso: roteia por URL e conta as chamadas por destino."""
    chamadas: list[str] = []

    def _get(url, params=None, **_kwargs):
        chamadas.append(url)
        if url.endswith(f"/mesorregioes/{MESORREGIAO_ID}/municipios"):
            return _resp(json_body=[_item_ibge(c, municipios[c]) for c in (mesorregiao or [])])
        if "/localidades/municipios/" in url:
            cod = int(url.rsplit("/", 1)[-1])
            return _resp(json_body=[_item_ibge(cod, municipios[cod])] if cod in municipios else [])
        if "/agregados/" in url:
            if populacoes is None:
                return _resp(status=500)
            return _resp(json_body=_populacao_body(populacoes))
        if "wikidata" in url:
            cod = next(int(c) for c in (params or {})["query"].split('"') if c.isdigit() and len(c) == 7)
            if cod in wikidata_fora_para:
                resposta = _resp(status=wikidata_status_fora)
                resposta.headers = wikidata_cabecalhos or {}
                return resposta
            return _wikidata(None if cod in sem_brasao else f"Brasao_{cod}.svg")
        if any(str(cod) in url for cod in download_fora_para):
            return _resp(status=503)
        return _resp(content=b"<svg/>")

    return _get, chamadas


MUNICIPIOS = {COD_ALFA: "Cidade Alfa", COD_BETA: "Cidade Beta", COD_GAMA: "Cidade Gama"}


def _lote(paths: dict, router, **kwargs):
    paths["portals_dir"].mkdir(exist_ok=True)
    get, chamadas = router
    with patch.object(rm.requests, "get", side_effect=get):
        return rm.registrar_lote(**paths, **kwargs), chamadas


def _por_slug(resultados: list) -> dict:
    return {r.slug: r for r in resultados}


def test_lote_por_mesorregiao_cadastra_todos_e_grava_seed_yml_e_brasao(paths):
    router = _roteador(
        MUNICIPIOS,
        mesorregiao=[COD_ALFA, COD_BETA, COD_GAMA],
        populacoes={COD_ALFA: 11034, COD_BETA: 101041, COD_GAMA: 7336},
        sem_brasao={COD_GAMA},
    )

    resultados, chamadas = _lote(paths, router, mesorregiao_id=MESORREGIAO_ID)

    por_slug = _por_slug(resultados)
    assert [r.status for r in resultados] == ["criado"] * 3
    assert por_slug["cidade-alfa-zz"].populacao == 11034
    assert por_slug["cidade-alfa-zz"].tem_brasao is True
    assert por_slug["cidade-gama-zz"].tem_brasao is False
    assert {r["portal_slug"] for r in _seed_rows(paths)} == {"antigo_prefeitura", *por_slug}
    yml = yaml.safe_load((paths["portals_dir"] / "cidade-beta-zz.yml").read_text(encoding="utf-8"))
    assert yml["cod_ibge"] == COD_BETA and yml["provider"] == ""
    assert (paths["brasoes_dir"] / "cidade-alfa-zz.svg").exists()
    # A mesorregião já traz nome e UF: nenhuma chamada municipio por municipio ao IBGE.
    assert not [c for c in chamadas if "/localidades/municipios/" in c]


def test_lote_dry_run_imprime_tudo_e_nao_grava(paths):
    antes = paths["seed_path"].read_text(encoding="utf-8")
    router = _roteador(MUNICIPIOS, mesorregiao=[COD_ALFA, COD_BETA], populacoes={COD_ALFA: 10, COD_BETA: 20})

    resultados, _ = _lote(paths, router, mesorregiao_id=MESORREGIAO_ID, dry_run=True)

    assert [r.status for r in resultados] == ["a_criar", "a_criar"]
    assert all(r.tem_brasao for r in resultados)
    assert paths["seed_path"].read_text(encoding="utf-8") == antes
    assert not paths["brasoes_dir"].exists()
    assert not list(paths["portals_dir"].glob("*.yml"))


def test_lote_repetido_pula_tudo_sem_regravar_nem_baixar_de_novo(paths):
    router = _roteador(MUNICIPIOS, mesorregiao=[COD_ALFA, COD_BETA], populacoes={})
    _lote(paths, router, mesorregiao_id=MESORREGIAO_ID)
    seed_depois_do_primeiro = paths["seed_path"].read_text(encoding="utf-8")
    yml_antes = {p.name: p.read_text(encoding="utf-8") for p in paths["portals_dir"].glob("*.yml")}

    segunda_rodada = _roteador(MUNICIPIOS, mesorregiao=[COD_ALFA, COD_BETA], populacoes={})
    resultados, chamadas = _lote(paths, segunda_rodada, mesorregiao_id=MESORREGIAO_ID)

    assert [r.status for r in resultados] == ["ja_cadastrado"] * 2
    assert paths["seed_path"].read_text(encoding="utf-8") == seed_depois_do_primeiro
    assert {p.name: p.read_text(encoding="utf-8") for p in paths["portals_dir"].glob("*.yml")} == yml_antes
    assert not [c for c in chamadas if "wikidata" in c or "Special:FilePath" in c]


def test_lote_pula_codigo_ja_cadastrado_com_outro_slug_sem_tocar_no_cadastro(paths):
    # O tenant antigo guarda o código sob outro slug (como os tenants anteriores à regra `nome-uf`).
    texto = paths["seed_path"].read_text(encoding="utf-8").replace("7654321", str(COD_BETA))
    paths["seed_path"].write_text(texto, encoding="utf-8")
    router = _roteador(MUNICIPIOS, mesorregiao=[COD_ALFA, COD_BETA], populacoes={})

    resultados, _ = _lote(paths, router, mesorregiao_id=MESORREGIAO_ID)

    por_slug = _por_slug(resultados)
    assert por_slug["cidade-beta-zz"].status == "conflito_slug"
    assert "antigo_prefeitura" in por_slug["cidade-beta-zz"].detalhe
    assert por_slug["cidade-alfa-zz"].status == "criado"
    assert not (paths["portals_dir"] / "cidade-beta-zz.yml").exists()
    assert "cidade-beta-zz" not in {r["portal_slug"] for r in _seed_rows(paths)}
    antigo = next(r for r in _seed_rows(paths) if r["portal_slug"] == "antigo_prefeitura")
    assert antigo["brasao_asset"] == "brasao-antigo.png"


def test_lote_tolera_falha_parcial_e_continua_com_os_demais(paths):
    router = _roteador(
        MUNICIPIOS,
        mesorregiao=[COD_ALFA, COD_BETA, COD_GAMA],
        populacoes={},
        download_fora_para={COD_BETA},
    )

    resultados, _ = _lote(paths, router, mesorregiao_id=MESORREGIAO_ID)

    por_slug = _por_slug(resultados)
    assert por_slug["cidade-beta-zz"].status == "erro"
    assert "503" in por_slug["cidade-beta-zz"].detalhe
    assert por_slug["cidade-alfa-zz"].status == por_slug["cidade-gama-zz"].status == "criado"
    assert "cidade-beta-zz" not in {r["portal_slug"] for r in _seed_rows(paths)}


def test_lote_com_varios_codigos_une_com_a_mesorregiao_sem_duplicar_e_marca_codigo_inexistente(paths):
    router = _roteador(MUNICIPIOS, mesorregiao=[COD_ALFA], populacoes={})

    resultados, _ = _lote(paths, router, mesorregiao_id=MESORREGIAO_ID, cod_ibge_list=[COD_ALFA, COD_GAMA, 1999999])

    assert [(r.cod_ibge, r.status) for r in resultados] == [
        (COD_ALFA, "criado"),
        (COD_GAMA, "criado"),
        (1999999, "erro"),
    ]
    assert "não existe" in resultados[-1].detalhe


def test_lote_so_com_codigos_nao_chama_a_mesorregiao(paths):
    router = _roteador(MUNICIPIOS, populacoes={COD_BETA: 5})

    resultados, chamadas = _lote(paths, router, cod_ibge_list=[COD_BETA])

    assert resultados[0].populacao == 5
    assert not [c for c in chamadas if "/mesorregioes/" in c]


def test_populacao_indisponivel_nao_derruba_o_lote(paths):
    router = _roteador(MUNICIPIOS, mesorregiao=[COD_ALFA], populacoes=None)

    resultados, _ = _lote(paths, router, mesorregiao_id=MESORREGIAO_ID)

    assert resultados[0].status == "criado"
    assert resultados[0].populacao is None


def test_mesorregiao_inexistente_aborta_sem_gravar(paths):
    antes = paths["seed_path"].read_text(encoding="utf-8")
    with patch.object(rm.requests, "get", return_value=_resp(json_body=[])):
        with pytest.raises(rm.ErroRegistroMunicipio, match="Mesorregião"):
            rm.registrar_lote(mesorregiao_id=MESORREGIAO_ID, **paths)
    assert paths["seed_path"].read_text(encoding="utf-8") == antes


def test_tabela_traz_slug_nome_codigo_populacao_brasao_e_status():
    tabela = rm.format_batch_table(
        [
            rm.BatchResult(COD_ALFA, "Cidade Alfa", "cidade-alfa-zz", 11034, True, "a_criar"),
            rm.BatchResult(COD_BETA, "Cidade Beta", "cidade-beta-zz", None, None, "conflito_slug", "já cadastrado"),
        ]
    )

    cabecalho, primeira, segunda = tabela.splitlines()
    assert cabecalho.split() == ["slug", "nome", "cod_ibge", "populacao", "brasao", "status", "detalhe"]
    assert "cidade-alfa-zz" in primeira and "11.034" in primeira and "sim" in primeira and "a_criar" in primeira
    assert "n/d" in segunda and "conflito_slug" in segunda


def test_main_em_lote_imprime_tabela_e_sai_com_erro_se_algum_falhou(capsys):
    resultados = [
        rm.BatchResult(COD_ALFA, "Cidade Alfa", "cidade-alfa-zz", None, True, "criado"),
        rm.BatchResult(COD_BETA, "", "", None, None, "erro", "falhou"),
    ]
    with patch.object(rm, "registrar_lote", return_value=resultados) as batch:
        codigo = rm.main(["--mesorregiao", str(MESORREGIAO_ID), "--cod-ibge", "1", "2", "--dry-run"])

    assert codigo == 1
    assert batch.call_args.kwargs == {
        "cod_ibge_list": [1, 2],
        "mesorregiao_id": MESORREGIAO_ID,
        "dry_run": True,
        "populacao_maxima": None,
        "populacao_minima": None,
        "completar_brasoes": False,
    }
    assert "[dry-run: nada gravado]" in capsys.readouterr().out


def test_main_exige_codigo_ou_mesorregiao():
    with pytest.raises(SystemExit):
        rm.main([])


def test_dry_run_marca_conflito_de_slug_entre_municipios_do_mesmo_lote(paths):
    homonimo = 1100009
    router = _roteador(
        {**MUNICIPIOS, homonimo: "Cidade Alfa"},
        mesorregiao=[COD_ALFA, homonimo, COD_BETA],
        populacoes={},
    )

    resultados, _ = _lote(paths, router, mesorregiao_id=MESORREGIAO_ID, dry_run=True)

    assert [(r.cod_ibge, r.status) for r in resultados] == [
        (COD_ALFA, "a_criar"),
        (homonimo, "conflito_slug"),
        (COD_BETA, "a_criar"),
    ]
    assert f"código {COD_ALFA}" in resultados[1].detalhe


def test_dry_run_marca_codigo_repetido_no_lote_e_grava_so_um_na_execucao_real(paths):
    router = _roteador(MUNICIPIOS, mesorregiao=[COD_ALFA, COD_ALFA], populacoes={})

    dry, _ = _lote(paths, router, mesorregiao_id=MESORREGIAO_ID, dry_run=True)
    real, _ = _lote(
        paths, _roteador(MUNICIPIOS, mesorregiao=[COD_ALFA, COD_ALFA], populacoes={}), mesorregiao_id=MESORREGIAO_ID
    )

    assert [r.status for r in dry] == ["a_criar", "conflito_slug"]
    assert "repetido no lote" in dry[1].detalhe
    assert [r.status for r in real] == ["criado", "ja_cadastrado"]
    assert [r["portal_slug"] for r in _seed_rows(paths)].count("cidade-alfa-zz") == 1


def test_municipio_com_erro_nao_toma_o_slug_do_lote(paths):
    homonimo = 1100009
    router = _roteador(
        {**MUNICIPIOS, homonimo: "Cidade Alfa"},
        mesorregiao=[COD_ALFA, homonimo],
        populacoes={},
        download_fora_para=frozenset({COD_ALFA}),
    )

    resultados, _ = _lote(paths, router, mesorregiao_id=MESORREGIAO_ID)

    assert [(r.cod_ibge, r.status) for r in resultados] == [(COD_ALFA, "erro"), (homonimo, "criado")]


def test_seed_novo_nasce_sem_slugs_legados_e_a_releitura_preserva_o_que_ja_existe(tmp_path):
    municipio = rm.Municipio(cod_ibge=COD_IBGE, nome="Cidade Exemplo", uf="ZZ")
    seed = tmp_path / "seed_portais.csv"
    existente = {**rm.build_seed_row(municipio, "2020", "", ""), "slugs_legados": "exemplo;cidade-exemplo"}

    rm.write_seed(seed, [existente])

    assert rm.build_seed_row(municipio, "2020", "", "")["slugs_legados"] == ""
    assert rm.read_seed(seed)[0]["slugs_legados"] == "exemplo;cidade-exemplo"


def test_lote_com_corte_adia_a_grande_e_nao_grava_nada_dela(paths):
    router = _roteador(
        MUNICIPIOS,
        mesorregiao=[COD_ALFA, COD_BETA, COD_GAMA],
        populacoes={COD_ALFA: 11034, COD_BETA: 200001, COD_GAMA: 200000},
    )

    resultados, _ = _lote(paths, router, mesorregiao_id=MESORREGIAO_ID, populacao_maxima=200000)

    assert {r.slug: r.status for r in resultados} == {
        "cidade-alfa-zz": "criado",
        "cidade-beta-zz": "adiada_grande",
        "cidade-gama-zz": "criado",
    }
    assert "cidade-beta-zz" not in {r["portal_slug"] for r in _seed_rows(paths)}
    assert not (paths["portals_dir"] / "cidade-beta-zz.yml").exists()
    assert not (paths["brasoes_dir"] / "cidade-beta-zz.svg").exists()


def test_lote_com_corte_em_dry_run_marca_adiada_grande_sem_gravar(paths):
    router = _roteador(MUNICIPIOS, mesorregiao=[COD_ALFA, COD_BETA], populacoes={COD_ALFA: 10, COD_BETA: 500})
    antes = paths["seed_path"].read_text(encoding="utf-8")

    resultados, _ = _lote(paths, router, mesorregiao_id=MESORREGIAO_ID, dry_run=True, populacao_maxima=100)

    assert [r.status for r in resultados] == ["a_criar", "adiada_grande"]
    assert paths["seed_path"].read_text(encoding="utf-8") == antes


def test_lote_com_piso_deixa_de_fora_as_menores(paths):
    router = _roteador(MUNICIPIOS, mesorregiao=[COD_ALFA, COD_BETA], populacoes={COD_ALFA: 10, COD_BETA: 500})

    resultados, _ = _lote(paths, router, mesorregiao_id=MESORREGIAO_ID, populacao_minima=100)

    assert [r.status for r in resultados] == ["abaixo_do_piso", "criado"]


def test_lote_com_corte_e_populacao_indisponivel_vira_erro_sem_gravar(paths):
    router = _roteador(MUNICIPIOS, mesorregiao=[COD_ALFA], populacoes=None)

    resultados, _ = _lote(paths, router, mesorregiao_id=MESORREGIAO_ID, populacao_maxima=100)

    assert resultados[0].status == "erro"
    assert "cidade-alfa-zz" not in {r["portal_slug"] for r in _seed_rows(paths)}


def test_lote_com_corte_repetido_continua_idempotente(paths):
    router = _roteador(MUNICIPIOS, mesorregiao=[COD_ALFA, COD_BETA], populacoes={COD_ALFA: 10, COD_BETA: 500})
    _lote(paths, router, mesorregiao_id=MESORREGIAO_ID, populacao_maxima=100)

    resultados, _ = _lote(paths, router, mesorregiao_id=MESORREGIAO_ID, populacao_maxima=100)

    assert [r.status for r in resultados] == ["ja_cadastrado", "adiada_grande"]


def test_lote_rejeita_piso_maior_que_o_corte_sem_gravar(paths):
    router = _roteador(MUNICIPIOS, mesorregiao=[COD_ALFA], populacoes={COD_ALFA: 10})

    with pytest.raises(rm.ErroRegistroMunicipio, match="mínima"):
        _lote(paths, router, mesorregiao_id=MESORREGIAO_ID, populacao_minima=200, populacao_maxima=100)

    assert "cidade-alfa-zz" not in {r["portal_slug"] for r in _seed_rows(paths)}


def test_wikidata_429_repete_respeitando_o_retry_after_e_depois_acha_o_brasao(paths, sem_espera_do_wikimedia):
    respostas = iter([429, 429, 200])
    cabecalhos_usados: list[dict] = []
    get, _ = _roteador(MUNICIPIOS, mesorregiao=[COD_ALFA], populacoes={COD_ALFA: 10})

    def _get(url, params=None, headers=None, **kwargs):
        if "wikidata" in url:
            cabecalhos_usados.append(headers)
            status = next(respostas)
            if status != 200:
                resposta = _resp(status=status)
                resposta.headers = {"Retry-After": "7"}
                return resposta
        return get(url, params=params, **kwargs)

    paths["portals_dir"].mkdir(exist_ok=True)
    with patch.object(rm.requests, "get", side_effect=_get):
        resultados = rm.registrar_lote(mesorregiao_id=MESORREGIAO_ID, **paths)

    assert [(r.status, r.tem_brasao, r.detalhe) for r in resultados] == [("criado", True, "")]
    assert sem_espera_do_wikimedia.count(7.0) == 2  # a espera veio do Retry-After, não do backoff
    assert all(h["User-Agent"].startswith("TransparenciaPortal/") for h in cabecalhos_usados)
    assert all("Mozilla" not in h["User-Agent"] for h in cabecalhos_usados)


def test_wikidata_429_persistente_cadastra_com_selo_neutro_e_avisa_na_linha(paths):
    router = _roteador(
        MUNICIPIOS,
        mesorregiao=[COD_ALFA, COD_BETA],
        populacoes={COD_ALFA: 10, COD_BETA: 20},
        wikidata_fora_para=frozenset({COD_ALFA, COD_BETA}),
        wikidata_status_fora=429,
    )

    resultados, chamadas = _lote(paths, router, mesorregiao_id=MESORREGIAO_ID, dry_run=True)

    assert [(r.status, r.tem_brasao) for r in resultados] == [("a_criar", False), ("a_criar", False)]
    assert all("selo neutro" in r.detalhe for r in resultados)
    assert len([c for c in chamadas if "wikidata" in c]) == 2 * rm.WIKIMEDIA_MAX_ATTEMPTS


def test_selo_neutro_por_429_grava_o_cadastro_sem_brasao_e_o_completar_busca_so_o_brasao(paths):
    indisponivel = _roteador(
        MUNICIPIOS,
        mesorregiao=[COD_ALFA],
        populacoes={COD_ALFA: 10},
        wikidata_fora_para=frozenset({COD_ALFA}),
        wikidata_status_fora=429,
    )
    primeira, _ = _lote(paths, indisponivel, mesorregiao_id=MESORREGIAO_ID)
    assert primeira[0].status == "criado" and primeira[0].tem_brasao is False
    assert _seed_rows(paths)[-1]["brasao_asset"] == ""

    repetida, _ = _lote(
        paths, _roteador(MUNICIPIOS, mesorregiao=[COD_ALFA], populacoes={COD_ALFA: 10}), mesorregiao_id=MESORREGIAO_ID
    )
    assert repetida[0].status == "ja_cadastrado"  # sem a opção, nada é regravado

    completada, _ = _lote(
        paths,
        _roteador(MUNICIPIOS, mesorregiao=[COD_ALFA], populacoes={COD_ALFA: 10}),
        mesorregiao_id=MESORREGIAO_ID,
        completar_brasoes=True,
    )
    assert completada[0].tem_brasao is True
    assert (paths["brasoes_dir"] / "cidade-alfa-zz.svg").exists()
    assert _seed_rows(paths)[-1]["brasao_asset"].endswith("cidade-alfa-zz.svg")


def test_chamadas_ao_wikimedia_respeitam_o_intervalo_minimo_entre_elas(paths, monkeypatch, sem_espera_do_wikimedia):
    monkeypatch.setattr(rm.time, "monotonic", lambda: 100.0)
    monkeypatch.setattr(rm, "_ultima_chamada_wikimedia", 99.5)
    router = _roteador(MUNICIPIOS, mesorregiao=[COD_ALFA, COD_BETA], populacoes={COD_ALFA: 1, COD_BETA: 2})

    _lote(paths, router, mesorregiao_id=MESORREGIAO_ID, dry_run=True)

    # Uma consulta por cidade, uma atrás da outra: a primeira espera a folga e a seguinte o intervalo inteiro.
    assert sem_espera_do_wikimedia == [rm.WIKIMEDIA_MIN_INTERVAL_SECONDS - 0.5, rm.WIKIMEDIA_MIN_INTERVAL_SECONDS]


def test_municipio_sem_mesorregiao_no_ibge_grava_regiao_vazia_e_avisa(paths, caplog):
    _run(paths, ibge=_ibge(regiao=""))

    assert next(r for r in _seed_rows(paths) if r["portal_slug"] == "cidade-exemplo-zz")["regiao"] == ""
    assert "mesorregião" in caplog.text


def test_carga_unica_preenche_so_vazios_e_e_idempotente(tmp_path):
    seed = tmp_path / "seed.csv"
    rm.write_seed(
        seed,
        [
            {**{c: "" for c in rm.SEED_COLUMNS}, "portal_slug": "a-zz", "cod_ibge": "1234567"},
            {
                **{c: "" for c in rm.SEED_COLUMNS},
                "portal_slug": "b-zz",
                "cod_ibge": "7654321",
                "regiao": "Já Preenchida",
            },
        ],
    )
    with patch.object(rm.requests, "get", return_value=_ibge()) as get:
        primeira = preencher.preencher_regioes(seed)
        segunda = preencher.preencher_regioes(seed)

    assert primeira == {"a-zz": "Região Exemplo"}
    assert segunda == {}
    assert get.call_count == 1
    assert {r["portal_slug"]: r["regiao"] for r in rm.read_seed(seed)} == {
        "a-zz": "Região Exemplo",
        "b-zz": "Já Preenchida",
    }


def test_carga_unica_dry_run_nao_escreve_e_falha_da_api_deixa_vazio(tmp_path):
    seed = tmp_path / "seed.csv"
    rm.write_seed(seed, [{**{c: "" for c in rm.SEED_COLUMNS}, "portal_slug": "a-zz", "cod_ibge": "1234567"}])
    antes = seed.read_text(encoding="utf-8")
    with patch.object(rm.requests, "get", return_value=_ibge()):
        assert preencher.preencher_regioes(seed, dry_run=True) == {"a-zz": "Região Exemplo"}
    assert seed.read_text(encoding="utf-8") == antes
    with patch.object(rm.requests, "get", return_value=_resp(status=503)):
        assert preencher.preencher_regioes(seed) == {}
    assert seed.read_text(encoding="utf-8") == antes


def test_item_da_mesorregiao_em_lote_traz_a_regiao():
    item = {
        "id": COD_IBGE,
        "nome": "Cidade",
        "microrregiao": {"mesorregiao": {"nome": " Região X ", "UF": {"sigla": "ZZ"}}},
    }
    assert rm._parse_municipio(item, COD_IBGE).regiao == "Região X"
