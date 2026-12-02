"""Carga única: preenche `regiao` (mesorregião do IBGE) das linhas do seed que ainda não a têm.

Só consulta linhas com `cod_ibge` e `regiao` vazia; nunca sobrescreve valor já preenchido, então rodar de novo não
altera nada. Falha da API (ou resposta sem mesorregião) deixa a região vazia e avisa no log.

Uso: PYTHONPATH=. uv run --project elt python elt/scripts/preencher_regiao_portais.py [--dry-run]
"""

import argparse
import logging
import sys
from pathlib import Path

from elt.scripts import registrar_municipio as rm

logger = logging.getLogger(__name__)


def preencher_regioes(seed_path: Path = rm.SEED_PATH, *, dry_run: bool = False) -> dict[str, str]:
    """Devolve `{portal_slug: regiao}` do que foi (ou seria, no dry-run) preenchido."""
    rows = rm.read_seed(seed_path)

    def _regiao(row: dict[str, str]) -> str:
        try:
            return rm.fetch_municipio(int(row["cod_ibge"])).regiao
        except (rm.ErroRegistroMunicipio, ValueError) as err:
            logger.warning("Sem região para %s (%s): fica vazia", row["portal_slug"], err)
            return ""

    pendentes = [r for r in rows if r["cod_ibge"] and not r["regiao"].strip()]
    preenchidas = {r["portal_slug"]: regiao for r in pendentes if (regiao := _regiao(r))}
    if preenchidas and not dry_run:
        rm.write_seed(seed_path, [{**r, "regiao": preenchidas.get(r["portal_slug"], r["regiao"])} for r in rows])
    return preenchidas


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--dry-run", action="store_true", help="lista o que mudaria sem gravar")
    args = parser.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    preenchidas = preencher_regioes(dry_run=args.dry_run)
    print("\n".join(f"{slug}\t{regiao}" for slug, regiao in preenchidas.items()))
    print(f"{len(preenchidas)} linha(s) {'a preencher [dry-run: nada gravado]' if args.dry_run else 'preenchida(s)'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
