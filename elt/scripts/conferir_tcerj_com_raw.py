"""Paridade do TCE-RJ: o que a leitura do ano inteiro (`jsonfull`) produz contra o raw que a paginação gravou.

Não grava nada. Extrai contratos e licitações do portal com o extrator atual (rede somente leitura, mesmo user agent) e
compara, por conteúdo normalizado (multiconjunto), com `raw_tcerj` lido em transação somente leitura, por conjunto e
ano. Datas, números e tipos têm representação diferente entre a via paginada e o `jsonfull`; a normalização as
iguala. Só roda no banco local (Regra 15).

Uso: PYTHONPATH=. uv run --project elt python elt/scripts/conferir_tcerj_com_raw.py --portal <slug> [--years <ano> ...]
"""

import argparse
import logging
import os
import re
import sys
import time
from collections import Counter
from dataclasses import dataclass
from datetime import date
from decimal import Decimal
from typing import Any

from dotenv import load_dotenv
from elt.core.config import PortalConfig
from elt.core.db import get_engine
from elt.extract.tcerj import DATASETS, TcerjExtractor, load_config
from elt.load.tcerj import COLUMNS_BY_TABLE, SCHEMA
from elt.scripts.run_national_sources import NonLocalDatabaseError, assert_local_database
from sqlalchemy import text

logger = logging.getLogger(__name__)

_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}")
# Número sem zero à esquerda: `1000.0`, `1000` e `1000.00` viram o mesmo texto; códigos como `00123` ficam como estão.
_NUMBER = re.compile(r"^-?(0|[1-9]\d*)(\.\d+)?$")


# Valores de execução do contrato: a fonte os atualiza com o tempo, então um raw mais antigo difere neles sem que a
# leitura esteja errada. A comparação sem eles mostra se as linhas e os demais campos são os mesmos.
VALORES_QUE_MUDAM = frozenset({"valor_empenhado", "valor_liquidado", "valor_pago"})


@dataclass
class Paridade:
    novas: int = 0
    existentes: int = 0
    iguais: int = 0
    so_na_via_nova: int = 0
    so_no_raw: int = 0

    @property
    def identico(self) -> bool:
        return self.so_na_via_nova == 0 and self.so_no_raw == 0


def normalizar(valor: Any) -> str | None:
    """Texto comparável: datas só com o dia, números sem zeros à direita, resto sem espaços nas pontas."""
    if valor is None:
        return None
    texto = str(valor).strip()
    if _DATE.match(texto):
        return texto[:10]
    if _NUMBER.match(texto):
        return format(Decimal(texto).normalize(), "f")
    return texto


def conteudo_da_via_nova(
    table: str, linha: dict[str, Any], ignorar: frozenset[str] = frozenset()
) -> tuple[str | None, ...]:
    return tuple(
        normalizar(linha.get(campo)) for campo, coluna in COLUMNS_BY_TABLE[table].items() if coluna not in ignorar
    )


def conteudo_do_raw(table: str, linha: dict[str, Any], ignorar: frozenset[str] = frozenset()) -> tuple[str | None, ...]:
    return tuple(normalizar(linha.get(coluna)) for coluna in COLUMNS_BY_TABLE[table].values() if coluna not in ignorar)


def comparar(novas: list[tuple], existentes: list[tuple]) -> Paridade:
    """Compara como multiconjuntos: o mesmo conteúdo repetido (a API repete linhas) conta as vezes que aparece."""
    a, b = Counter(novas), Counter(existentes)
    return Paridade(
        novas=len(novas),
        existentes=len(existentes),
        iguais=sum((a & b).values()),
        so_na_via_nova=sum((a - b).values()),
        so_no_raw=sum((b - a).values()),
    )


