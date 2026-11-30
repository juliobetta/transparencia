"""Relatório de qualidade de uma onda de cidades: aplica a régua "fica no ar" e escreve o Markdown.

Uso: `python elt/scripts/relatorio_qualidade_onda.py --onda <nome> --portais <slug> ... [--classificacoes <csv>]
[--excecoes <csv>] [--saida <md>]`. Só lê o banco local (Regra 15). A régua é critério de publicação do portal, não
certificação contábil: RGF e SIOPS presentes e nenhum período `dado_a_conferir` sem classificação.
"""

import argparse
import csv
import logging
import os
import sys
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import date
from pathlib import Path
from typing import Any

from elt.core.db import get_engine
from elt.scripts.run_national_sources import (
    DEFAULT_LOG_PATH,
    NonLocalDatabaseError,
    _read_log_entries,
    assert_local_database,
)
from sqlalchemy import text

logger = logging.getLogger(__name__)

SQL_DIR = Path(__file__).resolve().parent.parent / "analysis" / "qualidade_onda"
CLASSIFICATION_ERROR_IN_SOURCE = "erro_da_fonte"
CLASSIFICATION_REAL_VARIATION = "variacao_real"
CLASSIFICATION_UNDETERMINED = "indeterminado"
CLASSIFICATIONS = {CLASSIFICATION_ERROR_IN_SOURCE, CLASSIFICATION_REAL_VARIATION, CLASSIFICATION_UNDETERMINED}
# Só estas duas classificações resolvem o período marcado; `indeterminado` não passa na régua.
RESOLVING_CLASSIFICATIONS = {CLASSIFICATION_ERROR_IN_SOURCE, CLASSIFICATION_REAL_VARIATION}

VERDICT_PUBLISH = "publica"
VERDICT_PUBLISH_BY_EXCEPTION = "publica_por_excecao"
VERDICT_PUBLISH_BY_SOURCE_GAP = "publica_por_lacuna_de_fonte"
VERDICT_LOADED_NOT_PUBLISHED = "carregada_nao_publicada"

PeriodKey = tuple[str, str, int, str, int]  # portal_slug, domínio, ano, periodicidade, período


@dataclass(frozen=True)
class CityVerdict:
    portal_slug: str
    verdict: str
    reasons: tuple[str, ...]


def period_key(row: dict[str, Any]) -> PeriodKey:
    return (
        str(row["portal_slug"]),
        str(row["dominio"]),
        int(row["ano"]),
        str(row["periodicidade"]),
        int(row["periodo"]),
    )


def read_classifications(path: Path | None) -> dict[PeriodKey, str]:
    """CSV `portal_slug,dominio,ano,periodicidade,periodo,classificacao[,nota]`; valor fora do conjunto é recusado."""
    if path is None:
        return {}
    with path.open(encoding="utf-8", newline="") as handle:
        rows = list(csv.DictReader(handle))
    invalid = sorted({row["classificacao"] for row in rows} - CLASSIFICATIONS)
    if invalid:
        raise ValueError(f"classificação inválida em {path}: {', '.join(invalid)}")
    return {period_key(row): row["classificacao"] for row in rows}


def read_classification_notes(path: Path | None) -> dict[PeriodKey, str]:
    """Nota (evidência) de cada período classificado; o relatório a mostra junto da classe."""
    if path is None:
        return {}
    with path.open(encoding="utf-8", newline="") as handle:
        return {period_key(row): row.get("nota") or "" for row in csv.DictReader(handle)}


def read_classifications_from_files(paths: list[Path] | None) -> dict[PeriodKey, str]:
    """Une os CSVs de classificação (um por onda mais o dos pendentes); o mesmo período com classes diferentes é recusado."""
    merged: dict[PeriodKey, str] = {}
    for path in paths or []:
        for key, classification in read_classifications(path).items():
            if merged.setdefault(key, classification) != classification:
                raise ValueError(f"período {key} com classificações diferentes entre os CSVs (último: {path})")
    return merged


def read_classification_notes_from_files(paths: list[Path] | None) -> dict[PeriodKey, str]:
    """Notas de todos os CSVs de classificação; vale a primeira nota não vazia do período."""
    merged: dict[PeriodKey, str] = {}
    for path in paths or []:
        for key, note in read_classification_notes(path).items():
            if not merged.get(key):
                merged[key] = note
    return merged


def read_exceptions(path: Path | None) -> dict[str, str]:
    """CSV `portal_slug,nota`: cidades que o Julio decidiu publicar mesmo sem passar na régua."""
    if path is None:
        return {}
    with path.open(encoding="utf-8", newline="") as handle:
        return {row["portal_slug"]: row["nota"] for row in csv.DictReader(handle)}


