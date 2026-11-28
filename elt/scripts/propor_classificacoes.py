"""Propõe a classificação dos períodos `dado_a_conferir` do RGF, com a evidência na nota (só leitura, banco local).

Uso: `python elt/scripts/propor_classificacoes.py --portais <slug> ... --saida <csv>`. O CSV é uma PROPOSTA: o Julio
aprova ou ajusta e passa o arquivo a `relatorio_qualidade_onda.py --classificacoes`. Classificações:
- `erro_da_fonte`: a receita do período é uma fração da própria série enquanto o gasto segue estável (receita lançada
  parcial); ou o limite em reais do Siconfi destoa muito do limite legal sobre a mesma receita.
- `variacao_real` (rótulo fixo; a nota diz o que é de fato): falso positivo da marca dos vizinhos, valor coerente com a
  série própria; ou diferença de base de cálculo do limite do Siconfi, com os dois percentuais coincidindo.
- `indeterminado`: a evidência não decide (série instável, poucos períodos de referência). Não passa na régua.
Os parâmetros abaixo são heurísticas de proposta do portal, não regra legal nem limite do seed.
"""

import argparse
import csv
import logging
import os
import sys
from collections.abc import Iterable
from dataclasses import dataclass
from pathlib import Path
from statistics import median
from typing import Any

from elt.scripts.relatorio_qualidade_onda import (
    CLASSIFICATION_ERROR_IN_SOURCE,
    CLASSIFICATION_REAL_VARIATION,
    CLASSIFICATION_UNDETERMINED,
    query_rows,
)
from elt.scripts.run_national_sources import NonLocalDatabaseError, assert_local_database

logger = logging.getLogger(__name__)

# Janela de períodos não marcados usada como referência (de cada lado) e mínimo de referências.
REFERENCE_WINDOW = 4
MIN_REFERENCES = 3
# Receita até esta fração da referência é "parcial"; gasto/dívida dentro da faixa é "estável".
PARTIAL_REVENUE_MAX_RATIO = 0.5
STABLE_BASE_RANGE = (0.8, 1.25)
# Receita dentro da faixa é "coerente" com a série própria; referências muito dispersas não servem de régua.
COHERENT_REVENUE_RANGE = (0.75, 1.33)
MAX_REFERENCE_SPREAD = 1.6
# Limite do Siconfi: desvio a partir do qual é erro; abaixo disso só vale se os percentuais coincidirem.
LIMIT_ERROR_DEVIATION_PERCENT = 20.0
PERCENT_AGREEMENT_POINTS = 0.5


@dataclass(frozen=True)
class Proposal:
    portal_slug: str
    dominio: str
    ano: int
    periodicidade: str
    periodo: int
    classificacao: str
    nota: str


def _mi(value: float) -> str:
    return f"{value / 1e6:.1f} mi".replace(".", ",")


def _reference(series: list[dict[str, Any]], index: int) -> list[dict[str, Any]]:
    """Períodos não marcados e com receita positiva até REFERENCE_WINDOW de cada lado do período."""
    return [
        row
        for position, row in enumerate(series)
        if position != index
        and abs(position - index) <= REFERENCE_WINDOW
        and not row["motivos"]
        and row["receita_corrente_liquida"]
        and float(row["receita_corrente_liquida"]) > 0
    ]


def _propose_limit(row: dict[str, Any]) -> tuple[str, str] | None:
    """Só o motivo `limite_siconfi_destoa`: compara o desvio do limite e os dois percentuais."""
    desvio = float(row["desvio_limite_siconfi_percentual"] or 0)
    siconfi, portal = row["percentual_siconfi"], row["percentual"]
    gap = abs(float(siconfi) - float(portal)) if siconfi is not None and portal is not None else None
    if desvio >= LIMIT_ERROR_DEVIATION_PERCENT:
        return (
            CLASSIFICATION_ERROR_IN_SOURCE,
            f"limite em reais do Siconfi destoa {desvio:.1f}% do limite legal sobre a mesma receita",
        )
    if gap is not None and gap <= PERCENT_AGREEMENT_POINTS:
        return (
            CLASSIFICATION_REAL_VARIATION,
            f"limite em reais destoa {desvio:.1f}%, mas os percentuais do Siconfi ({float(siconfi):.2f}) e do portal "
            f"({float(portal):.2f}) coincidem: diferença de base de cálculo do limite, sem efeito no percentual exibido",
        )
    return None