def ler_raw(table: str, portal_slug: str, anos: list[int]) -> dict[int, list[dict[str, Any]]]:
    colunas = ", ".join(["ano", *COLUMNS_BY_TABLE[table].values()])
    with get_engine().connect() as conexao:
        conexao = conexao.execution_options(postgresql_readonly=True)
        resultado = conexao.execute(
            text(f'SELECT {colunas} FROM "{SCHEMA}"."{table}" WHERE portal_slug = :slug AND ano = ANY(:anos)'),
            {"slug": portal_slug, "anos": [str(ano) for ano in anos]},
        )
        por_ano: dict[int, list[dict[str, Any]]] = {ano: [] for ano in anos}
        for linha in (dict(row._mapping) for row in resultado):
            por_ano[int(linha["ano"])].append(linha)
        return por_ano


def formatar(
    portal_slug: str,
    resultados: list[tuple[str, int, Paridade, Paridade]],
    segundos: float,
    requisicoes: int,
) -> str:
    """`resultados`: (conjunto, ano, todos os campos, sem os valores que a fonte atualiza)."""
    linhas = [f"portal={portal_slug} | via nova: {requisicoes} requisições HTTP em {segundos:.1f} s"]
    linhas.append("conjunto | ano | raw | via nova | só no raw (todos os campos) | só no raw (sem valores de execução)")
    linhas += [
        f"{table} | {ano} | {todos.existentes} | {todos.novas} | {todos.so_no_raw} | {sem_valores.so_no_raw}"
        for table, ano, todos, sem_valores in resultados
    ]
    raw_total = sum(todos.existentes for _, _, todos, _ in resultados)
    novas_total = sum(todos.novas for _, _, todos, _ in resultados)
    todos_total = sum(todos.so_no_raw for _, _, todos, _ in resultados)
    so_no_raw = sum(sem.so_no_raw for _, _, _, sem in resultados)
    so_na_nova = sum(sem.so_na_via_nova for _, _, _, sem in resultados)
    linhas.append(
        f"total: raw {raw_total} | via nova {novas_total} | diferem em algum campo {todos_total} | "
        f"sem valores de execução: só no raw {so_no_raw}, só na via nova {so_na_nova} | resultado: "
        f"{'MESMAS LINHAS' if not (so_no_raw or so_na_nova) else 'LINHAS DIFERENTES'}"
    )
    return "\n".join(linhas)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--portal", required=True, help="slug do portal já carregado no banco local")
    parser.add_argument("--years", nargs="+", type=int, help="anos (default: do ano mínimo do TCE-RJ até o corrente)")
    args = parser.parse_args(argv)
    logging.basicConfig(level=logging.WARNING, format="%(levelname)s %(message)s")
    load_dotenv()
    try:
        assert_local_database(os.environ.get("DATABASE_URL"))
    except NonLocalDatabaseError as err:
        print(f"erro: {err}", file=sys.stderr)
        return 2

    portal = PortalConfig.load(args.portal)
    anos = args.years or list(range(int(load_config()["ano_minimo"]), date.today().year + 1))
    extrator = TcerjExtractor()
    resultados: list[tuple[str, int, Paridade, Paridade]] = []
    inicio = time.monotonic()
    for dataset in DATASETS:
        table = dataset.removeprefix("tcerj_")
        existentes = ler_raw(table, portal.slug, anos)
        for ano in anos:
            linhas_novas = extrator.fetch_year(dataset, portal.nome_ente_tcerj, ano)
            comparacoes = [
                comparar(
                    [conteudo_da_via_nova(table, linha, ignorar) for linha in linhas_novas],
                    [conteudo_do_raw(table, linha, ignorar) for linha in existentes[ano]],
                )
                for ignorar in (frozenset(), VALORES_QUE_MUDAM)
            ]
            resultados.append((table, ano, *comparacoes))
    print(formatar(portal.slug, resultados, time.monotonic() - inicio, len(DATASETS) * len(anos)))
    return 0 if all(sem.identico for _, _, _, sem in resultados) else 1


if __name__ == "__main__":
    sys.exit(main())