def is_recent(row: dict[str, Any]) -> bool:
    """Ano recente da cidade (ano de referência do RGF e os anteriores até `anos_recentes_que_bloqueiam`); sem a marca, conta como recente."""
    return bool(row.get("periodo_recente", True))


def unclassified_periods(
    portal_slug: str, periods: Iterable[dict[str, Any]], classifications: dict[PeriodKey, str]
) -> list[dict[str, Any]]:
    """Períodos marcados e RECENTES da cidade sem classificação que resolva (ausente ou `indeterminado`)."""
    return [
        period
        for period in periods
        if period["portal_slug"] == portal_slug
        and is_recent(period)
        and classifications.get(period_key(period)) not in RESOLVING_CLASSIFICATIONS
    ]


def hidden_periods(periods: Iterable[dict[str, Any]]) -> list[dict[str, Any]]:
    """Períodos marcados de ano anterior: a tela oculta todos com o motivo (qualquer classificação) e a cidade não é bloqueada."""
    return [period for period in periods if not is_recent(period)]


def hidden_order(period: dict[str, Any], classifications: dict[PeriodKey, str]) -> int:
    """Sem classificação ou `indeterminado` primeiro, depois `erro_da_fonte`, depois `variacao_real`."""
    return {CLASSIFICATION_ERROR_IN_SOURCE: 1, CLASSIFICATION_REAL_VARIATION: 2}.get(
        classifications.get(period_key(period), ""), 0
    )


def evaluate_city(
    summary: dict[str, Any],
    periods: list[dict[str, Any]],
    classifications: dict[PeriodKey, str],
    exceptions: dict[str, str],
) -> CityVerdict:
    """Régua "fica no ar": RGF e SIOPS presentes, cadastro íntegro e todo período marcado classificado.

    A exceção cobre só a divergência entre as vias do SIOPS; qualquer outro motivo segue bloqueando. RGF fora do prazo
    não bloqueia quando o RGF está carregado e vencido (`rgf_carregado_e_vencido`, a mesma decisão da lacuna
    `rgf_ausente` em `fct_lacunas_conhecidas`, que a tela exibe), o SIOPS está no prazo e há outra fonte fiscal (MSC ou
    SIOPE) no prazo: a lacuna é da fonte e o veredito é `publica_por_lacuna_de_fonte`. Cidade sem RGF algum, ou com
    RGF em dia mas vazio, segue bloqueada.
    """
    slug = summary["portal_slug"]
    pending = unclassified_periods(slug, periods, classifications)
    source_gap_explained = (
        summary["rgf_carregado_e_vencido"]
        and summary["siops_presente"]
        and summary.get("outras_fontes_fiscais_no_prazo", 0) > 0
    )
    siops_divergence_covered = bool(summary["siops_periodos_com_divergencia_entre_vias"]) and slug in exceptions
    blocking = tuple(
        reason
        for reason in (
            None if summary["rgf_presente"] or source_gap_explained else "RGF ausente, incompleto ou fora do prazo",
            None if summary["siops_presente"] else "SIOPS ausente, vazio ou fora do prazo",
            "cod_ibge ausente ou repetido entre cidades" if summary["cod_ibge_orfao_ou_repetido"] else None,
            f"série curta no RGF de pessoal ({summary['series_pessoal_curtas']}): a regra dos vizinhos não se aplica"
            if summary["series_pessoal_curtas"]
            else None,
            f"{len(pending)} período(s) recente(s) dado_a_conferir sem classificação que resolva" if pending else None,
        )
        if reason is not None
    )
    siops_reason = (
        f"vias do SIOPS divergem em {summary['siops_periodos_com_divergencia_entre_vias']} ano(s) recente(s): "
        "só passa com a nota de divergência exibida (exceção registrada)"
        if summary["siops_periodos_com_divergencia_entre_vias"]
        else None
    )
    gap_reason = (
        "RGF fora do prazo na fonte: a tela explica o motivo e a cidade segue com as outras fontes fiscais no prazo"
        if source_gap_explained
        else None
    )
    reasons = tuple(
        reason for reason in (*blocking, *((siops_reason,) if siops_reason else ()), gap_reason) if reason is not None
    )
    blocked = blocking or (siops_reason and not siops_divergence_covered)
    verdict = (
        VERDICT_LOADED_NOT_PUBLISHED
        if blocked
        else VERDICT_PUBLISH_BY_EXCEPTION
        if siops_divergence_covered
        else VERDICT_PUBLISH_BY_SOURCE_GAP
        if source_gap_explained
        else VERDICT_PUBLISH
    )
    return CityVerdict(slug, verdict, reasons)