def classify_period(series: list[dict[str, Any]], index: int) -> tuple[str, str]:
    row = series[index]
    motivos = str(row["motivos"] or "")
    revenue = float(row["receita_corrente_liquida"] or 0)
    base = float(row["valor_base"] or 0)
    if "vizinhos_a_conferir" in motivos:
        return CLASSIFICATION_UNDETERMINED, "valor isolado entre dois períodos marcados: sem referência própria"
    references = _reference(series, index)
    revenues = [float(r["receita_corrente_liquida"]) for r in references]
    if len(references) < MIN_REFERENCES or max(revenues) / min(revenues) > MAX_REFERENCE_SPREAD:
        limit_only = motivos == "limite_siconfi_destoa" and _propose_limit(row)
        if limit_only:
            return limit_only
        return CLASSIFICATION_UNDETERMINED, (
            f"série de referência insuficiente ou instável ({len(references)} períodos não marcados na janela)"
        )
    revenue_ratio = revenue / median(revenues)
    # Só o gasto de pessoal prova que a receita é a parte anômala; o saldo da dívida oscila (e muda de sinal), então
    # para a dívida a evidência é a receita parcial no denominador do percentual.
    is_personnel = row["dominio"] == "pessoal"
    bases = [float(r["valor_base"]) for r in references if r["valor_base"] is not None]
    base_ratio = base / median(bases) if is_personnel and bases and median(bases) else None
    evidence = (
        f"receita {_mi(revenue)} vs mediana {_mi(median(revenues))} da série não marcada ({revenue_ratio:.0%})"
        + (f"; gasto {_mi(base)} ({base_ratio:.0%} da mediana)" if base_ratio else "")
    )
    partial_revenue = revenue_ratio <= PARTIAL_REVENUE_MAX_RATIO
    stable_base = (
        STABLE_BASE_RANGE[0] <= base_ratio <= STABLE_BASE_RANGE[1] if base_ratio is not None else not is_personnel
    )
    if partial_revenue and stable_base:
        return CLASSIFICATION_ERROR_IN_SOURCE, f"{evidence}: receita lançada parcial" + (
            "; gasto estável" if is_personnel else "; percentual distorcido pelo denominador"
        )
    if (
        COHERENT_REVENUE_RANGE[0] <= revenue_ratio <= COHERENT_REVENUE_RANGE[1]
        and "limite_siconfi_destoa" not in motivos
    ):
        return (
            CLASSIFICATION_REAL_VARIATION,
            f"{evidence}: falso positivo da marca dos vizinhos, valor coerente com a série própria",
        )
    if "limite_siconfi_destoa" in motivos and not partial_revenue:
        limit = _propose_limit(row)
        if limit:
            return limit
    return CLASSIFICATION_UNDETERMINED, f"{evidence}: a evidência não decide"


def propose(rows: Iterable[dict[str, Any]]) -> list[Proposal]:
    """Uma proposta por período marcado; cada série é (cidade, domínio, periodicidade) em ordem de tempo."""
    series_by_key: dict[tuple[str, str, str], list[dict[str, Any]]] = {}
    for row in rows:
        series_by_key.setdefault((row["portal_slug"], row["dominio"], row["periodicidade"]), []).append(row)
    return [
        Proposal(
            row["portal_slug"],
            row["dominio"],
            int(row["ano"]),
            row["periodicidade"],
            int(row["periodo"]),
            *classify_period(series, index),
        )
        for series in (sorted(s, key=lambda r: (r["ano"], r["periodo"])) for s in series_by_key.values())
        for index, row in enumerate(series)
        if row["motivos"]
    ]


def write_csv(path: Path, proposals: list[Proposal]) -> None:
    with path.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.writer(handle)
        writer.writerow(["portal_slug", "dominio", "ano", "periodicidade", "periodo", "classificacao", "nota"])
        writer.writerows(
            [p.portal_slug, p.dominio, p.ano, p.periodicidade, p.periodo, p.classificacao, p.nota] for p in proposals
        )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--portais", nargs="+", required=True, help="slugs das cidades da onda")
    parser.add_argument("--saida", type=Path, required=True, help="CSV de classificações propostas")
    args = parser.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    try:
        assert_local_database(os.environ.get("DATABASE_URL"))
    except NonLocalDatabaseError as err:
        print(f"erro: {err}", file=sys.stderr)
        return 1
    from elt.core.db import get_engine

    with get_engine().connect() as connection:
        rows = query_rows(connection, "series_para_classificar.sql", args.portais)
    proposals = propose(rows)
    write_csv(args.saida, proposals)
    counts = {c: sum(p.classificacao == c for p in proposals) for c in sorted({p.classificacao for p in proposals})}
    logger.info("%d proposta(s) gravada(s) em %s: %s", len(proposals), args.saida, counts)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
