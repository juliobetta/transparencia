"""Cadastra um município novo a partir do código IBGE: tenant `nome-uf`, linha no seed e brasão local.

Fontes (só leitura): API de localidades do IBGE (nome e UF) e Wikidata via SPARQL (P1585 = código IBGE acha o item,
P94 = imagem do brasão). O arquivo do brasão é baixado para `apps/web/public/brasoes/` e a página do arquivo no
Commons fica registrada em `brasao_fonte_url`. Sem brasão, o cadastro nasce sem `brasao_asset` e a tela usa o selo
neutro da UF. O portal nasce sem `provider`: o município ainda não tem portal municipal para extrair.

Idempotente: rodar de novo não duplica nem rebaixa; o brasão só é baixado de novo se a fonte mudou ou o arquivo sumiu.

Modo em lote (`--mesorregiao <id>` resolvido na API de localidades do IBGE e/ou vários `--cod-ibge`): município já
cadastrado (mesmo slug) ou com o código sob outro slug é pulado sem regravar nada, a falha de um município não derruba
os demais, e o resumo sai em tabela. A lista de cidades é sempre argumento de execução, nunca constante de código.

Uso: PYTHONPATH=. uv run --project elt python elt/scripts/registrar_municipio.py --cod-ibge <código> [--dry-run]
     PYTHONPATH=. uv run --project elt python elt/scripts/registrar_municipio.py --mesorregiao <id> --dry-run
"""

import argparse
import csv
import logging
import re
import sys
import time
import unicodedata
from dataclasses import dataclass, replace
from pathlib import Path
from urllib.parse import quote, unquote, urlparse

import requests
import yaml

logger = logging.getLogger(__name__)

ROOT = Path(__file__).resolve().parents[2]
PORTALS_DIR = ROOT / "elt" / "portals"
SEED_PATH = ROOT / "elt" / "transform" / "seeds" / "seed_portais.csv"
BRASOES_DIR = ROOT / "apps" / "web" / "public" / "brasoes"
BRASAO_ASSET_DIR = "brasoes"

IBGE_URL_MUNICIPIO = "https://servicodados.ibge.gov.br/api/v1/localidades/municipios/{cod_ibge}"
IBGE_URL_MESORREGIAO_MUNICIPIOS = "https://servicodados.ibge.gov.br/api/v1/localidades/mesorregioes/{id}/municipios"
# Censo: tabela 4714, variável 93 (população residente); `-1` pede o último período publicado.
IBGE_URL_POPULACAO = "https://servicodados.ibge.gov.br/api/v3/agregados/4714/periodos/-1/variaveis/93"
WIKIDATA_SPARQL_URL = "https://query.wikidata.org/sparql"
COMMONS_FILE_PAGE_URL = "https://commons.wikimedia.org/wiki/File:{name}"
COMMONS_FILE_PATH_URL = "https://commons.wikimedia.org/wiki/Special:FilePath/{name}"
BRASAO_EXTENSIONS = {"svg", "png", "jpg", "jpeg", "webp", "gif"}
# O Commons e o Wikidata recusam clientes sem identificação de navegador.
USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
)
HEADERS = {"User-Agent": USER_AGENT}
# A política da Wikimedia pede User-Agent descritivo, com contato; browser genérico é limitado primeiro.
WIKIMEDIA_USER_AGENT = (
    "TransparenciaPortal/1.0 (+https://github.com/maistransparencia/transparencia; cadastro de municipios) "
    f"python-requests/{requests.__version__}"
)
WIKIMEDIA_HEADERS = {"User-Agent": WIKIMEDIA_USER_AGENT}
# Chamadas ao Wikidata/Commons são seriais, com intervalo mínimo e retry que respeita o `Retry-After`.
WIKIMEDIA_MIN_INTERVAL_SECONDS = 2.0
WIKIMEDIA_MAX_ATTEMPTS = 4
WIKIMEDIA_DEFAULT_BACKOFF_SECONDS = 5.0
WIKIMEDIA_MAX_WAIT_SECONDS = 120.0
RETRYABLE_STATUS = {429, 502, 503, 504}
TIMEOUT_SECONDS = 60
_ultima_chamada_wikimedia = 0.0