def latest_attempts(log_path: Path, slugs: set[str]) -> dict[tuple[str, str], dict[str, Any]]:
    """Última tentativa por (cidade, fonte) no JSONL da rodada, só das cidades da onda."""
    return {
        (entry["portal_slug"], entry["source"]): entry
        for entry in _read_log_entries(log_path)
        if entry["portal_slug"] in slugs
    }


def yes_no(value: bool) -> str:
    return "sim" if value else "não"


def render_report(
    wave: str,
    summaries: list[dict[str, Any]],
    periods: list[dict[str, Any]],
    classifications: dict[PeriodKey, str],
    exceptions: dict[str, str],
    attempts: dict[tuple[str, str], dict[str, Any]],
    generated_on: date,
    notes: dict[PeriodKey, str] | None = None,
    siops_divergences: list[dict[str, Any]] | None = None,
) -> str:
    verdicts = {s["portal_slug"]: evaluate_city(s, periods, classifications, exceptions) for s in summaries}
    sources = sorted({source for _, source in attempts})
    summary_rows = [
        f"| {s['portal_slug']} | {yes_no(s['rgf_presente'])} | {yes_no(s['siops_presente'])} | "
        f"{yes_no(s['siope_presente'])} | "
        f"{s['periodos_pessoal_a_conferir'] + s['periodos_divida_a_conferir']} | {s['series_pessoal_curtas']} | "
        f"{', '.join(s['fontes_ausentes']) or '-'} | "
        f"{verdicts[s['portal_slug']].verdict} |"
        for s in summaries
    ]
    verdict_rows = [
        f"- **{v.portal_slug}**: {v.verdict}"
        + (f" ({'; '.join(v.reasons)})" if v.reasons else "")
        + (f". Exceção registrada: {exceptions[v.portal_slug]}" if v.portal_slug in exceptions else "")
        for v in verdicts.values()
    ]
    tce_observations = [
        f"- **{s['portal_slug']}**: `tce_estadual` sem nenhum contrato no TCE estadual (a base não traz a cidade, ou a "
        "extração falhou). A tela mostra a lacuna `tce_estadual_sem_registros`. Observação aprovada, não bloqueia: a fonte "
        "não entra na régua."
        for s in summaries
        if s.get("tce_estadual_sem_registros")
    ]
    period_rows = [
        f"| {p['portal_slug']} | {p['dominio']} | {p['ano']} | {p['periodicidade']} {p['periodo']} | "
        f"{classifications.get(period_key(p), 'sem_classificacao')} | {p['motivo'] or '-'} | "
        f"{(notes or {}).get(period_key(p)) or '-'} |"
        for p in periods
    ]
    hidden = hidden_periods(periods)
    old_siops = [d for d in (siops_divergences or []) if not is_recent(d)]
    hidden_rows = [
        *(
            f"| {p['portal_slug']} | RGF {p['dominio']} | {p['ano']} | {p['periodicidade']} {p['periodo']} | "
            f"{classifications.get(period_key(p), 'sem_classificacao')} | {p['motivo'] or '-'} |"
            for p in sorted(hidden, key=lambda p: hidden_order(p, classifications))
        ),
        *(
            f"| {d['portal_slug']} | SIOPS 3.1 | {d['ano']} | anual | - | vias divergem em "
            f"{float(d['diferenca_pontos']):.2f} pontos percentuais |"
            for d in old_siops
        ),
    ]
    attempt_rows = [
        f"| {s['portal_slug']} | "
        + " | ".join(
            (
                f"{a['status']} ({a.get('rows') if a.get('rows') is not None else '-'} linhas, "
                f"{round(a.get('duration_seconds') or 0)} s)"
                if (a := attempts.get((s["portal_slug"], source)))
                else "-"
            )
            for source in sources
        )
        + " |"
        for s in summaries
    ]
    lines = [
        f"# Qualidade da onda {wave}",
        "",
        f"Gerado em {generated_on.isoformat()} a partir do banco local. Data de referência do prazo das fontes: "
        f"{generated_on.isoformat()} (`periodo_no_prazo` é calculado quando o dbt constrói `fct_coletas_por_fonte`; "
        "reconstrua o mart no mesmo dia). Régua de publicação do portal, não certificação "
        "contábil: RGF e SIOPS presentes (série esperada para a periodicidade e período mais recente dentro do prazo) e "
        "nenhum período recente `dado_a_conferir` sem classificação. Só o ano recente (o último com RGF da cidade e os "
        "anteriores até o parâmetro `anos_recentes_que_bloqueiam`) bloqueia; período de ano anterior não bloqueia e fica "
        "oculto na tela com o motivo. `indeterminado` recente não passa; `erro_da_fonte` e `variacao_real` passam, então "
        "aprovar as classificações é decidir o que vai ao ar.",
        "",
        "## Cidades",
        "",
        "| cidade | RGF | SIOPS | SIOPE (desejável) | períodos a conferir | séries curtas | fontes ausentes "
        "| veredito |",
        "|---|---|---|---|---|---|---|---|",
        *summary_rows,
        "",
        "## Veredito e motivos",
        "",
        *verdict_rows,
        "",
        *(["## Observações aprovadas (não bloqueiam)", "", *tce_observations, ""] if tce_observations else []),
        "## Períodos marcados dado_a_conferir",
        "",
        *(
            [
                "| cidade | domínio | ano | período | classificação | motivo | nota da classificação |",
                "|---|---|---|---|---|---|---|",
                *period_rows,
            ]
            if period_rows
            else ["Nenhum período marcado."]
        ),
        "",
        "## Períodos ocultos por ano anterior",
        "",
        *(
            [
                "Não bloqueiam a cidade. A tela não mostra o número destes períodos, qualquer que seja a classificação, e "
                "explica o motivo. Ordem: sem classificação ou `indeterminado`, `erro_da_fonte`, `variacao_real`.",
                "",
                "| cidade | fonte | ano | período | classificação | motivo |",
                "|---|---|---|---|---|---|",
                *hidden_rows,
            ]
            if hidden_rows
            else ["Nenhum período oculto."]
        ),
        "",
        "## Rodada por cidade e fonte",
        "",
        *(
            [
                "| cidade | " + " | ".join(sources) + " |",
                "|---|" + "---|" * len(sources),
                *attempt_rows,
            ]
            if sources
            else ["Sem registro da rodada para estas cidades."]
        ),
        "",
        "## Reconferência da RCL",
        "",
        "A preencher com o contador-publico: falso positivo da regra de sanidade vira achado; o corte de 30% só reabre "
        "pela regra definida na rodada anterior.",
        "",
        "## Limitações aceitas",
        "",
        "- A régua pode ter falso negativo (ex.: pessoal a 88,5% em um período que a regra de vizinhos não marca).",
        "- Quando as duas vias do SIOPS divergem acima do limiar em ano recente, a cidade só passa com a nota de "
        "divergência já exibida na tela; em ano anterior, a tela oculta o indicador do ano e a cidade não é bloqueada.",
        "- O SIOPE entra como indicador desejável, não como piso.",
        "- O corte de população é parâmetro de volume do portal, sem base legal; a população do Censo não é a do "
        "art. 63 da LRF.",
        "",
    ]
    return "\n".join(lines)


