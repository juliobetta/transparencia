"""Propõe o CNPJ da Prefeitura de cada cidade cadastrada, só leitura, para conferência humana.

Fonte: API de entes do Tesouro Nacional (SICONFI, `/tt/entes`), que publica o CNPJ de cada ente federativo junto do
código IBGE. Cada cidade do `seed_portais.csv` é cruzada pelo `cod_ibge`. O resultado é sempre uma proposta:
nada é gravado no cadastro. O único arquivo que o script escreve é o CSV opcional de `--csv-out`.

Situação de cada linha: `confere` (igual ao cadastro), `divergente` (cadastro diz outra coisa), `novo` (cadastro
vazio, CNPJ proposto) ou `sem_proposta` (o Tesouro não traz o ente ou o CNPJ) ou `cod_ibge_invalido` (código do cadastro vazio ou não numérico).

Entidades (fundos e institutos): a fonte acima só traz o ente. Para as cidades que já têm seed de órgãos o script lista
o que está cadastrado; para as demais ele marca `nao_levantado`. O levantamento delas exige o cadastro CNPJ da Receita
(dados abertos), que este script não consulta.

Uso: PYTHONPATH=. uv run --project elt python elt/scripts/propose_cnpj_prefeitura.py [--csv-out <arquivo>]
"""

import argparse
import csv
import re
import sys
from dataclasses import dataclass
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parents[2]
SEED_PORTAIS = ROOT / "elt" / "transform" / "seeds" / "seed_portais.csv"
SEEDS_DIR = ROOT / "elt" / "transform" / "seeds"
ENTES_URL = "https://apidatalake.tesouro.gov.br/ords/siconfi/tt/entes"
PAGE_SIZE = 5000
TIMEOUT_SECONDS = 60
USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
)


@dataclass(frozen=True)
class Proposal:
    portal_slug: str
    cod_ibge: str
    ente: str
    cnpj_cadastro: str
    cnpj_proposto: str
    situacao: str


def only_digits(value: str | None) -> str:
    return re.sub(r"\D", "", value or "")


def fetch_entes(session: requests.Session | None = None) -> list[dict]:
    """Todos os entes do Tesouro, paginando por `offset` (linhas) até `hasMore` acabar."""
    http = session or requests.Session()
    items: list[dict] = []
    offset = 0
    while True:
        response = http.get(
            ENTES_URL,
            params={"offset": offset, "limit": PAGE_SIZE},
            headers={"User-Agent": USER_AGENT},
            timeout=TIMEOUT_SECONDS,
        )
        response.raise_for_status()
        body = response.json()
        page = body.get("items") or []
        items = [*items, *page]
        if not body.get("hasMore") or not page:
            return items
        offset += len(page)


def index_by_ibge(entes: list[dict]) -> dict[int, dict]:
    """Um ente municipal por código IBGE; em exercícios repetidos vale o mais recente."""
    municipais = [e for e in entes if str(e.get("esfera", "")).strip() == "M" and e.get("cod_ibge")]
    ordered = sorted(municipais, key=lambda e: e.get("exercicio") or 0)
    return {int(e["cod_ibge"]): e for e in ordered}


def classify(cnpj_cadastro: str, cnpj_proposto: str) -> str:
    if not cnpj_proposto:
        return "sem_proposta"
    if not cnpj_cadastro:
        return "novo"
    return "confere" if cnpj_cadastro == cnpj_proposto else "divergente"


def build_proposals(seed_rows: list[dict[str, str]], entes: list[dict]) -> list[Proposal]:
    """Uma proposta por cidade do cadastro; `cod_ibge` vazio ou não numérico vira `cod_ibge_invalido` sem derrubar o lote."""
    by_ibge = index_by_ibge(entes)

    def _one(row: dict[str, str]) -> Proposal:
        raw_ibge = (row.get("cod_ibge") or "").strip()
        cadastro = only_digits(row.get("cnpj_prefeitura"))
        if not raw_ibge.isdigit():
            return Proposal(row["portal_slug"], raw_ibge, "", cadastro, "", "cod_ibge_invalido")
        ente = by_ibge.get(int(raw_ibge)) or {}
        proposto = only_digits(ente.get("cnpj"))
        return Proposal(
            row["portal_slug"], raw_ibge, ente.get("ente", ""), cadastro, proposto, classify(cadastro, proposto)
        )

    return [_one(row) for row in seed_rows]


def registered_entities(portal_slug: str, seeds_dir: Path = SEEDS_DIR) -> list[tuple[str, str, str]] | None:
    """Entidades do seed de órgãos da cidade; `None` quando a cidade não tem seed (não levantado)."""
    path = seeds_dir / f"seed_{portal_slug}_orgaos.csv"
    if not path.exists():
        return None
    with path.open(newline="", encoding="utf-8") as f:
        return [(r["empresa_id"], r["nome"], only_digits(r.get("cnpj"))) for r in csv.DictReader(f)]


def read_seed(path: Path = SEED_PORTAIS) -> list[dict[str, str]]:
    with path.open(newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def print_report(proposals: list[Proposal], seeds_dir: Path = SEEDS_DIR) -> None:
    print("portal_slug | cod_ibge | ente (Tesouro) | cnpj no cadastro | cnpj proposto | situacao")
    for p in proposals:
        print(
            f"{p.portal_slug} | {p.cod_ibge} | {p.ente or '-'} | {p.cnpj_cadastro or '-'} | {p.cnpj_proposto or '-'} | {p.situacao}"
        )
    print("\nEntidades por cidade (fundos, institutos):")
    for p in proposals:
        entities = registered_entities(p.portal_slug, seeds_dir)
        if entities is None:
            print(f"- {p.portal_slug}: nao_levantado (exige o cadastro CNPJ da Receita)")
            continue
        print(f"- {p.portal_slug}:")
        for empresa_id, nome, cnpj in entities:
            print(f"    {empresa_id} | {nome} | {cnpj or '-'}")


def write_csv(path: Path, proposals: list[Proposal]) -> None:
    with path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f, lineterminator="\n")
        writer.writerow(["portal_slug", "cod_ibge", "ente", "cnpj_cadastro", "cnpj_proposto", "situacao"])
        writer.writerows(
            [[p.portal_slug, p.cod_ibge, p.ente, p.cnpj_cadastro, p.cnpj_proposto, p.situacao] for p in proposals]
        )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Propõe o CNPJ da Prefeitura de cada cidade cadastrada (só leitura)")
    parser.add_argument("--csv-out", type=Path, help="Grava a proposta neste CSV (nunca no cadastro)")
    args = parser.parse_args(argv)

    proposals = build_proposals(read_seed(), fetch_entes())
    print_report(proposals)
    if args.csv_out:
        write_csv(args.csv_out, proposals)
    print("\nNada foi gravado no cadastro: confira a tabela e preencha `cnpj_prefeitura` à mão.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