# Ordem das colunas de `seed_portais.csv`; as colunas novas entram no fim para não mexer nas linhas antigas; `slugs_legados` e `cnpj_prefeitura` são preservados e nunca preenchidos aqui.
SEED_COLUMNS = [
    "portal_slug",
    "display_name",
    "uf",
    "portal_url",
    "base_host",
    "cidade_clean",
    "ano_inicial",
    "empresa_padrao",
    "brasao_asset",
    "previdencia_habilitado",
    "previdencia_sigla",
    "previdencia_nome",
    "previdencia_cnpj",
    "highlights_json",
    "cod_ibge",
    "plano_saude_habilitado",
    "plano_saude_nome",
    "plano_saude_sigla",
    "plano_saude_cnpj",
    "brasao_fonte_url",
    "slugs_legados",
    "cnpj_prefeitura",
    "regiao",
]


class ErroBrasaoIndisponivel(RuntimeError):
    """Wikidata/Commons recusou ou não respondeu após as tentativas: o cadastro segue com o selo neutro."""


class ErroRegistroMunicipio(RuntimeError):
    """Cadastro impossível (código inexistente, API fora, conflito de tenant): nada é gravado."""


@dataclass(frozen=True)
class Municipio:
    cod_ibge: int
    nome: str
    uf: str
    regiao: str = ""  # nome da mesorregião do IBGE; vazio quando a API não a traz

    @property
    def slug(self) -> str:
        return build_slug(self.nome, self.uf)


@dataclass(frozen=True)
class BrasaoFonte:
    file_name: str  # nome do arquivo no Commons, com espaços
    page_url: str
    download_url: str

    @property
    def extension(self) -> str:
        return self.file_name.rsplit(".", 1)[-1].lower() if "." in self.file_name else ""