def query_rows(connection: Any, sql_name: str, portals: list[str]) -> list[dict[str, Any]]:
    sql = (SQL_DIR / sql_name).read_text(encoding="utf-8")
    return [dict(row) for row in connection.execute(text(sql), {"portais": ",".join(portals)}).mappings()]


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--onda", required=True, help="nome da onda (título do relatório)")
    parser.add_argument("--portais", nargs="+", required=True, help="slugs das cidades da onda")
    parser.add_argument(
        "--classificacoes", type=Path, nargs="+", help="CSVs com a classificação de cada período marcado (um ou vários)"
    )
    parser.add_argument("--excecoes", type=Path, help="CSV portal_slug,nota das exceções de publicação")
    parser.add_argument("--log", type=Path, default=DEFAULT_LOG_PATH, help="JSONL da rodada por cidade e fonte")
    parser.add_argument("--saida", type=Path, help="arquivo Markdown (default: saída padrão)")
    args = parser.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    try:
        assert_local_database(os.environ.get("DATABASE_URL"))
    except NonLocalDatabaseError as err:
        print(f"erro: {err}", file=sys.stderr)
        return 1

    with get_engine().connect() as connection:
        summaries = query_rows(connection, "painel_por_cidade.sql", args.portais)
        periods = query_rows(connection, "periodos_a_conferir.sql", args.portais)
        siops_divergences = query_rows(connection, "siops_divergencias_por_ano.sql", args.portais)
    missing = sorted(set(args.portais) - {s["portal_slug"] for s in summaries})
    if missing:
        print(f"erro: cidade(s) sem cadastro no banco: {', '.join(missing)}", file=sys.stderr)
        return 1
    report = render_report(
        args.onda,
        summaries,
        periods,
        read_classifications_from_files(args.classificacoes),
        read_exceptions(args.excecoes),
        latest_attempts(args.log, set(args.portais)),
        date.today(),
        read_classification_notes_from_files(args.classificacoes),
        siops_divergences,
    )
    if args.saida:
        args.saida.write_text(report, encoding="utf-8")
        logger.info("Relatório gravado em %s", args.saida)
    else:
        print(report)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
