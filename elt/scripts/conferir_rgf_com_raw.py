"""Paridade do RGF: o que a via por extrato produziria para um portal contra o que o raw já tem. Não grava nada.

Extrai o RGF do portal com o extrator atual (rede somente leitura, mesmo user agent e intervalo mínimo) e compara, pela
chave do raw, com `raw_siconfi.siconfi_rgf` lido em transação somente leitura. Mede as requisições HTTP e os segundos.
Só roda no banco local (Regra 15).

Uso: PYTHONPATH=. uv run --project elt python elt/scripts/conferir_rgf_com_raw.py --portal <slug> [--years <ano> ...]
"""

import argparse
import logging
import os
import sys
import time
from dataclasses import dataclass, field
from datetime import date
from decimal import Decimal
from typing import Any

from dotenv import load_dotenv
from elt.core.config import PortalConfig
from elt.core.db import get_engine
from elt.extract.siconfi_rgf import KEY_COLS, SiconfiRgfExtractor
from elt.scripts.run_national_sources import NonLocalDatabaseError, assert_local_database
from sqlalchemy import text

logger = logging.getLogger(__name__)

TOLERANCIA_VALOR = 1e-6
# Campos além da chave que também precisam coincidir.
CAMPOS_COMPARADOS = ("valor", "conta", "populacao")


@dataclass
class Paridade:
    novas: int = 0
    existentes: int = 0
    iguais: int = 0
    so_na_via_nova: list[tuple] = field(default_factory=list)
    so_no_raw: list[tuple] = field(default_factory=list)
    diferentes: list[tuple[tuple, str, Any, Any]] = field(default_factory=list)

    @property
    def identico(self) -> bool:
        return not (self.so_na_via_nova or self.so_no_raw or self.diferentes)


def _chave(linha: dict[str, Any]) -> tuple:
    return tuple(linha[coluna] for coluna in KEY_COLS)


def _igual(campo: str, nova: Any, existente: Any) -> bool:
    if campo == "valor":
        if nova is None or existente is None:
            return nova is None and existente is None
        return abs(float(nova) - float(existente)) <= TOLERANCIA_VALOR
    if campo == "populacao":
        return int(nova or 0) == int(existente or 0)
    return str(nova or "") == str(existente or "")


def comparar(novas: list[dict[str, Any]], existentes: list[dict[str, Any]]) -> Paridade:
    """Compara pela chave do raw (`KEY_COLS`) e por valor, conta e população; ignora `data_extracao`."""
    por_chave_nova = {_chave(linha): linha for linha in novas}
    por_chave_existente = {_chave(linha): linha for linha in existentes}
    comuns = por_chave_nova.keys() & por_chave_existente.keys()
    diferentes = [
        (chave, campo, por_chave_nova[chave].get(campo), por_chave_existente[chave].get(campo))
        for chave in sorted(comuns, key=str)
        for campo in CAMPOS_COMPARADOS
        if not _igual(campo, por_chave_nova[chave].get(campo), por_chave_existente[chave].get(campo))
    ]
    com_diferenca = {chave for chave, *_ in diferentes}
    return Paridade(
        novas=len(por_chave_nova),
        existentes=len(por_chave_existente),
        iguais=len(comuns - com_diferenca),
        so_na_via_nova=sorted(por_chave_nova.keys() - por_chave_existente.keys(), key=str),
        so_no_raw=sorted(por_chave_existente.keys() - por_chave_nova.keys(), key=str),
        diferentes=diferentes,
    )


def ler_raw(portal_slug: str, anos: list[int]) -> list[dict[str, Any]]:
    """Linhas do raw do portal nos anos pedidos, em transação somente leitura."""
    colunas = ", ".join([*KEY_COLS, "conta", "valor", "populacao"])
    with get_engine().connect() as conexao:
        conexao = conexao.execution_options(postgresql_readonly=True)
        resultado = conexao.execute(
            text(
                f"SELECT {colunas} FROM raw_siconfi.siconfi_rgf "
                "WHERE portal_slug = :slug AND ano = ANY(:anos) ORDER BY ano, periodicidade, periodo"
            ),
            {"slug": portal_slug, "anos": anos},
        )
        return [
            {**linha, "valor": None if linha["valor"] is None else Decimal(linha["valor"])}
            for linha in (dict(row._mapping) for row in resultado)
        ]


def extrair_pela_via_nova(portal: PortalConfig, anos: list[int]) -> tuple[list[dict[str, Any]], int, float]:
    """Linhas, requisições HTTP e segundos do extrator atual para o portal (uma instância, como o run.py)."""
    extrator = SiconfiRgfExtractor()
    inicio = time.monotonic()
    linhas = [linha for ano in anos for linha in extrator.extract_ano(portal.cod_ibge, ano)]
    return linhas, extrator.http_requests, time.monotonic() - inicio


def formatar(portal_slug: str, anos: list[int], paridade: Paridade, requisicoes: int, segundos: float) -> str:
    linhas = [
        f"portal={portal_slug} anos={anos[0]}-{anos[-1]}",
        f"via nova: {paridade.novas} linhas em {requisicoes} requisições HTTP e {segundos:.1f} s",
        f"raw atual: {paridade.existentes} linhas",
        f"iguais: {paridade.iguais} | só na via nova: {len(paridade.so_na_via_nova)} | só no raw: "
        f"{len(paridade.so_no_raw)} | com campo diferente: {len({chave for chave, *_ in paridade.diferentes})}",
        "resultado: " + ("IDÊNTICO" if paridade.identico else "DIFERENTE"),
    ]
    linhas += [f"  só na via nova: {chave}" for chave in paridade.so_na_via_nova[:10]]
    linhas += [f"  só no raw: {chave}" for chave in paridade.so_no_raw[:10]]
    linhas += [
        f"  {campo} difere em {chave}: nova={nova!r} raw={raw!r}"
        for chave, campo, nova, raw in paridade.diferentes[:10]
    ]
    return "\n".join(linhas)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--portal", required=True, help="slug do portal já carregado no banco local")
    parser.add_argument("--years", nargs="+", type=int, help="anos (default: do ano inicial do portal até o corrente)")
    args = parser.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    load_dotenv()
    try:
        assert_local_database(os.environ.get("DATABASE_URL"))
    except NonLocalDatabaseError as err:
        print(f"erro: {err}", file=sys.stderr)
        return 2

    portal = PortalConfig.load(args.portal)
    anos = args.years or list(range(portal.ano_inicial, date.today().year + 1))
    existentes = ler_raw(portal.slug, anos)
    novas, requisicoes, segundos = extrair_pela_via_nova(portal, anos)
    paridade = comparar(novas, existentes)
    print(formatar(portal.slug, anos, paridade, requisicoes, segundos))
    return 0 if paridade.identico else 1


if __name__ == "__main__":
    sys.exit(main())