def _strip_accents(text: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFKD", text) if not unicodedata.combining(c))


def build_slug(nome: str, uf: str) -> str:
    """`nome-uf` em minúsculas, sem acento nem apóstrofo; o resto não alfanumérico vira hífen."""
    base = re.sub(r"['’`´]", "", _strip_accents(nome).lower())
    base = re.sub(r"[^a-z0-9]+", "-", base).strip("-")
    return f"{base}-{uf.lower()}"


def _find_uf(node) -> str | None:
    """Sigla da UF, que a API do IBGE aninha em ramos diferentes conforme a divisão regional."""
    if isinstance(node, dict):
        uf = node.get("UF")
        if isinstance(uf, dict) and isinstance(uf.get("sigla"), str):
            return uf["sigla"]
        return next((found for value in node.values() if (found := _find_uf(value))), None)
    return None


def _find_mesorregiao(node) -> str:
    """Nome da mesorregião (`microrregiao.mesorregiao.nome`), sem espaços sobrando; vazio quando a API não a traz."""
    if isinstance(node, dict):
        mesorregiao = node.get("mesorregiao")
        if isinstance(mesorregiao, dict) and isinstance(mesorregiao.get("nome"), str):
            return mesorregiao["nome"].strip()
        return next((found for value in node.values() if (found := _find_mesorregiao(value))), "")
    return ""


def _parse_municipio(item, cod_ibge: int) -> Municipio | None:
    nome = item.get("nome") if isinstance(item, dict) else None
    uf = _find_uf(item)
    if not (nome and uf):
        return None
    regiao = _find_mesorregiao(item)
    if not regiao:
        logger.warning("IBGE não trouxe a mesorregião de %s (%s): região fica vazia", nome, cod_ibge)
    return Municipio(cod_ibge=cod_ibge, nome=nome, uf=uf, regiao=regiao)


def _get_ibge_json(url: str, params: dict[str, str] | None = None, timeout: int = TIMEOUT_SECONDS):
    try:
        resp = requests.get(url, params=params, headers=HEADERS, timeout=timeout)
    except requests.RequestException as err:
        raise ErroRegistroMunicipio(f"API do IBGE indisponível: {err}") from err
    if resp.status_code != 200:
        raise ErroRegistroMunicipio(f"HTTP {resp.status_code} inesperado da API do IBGE")
    return resp.json()


def fetch_municipio(cod_ibge: int, timeout: int = TIMEOUT_SECONDS) -> Municipio:
    body = _get_ibge_json(IBGE_URL_MUNICIPIO.format(cod_ibge=cod_ibge), timeout=timeout)
    item = body[0] if isinstance(body, list) and body else body
    municipio = _parse_municipio(item, cod_ibge)
    if municipio is None:
        raise ErroRegistroMunicipio(f"Código IBGE {cod_ibge} não existe no cadastro de municípios do IBGE")
    return municipio


def fetch_municipios_da_mesorregiao(mesorregiao_id: int, timeout: int = TIMEOUT_SECONDS) -> list[Municipio]:
    """Municípios da mesorregião, na ordem da API; mesorregião inexistente ou sem município é erro."""
    body = _get_ibge_json(IBGE_URL_MESORREGIAO_MUNICIPIOS.format(id=mesorregiao_id), timeout=timeout)
    municipios = [
        m
        for item in (body if isinstance(body, list) else [])
        if isinstance(item, dict) and isinstance(item.get("id"), int)
        if (m := _parse_municipio(item, item["id"]))
    ]
    if not municipios:
        raise ErroRegistroMunicipio(f"Mesorregião {mesorregiao_id} não existe ou não tem municípios no IBGE")
    return municipios


def fetch_populacoes(cod_ibge_list: list[int], timeout: int = TIMEOUT_SECONDS) -> dict[int, int]:
    """População residente (último Censo) por código; informativa: falha da API devolve `{}` sem derrubar o lote."""
    if not cod_ibge_list:
        return {}
    try:
        body = _get_ibge_json(
            IBGE_URL_POPULACAO,
            params={"localidades": f"N6[{','.join(str(c) for c in cod_ibge_list)}]"},
            timeout=timeout,
        )
    except ErroRegistroMunicipio as err:
        logger.warning("População indisponível (%s): a tabela sai sem ela", err)
        return {}
    series = [
        serie
        for variavel in (body if isinstance(body, list) else [])
        for resultado in variavel.get("resultados", [])
        for serie in resultado.get("series", [])
    ]

    def _valor(serie: dict) -> int | None:
        valores = list((serie.get("serie") or {}).values())
        return int(valores[-1]) if valores and str(valores[-1]).isdigit() else None

    return {int(serie["localidade"]["id"]): valor for serie in series if (valor := _valor(serie)) is not None}


def _sparql_query(cod_ibge: int) -> str:
    # O Wikidata guarda o código com 7 dígitos em quase todos os itens e com 6 em alguns.
    codes = " ".join(f'"{code}"' for code in (str(cod_ibge), str(cod_ibge)[:6]))
    return f"SELECT ?image WHERE {{ VALUES ?code {{ {codes} }} ?item wdt:P1585 ?code . ?item wdt:P94 ?image . }} ORDER BY ?image LIMIT 1"


def _retry_after_seconds(resp: requests.Response, fallback: float) -> float:
    valor = resp.headers.get("Retry-After", "")
    return min(float(valor), WIKIMEDIA_MAX_WAIT_SECONDS) if valor.strip().isdigit() else fallback


def _wikimedia_get(url: str, **kwargs) -> requests.Response:
    """GET serial com intervalo mínimo; 429/5xx repete com espera (`Retry-After` ou backoff). Esgotadas as tentativas
    levanta `ErroBrasaoIndisponivel`; outro status volta ao chamador."""
    global _ultima_chamada_wikimedia
    headers = {**WIKIMEDIA_HEADERS, **kwargs.pop("headers", {})}
    espera = WIKIMEDIA_DEFAULT_BACKOFF_SECONDS
    motivo = ""
    for tentativa in range(1, WIKIMEDIA_MAX_ATTEMPTS + 1):
        folga = WIKIMEDIA_MIN_INTERVAL_SECONDS - (time.monotonic() - _ultima_chamada_wikimedia)
        if folga > 0:
            time.sleep(folga)
        _ultima_chamada_wikimedia = time.monotonic()
        try:
            resp = requests.get(url, headers=headers, **kwargs)
        except requests.RequestException as err:
            motivo, pausa = f"indisponível: {err}", espera
        else:
            if resp.status_code not in RETRYABLE_STATUS:
                return resp
            motivo, pausa = f"HTTP {resp.status_code}", _retry_after_seconds(resp, espera)
        if tentativa < WIKIMEDIA_MAX_ATTEMPTS:
            logger.warning(
                "Wikimedia %s (tentativa %d/%d); nova tentativa em %.0f s",
                motivo,
                tentativa,
                WIKIMEDIA_MAX_ATTEMPTS,
                pausa,
            )
            time.sleep(pausa)
            espera *= 2
    raise ErroBrasaoIndisponivel(f"Wikimedia {motivo} após {WIKIMEDIA_MAX_ATTEMPTS} tentativas")


def fetch_brasao_fonte(cod_ibge: int, timeout: int = TIMEOUT_SECONDS) -> BrasaoFonte | None:
    """Brasão (P94) do item com o código IBGE (P1585); `None` quando não há item ou imagem."""
    resp = _wikimedia_get(
        WIKIDATA_SPARQL_URL,
        params={"query": _sparql_query(cod_ibge), "format": "json"},
        headers={"Accept": "application/sparql-results+json"},
        timeout=timeout,
    )
    if resp.status_code != 200:
        raise ErroRegistroMunicipio(f"HTTP {resp.status_code} inesperado do Wikidata")
    bindings = resp.json().get("results", {}).get("bindings", [])
    if not bindings:
        return None
    file_name = unquote(urlparse(bindings[0]["image"]["value"]).path.rsplit("/", 1)[-1]).replace("_", " ")
    fonte = BrasaoFonte(
        file_name=file_name,
        page_url=COMMONS_FILE_PAGE_URL.format(name=quote(file_name.replace(" ", "_"))),
        download_url=COMMONS_FILE_PATH_URL.format(name=quote(file_name)),
    )
    return fonte if fonte.extension in BRASAO_EXTENSIONS else None


def download_brasao(fonte: BrasaoFonte, destination: Path, timeout: int = TIMEOUT_SECONDS) -> None:
    try:
        resp = _wikimedia_get(fonte.download_url, timeout=timeout)
    except ErroBrasaoIndisponivel as err:
        raise ErroRegistroMunicipio(f"Download do brasão falhou: {err}") from err
    if resp.status_code != 200 or not resp.content:
        raise ErroRegistroMunicipio(f"HTTP {resp.status_code} inesperado ao baixar o brasão")
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_bytes(resp.content)


def read_seed(seed_path: Path) -> list[dict[str, str]]:
    with open(seed_path, newline="", encoding="utf-8") as f:
        return [{**{col: "" for col in SEED_COLUMNS}, **row} for row in csv.DictReader(f)]


def write_seed(seed_path: Path, rows: list[dict[str, str]]) -> None:
    with open(seed_path, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=SEED_COLUMNS, lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)


def build_seed_row(municipio: Municipio, ano_inicial: str, brasao_asset: str, brasao_fonte_url: str) -> dict[str, str]:
    return {
        **{col: "" for col in SEED_COLUMNS},
        "portal_slug": municipio.slug,
        "display_name": f"Prefeitura de {municipio.nome}",
        "uf": municipio.uf,
        "cidade_clean": _strip_accents(municipio.nome).upper(),
        "ano_inicial": ano_inicial,
        "brasao_asset": brasao_asset,
        "previdencia_habilitado": "false",
        "highlights_json": "[]",
        "cod_ibge": str(municipio.cod_ibge),
        "regiao": municipio.regiao,
        "plano_saude_habilitado": "false",
        "brasao_fonte_url": brasao_fonte_url,
    }


def build_portal_yml(municipio: Municipio, ano_inicial: str, brasao_asset: str) -> dict:
    return {
        "slug": municipio.slug,
        "display_name": f"Prefeitura de {municipio.nome}",
        "uf": municipio.uf,
        "cod_ibge": municipio.cod_ibge,
        "portal_url": "",
        "base_host": "",
        "cidade_clean": _strip_accents(municipio.nome).upper(),
        "ano_inicial": int(ano_inicial),
        "empresa_padrao": "",
        "provider": "",
        "assets": {"brasao": brasao_asset} if brasao_asset else {},
    }


def registrar(
    cod_ibge: int,
    *,
    dry_run: bool = False,
    portals_dir: Path = PORTALS_DIR,
    seed_path: Path = SEED_PATH,
    brasoes_dir: Path = BRASOES_DIR,
    municipio: Municipio | None = None,
) -> dict[str, str]:
    """Cadastra (ou completa) o município e devolve um resumo `{slug, brasao_asset, brasao_fonte_url, acao}`.

    `municipio` já resolvido (o lote o traz da mesorregião) evita uma segunda chamada à API do IBGE.
    """
    municipio = municipio or fetch_municipio(cod_ibge)
    seed_rows = read_seed(seed_path)

    conflict = next(
        (r for r in seed_rows if r["cod_ibge"] == str(cod_ibge) and r["portal_slug"] != municipio.slug),
        None,
    )
    if conflict:
        raise ErroRegistroMunicipio(
            f"Código IBGE {cod_ibge} já cadastrado com o slug '{conflict['portal_slug']}': nada gravado"
        )

    existing = next((r for r in seed_rows if r["portal_slug"] == municipio.slug), None)
    try:
        fonte = fetch_brasao_fonte(cod_ibge)
        brasao_indisponivel = False
    except ErroBrasaoIndisponivel as err:
        logger.warning("Brasão de %s indisponível (%s): cadastro segue com o selo neutro", municipio.slug, err)
        fonte, brasao_indisponivel = None, True
    current_asset = existing["brasao_asset"] if existing else ""
    current_fonte_url = existing["brasao_fonte_url"] if existing else ""
    current_file_exists = bool(current_asset) and (brasoes_dir.parent / current_asset).exists()

    if fonte is None:
        logger.warning("Sem brasão no Wikidata para %s: a tela usa o selo neutro da UF", municipio.slug)

    # Sem fonte nova, o brasão guardado fica como está (nunca rebaixa).
    fonte_to_download = fonte if fonte and (fonte.page_url != current_fonte_url or not current_file_exists) else None
    brasao_asset = (
        f"{BRASAO_ASSET_DIR}/{municipio.slug}.{fonte_to_download.extension}" if fonte_to_download else current_asset
    )
    brasao_fonte_url = fonte_to_download.page_url if fonte_to_download else current_fonte_url
    yml_missing = not (portals_dir / f"{municipio.slug}.yml").exists()
    action = (
        "criado"
        if existing is None
        else "brasao_atualizado"
        if fonte_to_download
        else "yml_recriado"
        if yml_missing
        else "sem_mudanca"
    )

    summary = {
        "slug": municipio.slug,
        "brasao_asset": brasao_asset,
        "brasao_fonte_url": brasao_fonte_url,
        "acao": action,
        "brasao_indisponivel": "sim" if brasao_indisponivel else "",
    }
    if dry_run or action == "sem_mudanca":
        return summary

    if fonte_to_download:
        download_brasao(fonte_to_download, brasoes_dir.parent / brasao_asset)
        if current_asset and current_asset != brasao_asset:
            (brasoes_dir.parent / current_asset).unlink(missing_ok=True)

    ano_inicial = existing["ano_inicial"] if existing else str(min(int(r["ano_inicial"]) for r in seed_rows))
    new_row = (
        {**existing, "brasao_asset": brasao_asset, "brasao_fonte_url": brasao_fonte_url}
        if existing
        else build_seed_row(municipio, ano_inicial, brasao_asset, brasao_fonte_url)
    )
    write_seed(
        seed_path,
        [new_row if r["portal_slug"] == municipio.slug else r for r in seed_rows] + ([] if existing else [new_row]),
    )

    yml_path = portals_dir / f"{municipio.slug}.yml"
    yml_data = yaml.safe_load(yml_path.read_text(encoding="utf-8")) if yml_path.exists() else None
    yml_data = {**(yml_data or build_portal_yml(municipio, ano_inicial, brasao_asset))}
    yml_data["assets"] = {**yml_data.get("assets", {}), **({"brasao": brasao_asset} if brasao_asset else {})}
    yml_path.write_text(yaml.safe_dump(yml_data, allow_unicode=True, sort_keys=False), encoding="utf-8")
    return summary


@dataclass(frozen=True)
class BatchResult:
    """Uma linha do resumo do lote.

    `status`: a_criar (só dry-run), criado, ja_cadastrado, conflito_slug, adiada_grande (população acima do corte),
    abaixo_do_piso (população abaixo do mínimo) ou erro. Cidade fora da faixa de população nunca é gravada.
    """

    cod_ibge: int
    nome: str
    slug: str
    populacao: int | None
    tem_brasao: bool | None
    status: str
    detalhe: str = ""


def _classify_existing(municipio: Municipio, seed_rows: list[dict[str, str]]) -> BatchResult | None:
    """Pula o que já tem cadastro: nada é regravado (protege os tenants antigos), nem o brasão."""
    por_codigo = next((r for r in seed_rows if r["cod_ibge"] == str(municipio.cod_ibge)), None)
    por_slug = next((r for r in seed_rows if r["portal_slug"] == municipio.slug), None)

    def _skipped(status: str, detalhe: str, tem_brasao: bool | None = None) -> BatchResult:
        return BatchResult(municipio.cod_ibge, municipio.nome, municipio.slug, None, tem_brasao, status, detalhe)

    if por_codigo and por_codigo["portal_slug"] != municipio.slug:
        return _skipped("conflito_slug", f"já cadastrado como '{por_codigo['portal_slug']}'")
    if por_slug and por_slug["cod_ibge"] != str(municipio.cod_ibge):
        return _skipped("conflito_slug", f"slug em uso pelo código {por_slug['cod_ibge']}")
    if por_slug:
        return _skipped("ja_cadastrado", "nada regravado", bool(por_slug["brasao_asset"]))
    return None


def registrar_lote(
    *,
    cod_ibge_list: list[int] | None = None,
    mesorregiao_id: int | None = None,
    dry_run: bool = False,
    populacao_maxima: int | None = None,
    populacao_minima: int | None = None,
    completar_brasoes: bool = False,
    portals_dir: Path = PORTALS_DIR,
    seed_path: Path = SEED_PATH,
    brasoes_dir: Path = BRASOES_DIR,
) -> list[BatchResult]:
    """Cadastra vários municípios; a falha de um vira linha `erro` e os demais seguem.

    `populacao_maxima` (inclusive) adia as cidades maiores (`adiada_grande`) e `populacao_minima` (inclusive) deixa de
    fora as menores (`abaixo_do_piso`); com algum dos dois e população indisponível, a cidade vira `erro` (sem
    população não há como decidir) e nada é gravado.

    `completar_brasoes`: cidade já cadastrada **sem brasão** é reprocessada só para buscar o brasão (o resto do cadastro
    não muda); sem o argumento, cidade existente nunca é regravada. Wikidata fora do ar não impede o cadastro: a cidade
    fica com o selo neutro e a linha avisa.

    Só a mesorregião inexistente ou a API do IBGE fora do ar na listagem inicial aborta (nada a processar).
    """
    if populacao_maxima is not None and populacao_minima is not None and populacao_minima > populacao_maxima:
        raise ErroRegistroMunicipio(
            f"população mínima ({populacao_minima}) maior que a máxima ({populacao_maxima}): nenhuma cidade passaria"
        )
    da_mesorregiao = fetch_municipios_da_mesorregiao(mesorregiao_id) if mesorregiao_id is not None else []
    ja_resolvidos = {m.cod_ibge for m in da_mesorregiao}
    avulsos = [c for c in dict.fromkeys(cod_ibge_list or []) if c not in ja_resolvidos]

    def _resolver(cod_ibge: int) -> Municipio | BatchResult:
        try:
            return fetch_municipio(cod_ibge)
        except ErroRegistroMunicipio as err:
            return BatchResult(cod_ibge, "", "", None, None, "erro", str(err))

    resolvidos = [*da_mesorregiao, *(_resolver(c) for c in avulsos)]
    populacoes = fetch_populacoes([m.cod_ibge for m in resolvidos if isinstance(m, Municipio)])

    # Slug e código já tomados por um município novo deste lote: no `--dry-run` nada é gravado, então o seed não
    # os mostraria como ocupados e o repetido sairia `a_criar` duas vezes.
    slug_do_lote: dict[str, int] = {}
    codigos_do_lote: set[int] = set()

    def _repetido_no_lote(item: Municipio) -> BatchResult | None:
        dono_do_slug = slug_do_lote.get(item.slug)
        detalhe = (
            f"slug repetido no lote (código {dono_do_slug})"
            if dono_do_slug is not None
            else "código repetido no lote"
            if item.cod_ibge in codigos_do_lote
            else None
        )
        return (
            BatchResult(item.cod_ibge, item.nome, item.slug, None, None, "conflito_slug", detalhe) if detalhe else None
        )

    def _fora_da_faixa(item: Municipio, populacao: int | None) -> BatchResult | None:
        def _linha(status: str, detalhe: str) -> BatchResult:
            return BatchResult(item.cod_ibge, item.nome, item.slug, populacao, None, status, detalhe)

        if populacao_maxima is None and populacao_minima is None:
            return None
        if populacao is None:
            return _linha("erro", "população indisponível: não dá para aplicar o corte")
        if populacao_maxima is not None and populacao > populacao_maxima:
            return _linha("adiada_grande", f"população acima de {populacao_maxima}")
        if populacao_minima is not None and populacao < populacao_minima:
            return _linha("abaixo_do_piso", f"população abaixo de {populacao_minima}")
        return None

    def _processar(item: Municipio | BatchResult) -> BatchResult:
        if isinstance(item, BatchResult):
            return item
        populacao = populacoes.get(item.cod_ibge)
        existente = _classify_existing(item, read_seed(seed_path))
        if existente and existente.status == "ja_cadastrado" and completar_brasoes and existente.tem_brasao is False:
            existente = None
        pulado = existente or _fora_da_faixa(item, populacao) or _repetido_no_lote(item)
        if pulado:
            return replace(pulado, populacao=populacao)
        try:
            resumo = registrar(
                item.cod_ibge,
                dry_run=dry_run,
                portals_dir=portals_dir,
                seed_path=seed_path,
                brasoes_dir=brasoes_dir,
                municipio=item,
            )
        except ErroRegistroMunicipio as err:
            return BatchResult(item.cod_ibge, item.nome, item.slug, populacao, None, "erro", str(err))
        slug_do_lote[item.slug] = item.cod_ibge
        codigos_do_lote.add(item.cod_ibge)
        return BatchResult(
            item.cod_ibge,
            item.nome,
            item.slug,
            populacao,
            bool(resumo["brasao_asset"]),
            "a_criar" if dry_run else "criado",
            "brasão indisponível no Wikidata: selo neutro; completar depois com --completar-brasoes"
            if resumo["brasao_indisponivel"]
            else "",
        )

    return [_processar(item) for item in resolvidos]


def format_batch_table(results: list[BatchResult]) -> str:
    headers = ("slug", "nome", "cod_ibge", "populacao", "brasao", "status", "detalhe")
    rows = [
        (
            r.slug or "-",
            r.nome or "-",
            str(r.cod_ibge),
            f"{r.populacao:,}".replace(",", ".") if r.populacao is not None else "n/d",
            "-" if r.tem_brasao is None else ("sim" if r.tem_brasao else "nao"),
            r.status,
            r.detalhe,
        )
        for r in results
    ]
    widths = [max(len(h), *(len(row[i]) for row in rows)) for i, h in enumerate(headers)] if rows else []
    linhas = [headers, *rows]
    return "\n".join("  ".join(cell.ljust(widths[i]) for i, cell in enumerate(linha)).rstrip() for linha in linhas)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--cod-ibge", type=int, nargs="+", help="código(s) IBGE do município (7 dígitos)")
    parser.add_argument("--mesorregiao", type=int, help="id da mesorregião no IBGE: cadastra todos os municípios dela")
    parser.add_argument("--dry-run", action="store_true", help="imprime o que seria cadastrado sem gravar nada")
    parser.add_argument(
        "--completar-brasoes",
        action="store_true",
        help="cidade já cadastrada sem brasão busca só o brasão (o resto do cadastro não muda)",
    )
    parser.add_argument(
        "--populacao-maxima", type=int, help="adia (adiada_grande) cidades com população acima deste valor"
    )
    parser.add_argument(
        "--populacao-minima", type=int, help="deixa de fora (abaixo_do_piso) cidades abaixo deste valor"
    )
    args = parser.parse_args(argv)
    if not args.cod_ibge and args.mesorregiao is None:
        parser.error("informe --cod-ibge e/ou --mesorregiao")
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")

    if args.mesorregiao is None and len(args.cod_ibge) == 1:
        try:
            summary = registrar(args.cod_ibge[0], dry_run=args.dry_run)
        except ErroRegistroMunicipio as err:
            print(f"erro: {err}", file=sys.stderr)
            return 1
        print(
            f"slug={summary['slug']} acao={summary['acao']} "
            f"brasao_asset={summary['brasao_asset'] or '(nenhum)'} brasao_fonte_url={summary['brasao_fonte_url'] or '(nenhuma)'}"
            + (" [dry-run]" if args.dry_run else "")
        )
        return 0

    try:
        results = registrar_lote(
            cod_ibge_list=args.cod_ibge,
            mesorregiao_id=args.mesorregiao,
            dry_run=args.dry_run,
            populacao_maxima=args.populacao_maxima,
            populacao_minima=args.populacao_minima,
            completar_brasoes=args.completar_brasoes,
        )
    except ErroRegistroMunicipio as err:
        print(f"erro: {err}", file=sys.stderr)
        return 1
    print(format_batch_table(results) + ("\n[dry-run: nada gravado]" if args.dry_run else ""))
    return 1 if any(r.status == "erro" for r in results) else 0


if __name__ == "__main__":
    sys.exit(main())
