"""Cadastra um município novo a partir do código IBGE: tenant `nome-uf`, linha no seed e brasão local.

Fontes (só leitura): API de localidades do IBGE (nome e UF) e Wikidata via SPARQL (P1585 = código IBGE acha o item,
P94 = imagem do brasão). O arquivo do brasão é baixado para `apps/web/public/brasoes/` e a página do arquivo no
Commons fica registrada em `brasao_fonte_url`. Sem brasão, o cadastro nasce sem `brasao_asset` e a tela usa o selo
neutro da UF. O portal nasce sem `provider`: o município ainda não tem portal municipal para extrair.

Idempotente: rodar de novo não duplica nem rebaixa; o brasão só é baixado de novo se a fonte mudou ou o arquivo sumiu.

Uso: PYTHONPATH=. uv run --project elt python elt/scripts/register_municipio.py --cod-ibge <código> [--dry-run]
"""

import argparse
import csv
import logging
import re
import sys
import unicodedata
from dataclasses import dataclass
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
WIKIDATA_SPARQL_URL = "https://query.wikidata.org/sparql"
COMMONS_FILE_PAGE_URL = "https://commons.wikimedia.org/wiki/File:{name}"
COMMONS_FILE_PATH_URL = "https://commons.wikimedia.org/wiki/Special:FilePath/{name}"
BRASAO_EXTENSIONS = {"svg", "png", "jpg", "jpeg", "webp", "gif"}
# O Commons e o Wikidata recusam clientes sem identificação de navegador.
USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
)
HEADERS = {"User-Agent": USER_AGENT}
TIMEOUT_SECONDS = 60

# Ordem das colunas de `seed_portais.csv`; `brasao_fonte_url` é a última para não mexer nas linhas antigas.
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
]


class RegisterMunicipioError(RuntimeError):
    """Cadastro impossível (código inexistente, API fora, conflito de tenant): nada é gravado."""


@dataclass(frozen=True)
class Municipio:
    cod_ibge: int
    nome: str
    uf: str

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


def fetch_municipio(cod_ibge: int, timeout: int = TIMEOUT_SECONDS) -> Municipio:
    try:
        resp = requests.get(IBGE_URL_MUNICIPIO.format(cod_ibge=cod_ibge), headers=HEADERS, timeout=timeout)
    except requests.RequestException as err:
        raise RegisterMunicipioError(f"API de localidades do IBGE indisponível: {err}") from err
    if resp.status_code != 200:
        raise RegisterMunicipioError(f"HTTP {resp.status_code} inesperado da API de localidades do IBGE")
    body = resp.json()
    item = body[0] if isinstance(body, list) and body else body
    nome = item.get("nome") if isinstance(item, dict) else None
    uf = _find_uf(item)
    if not nome or not uf:
        raise RegisterMunicipioError(f"Código IBGE {cod_ibge} não existe no cadastro de municípios do IBGE")
    return Municipio(cod_ibge=cod_ibge, nome=nome, uf=uf)


def _sparql_query(cod_ibge: int) -> str:
    # O Wikidata guarda o código com 7 dígitos em quase todos os itens e com 6 em alguns.
    codes = " ".join(f'"{code}"' for code in (str(cod_ibge), str(cod_ibge)[:6]))
    return f"SELECT ?image WHERE {{ VALUES ?code {{ {codes} }} ?item wdt:P1585 ?code . ?item wdt:P94 ?image . }} ORDER BY ?image LIMIT 1"


def fetch_brasao_fonte(cod_ibge: int, timeout: int = TIMEOUT_SECONDS) -> BrasaoFonte | None:
    """Brasão (P94) do item com o código IBGE (P1585); `None` quando não há item ou imagem."""
    try:
        resp = requests.get(
            WIKIDATA_SPARQL_URL,
            params={"query": _sparql_query(cod_ibge), "format": "json"},
            headers={**HEADERS, "Accept": "application/sparql-results+json"},
            timeout=timeout,
        )
    except requests.RequestException as err:
        raise RegisterMunicipioError(f"Wikidata indisponível: {err}") from err
    if resp.status_code != 200:
        raise RegisterMunicipioError(f"HTTP {resp.status_code} inesperado do Wikidata")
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
        resp = requests.get(fonte.download_url, headers=HEADERS, timeout=timeout)
    except requests.RequestException as err:
        raise RegisterMunicipioError(f"Download do brasão falhou: {err}") from err
    if resp.status_code != 200 or not resp.content:
        raise RegisterMunicipioError(f"HTTP {resp.status_code} inesperado ao baixar o brasão")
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


def register(
    cod_ibge: int,
    *,
    dry_run: bool = False,
    portals_dir: Path = PORTALS_DIR,
    seed_path: Path = SEED_PATH,
    brasoes_dir: Path = BRASOES_DIR,
) -> dict[str, str]:
    """Cadastra (ou completa) o município e devolve um resumo `{slug, brasao_asset, brasao_fonte_url, acao}`."""
    municipio = fetch_municipio(cod_ibge)
    seed_rows = read_seed(seed_path)

    conflict = next(
        (r for r in seed_rows if r["cod_ibge"] == str(cod_ibge) and r["portal_slug"] != municipio.slug),
        None,
    )
    if conflict:
        raise RegisterMunicipioError(
            f"Código IBGE {cod_ibge} já cadastrado com o slug '{conflict['portal_slug']}': nada gravado"
        )

    existing = next((r for r in seed_rows if r["portal_slug"] == municipio.slug), None)
    fonte = fetch_brasao_fonte(cod_ibge)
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


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--cod-ibge", type=int, required=True, help="código IBGE do município (7 dígitos)")
    parser.add_argument("--dry-run", action="store_true", help="imprime slug e brasão sem gravar nada")
    args = parser.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    try:
        summary = register(args.cod_ibge, dry_run=args.dry_run)
    except RegisterMunicipioError as err:
        print(f"erro: {err}", file=sys.stderr)
        return 1
    print(
        f"slug={summary['slug']} acao={summary['acao']} "
        f"brasao_asset={summary['brasao_asset'] or '(nenhum)'} brasao_fonte_url={summary['brasao_fonte_url'] or '(nenhuma)'}"
        + (" [dry-run]" if args.dry_run else "")
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
