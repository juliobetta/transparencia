"""CLI: extract raw data from portal API → data/raw_runs/<timestamp>/."""

import argparse
import csv
import json
import logging
from datetime import date, datetime
from pathlib import Path
from typing import Any

from elt.core.competencias import parse_competencias
from elt.core.config import PortalConfig
from elt.extract.endpoints import endpoint_configs_for
from elt.extract.errors import UNEXPECTED_ERROR, classify_error
from elt.load.coletas import MUNICIPAL_PORTAL_SOURCE

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger(__name__)


def _log_failed(
    run_dir: Path,
    listagem: str,
    empresa: str,
    year: int,
    error: Exception | str,
    fonte: str = MUNICIPAL_PORTAL_SOURCE,
    erro_codigo: str | None = None,
) -> None:
    """Registra a falha com a fonte do catálogo e o código estável; o loader decide por eles, não pelo texto."""
    codigo = erro_codigo or (classify_error(error) if isinstance(error, BaseException) else UNEXPECTED_ERROR)
    log_file = run_dir / "failed_requests.csv"
    file_exists = log_file.exists()
    with open(log_file, "a", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        if not file_exists:
            writer.writerow(["timestamp", "listagem", "empresa", "year", "error", "fonte", "erro_codigo"])
        writer.writerow([datetime.now().isoformat(), listagem, empresa, year, str(error), fonte, codigo])


def _write_json(path: Path, rows: list[dict[str, Any]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(rows, ensure_ascii=False, indent=2, default=str))


def main() -> None:
    parser = argparse.ArgumentParser(description="Extract raw data from portal API")
    parser.add_argument("--portal", required=True, help="Portal slug (e.g. nome-do-municipio-uf)")
    parser.add_argument("--years", nargs="+", type=int, help="Years to extract (default: all since ano_inicial)")
    parser.add_argument(
        "--months",
        nargs="+",
        type=int,
        help="MSC competences (YYYYMM): one request per month instead of the whole year; only with --only siconfi_msc",
    )
    parser.add_argument(
        "--only", nargs="+", help="Extract only these sources (one or more listagem endpoints or source keys)"
    )
    parser.add_argument(
        "--incremental",
        action="store_true",
        help="PNCP: não consulta de novo as compras já carregadas e encerradas (sem --incremental, carga completa)",
    )
    parser.add_argument(
        "--delta",
        action="store_true",
        help="SICONFI RGF: baixa só os períodos que o extrato de entregas lista e o raw ainda não tem",
    )
    parser.add_argument(
        "--run-dir",
        type=Path,
        help="Pasta da rodada (default: data/raw_runs/<portal>/<timestamp>); o orquestrador passa uma própria por fonte",
    )
    args = parser.parse_args()

    msc_only_keys = {"siconfi_msc", "siconfi_msc_patrimonial"}
    if args.months and not (args.only and set(args.only) <= msc_only_keys):
        parser.error("--months só vale com --only siconfi_msc: as demais fontes não têm janela mensal")
    try:
        competencias = parse_competencias(args.months) if args.months else []
    except ValueError as err:
        parser.error(str(err))

    portal = PortalConfig.load(args.portal)
    if not portal.provider:
        logger.info("Portal %s has no municipal provider; running national sources only", portal.slug)
    endpoints = endpoint_configs_for(portal)

    years = args.years or list(range(portal.ano_inicial, date.today().year + 1))

    siconfi_keys = {"siconfi", "siconfi_msc", "siconfi_msc_patrimonial"}
    siconfi_rgf_keys = {"siconfi", "siconfi_rgf"}
    pncp_keys = {"pncp", "pncp_compras", "pncp_itens"}
    obrasgov_keys = {"obrasgov"}
    tcerj_keys = {"tce_estadual", "tcerj_contratos"}
    emendas_federais_keys = {"emendas_federais"}
    farmacia_sus_keys = {"farmacia_sus"}
    # Coleta estadual por sistema de origem: só quando nomeada (uma chamada por município da UF).
    farmacia_sus_uf_keys = {"farmacia_sus_uf"}
    # SIOPE e SIOPS só rodam quando nomeados: sem --only o pipeline diário não os inclui.
    siope_keys = {"siope"}
    siops_keys = {"siops"}
    # Chave de grupo: todas as listagens do portal da prefeitura (sem criar fonte nova por sistema).
    portal_municipal_key = "portal_municipal"
    only = set(args.only or [])
    if only:
        valid = (
            [e.listagem for e in endpoints]
            + list(siconfi_keys | siconfi_rgf_keys)
            + list(pncp_keys)
            + list(obrasgov_keys)
            + list(tcerj_keys)
            + list(emendas_federais_keys)
            + list(farmacia_sus_keys)
            + list(farmacia_sus_uf_keys)
            + list(siope_keys)
            + list(siops_keys)
            + [portal_municipal_key]
        )
        unknown = sorted(only - set(valid))
        if unknown:
            raise ValueError(f"Unknown listagem: {unknown!r}. Valid: {valid}")
        # portal_municipal mantem todas as listagens, mesmo combinada com chaves de outras fontes.
        if portal_municipal_key not in only:
            endpoints = [e for e in endpoints if e.listagem in only]

    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    run_dir = args.run_dir or Path(f"data/raw_runs/{portal.slug}/{timestamp}")
    run_dir.mkdir(parents=True, exist_ok=True)
    logger.info("Saving raw data to %s", run_dir)

    entities = portal.load_orgaos()

    for config in endpoints:
        effective_base_url = config.base_url or portal.base_host
        try:
            extractor = config.extractor_cls(
                config.base_path,
                config.listagem,
                config.table,
                [],
                config.extra,
                None,
                base_url=effective_base_url,
                portal_slug=portal.slug,
            )
        except TypeError:
            extractor = config.extractor_cls(
                config.base_path,
                config.listagem,
                config.table,
                [],
                config.extra,
                None,
                base_url=effective_base_url,
            )
        for empresa_id, empresa_name in entities.items():
            for year in years:
                try:
                    rows = extractor.extract(empresa_id, year)
                    out = run_dir / config.table / f"{empresa_id}_{year}.json"
                    out.parent.mkdir(parents=True, exist_ok=True)
                    out.write_text(json.dumps(rows, ensure_ascii=False, indent=2))
                    logger.info(
                        "Extracted %s / %s / %d → %d rows",
                        config.listagem,
                        empresa_name,
                        year,
                        len(rows),
                    )
                except Exception as exc:
                    logger.warning("Failed: %s / %s / %d: %s", config.listagem, empresa_name, year, exc)
                    _log_failed(run_dir, config.listagem, empresa_name, year, exc)

    if not only or only & siconfi_keys:
        from elt.extract.siconfi_msc import SiconfiMscExtractor

        logger.info("Extracting SICONFI MSC Patrimonial for IBGE %s...", portal.cod_ibge)
        siconfi_extractor = SiconfiMscExtractor()
        # Cada janela vira um arquivo: o mês pedido (AAAAMM) ou o ano inteiro.
        janelas: list[tuple[str, int, int | None]] = [(f"{ano}_{mes:02d}", ano, mes) for ano, mes in competencias] or [
            (str(year), year, None) for year in years
        ]
        for sufixo, year, mes in janelas:
            try:
                siconfi_rows = (
                    siconfi_extractor.extract_competencias(portal.cod_ibge, [(year, mes)])
                    if mes
                    else siconfi_extractor.extract_ano(portal.cod_ibge, year)
                )
                out = run_dir / "siconfi_msc_patrimonial" / f"{portal.cod_ibge}_{sufixo}.json"
                out.parent.mkdir(parents=True, exist_ok=True)
                out.write_text(json.dumps(siconfi_rows, ensure_ascii=False, indent=2))
                logger.info(
                    "Extracted siconfi_msc_patrimonial / %s / %s → %d rows",
                    portal.slug,
                    sufixo,
                    len(siconfi_rows),
                )
            except Exception as exc:
                logger.warning("Failed: siconfi_msc_patrimonial / %s / %s: %s", portal.slug, sufixo, exc)
                _log_failed(run_dir, "siconfi_msc_patrimonial", str(portal.cod_ibge), year, exc, fonte="siconfi_msc")

    if not only or only & siconfi_rgf_keys:
        from elt.extract.siconfi_rgf import SiconfiRgfExtractor, read_periodos_carregados

        logger.info("Extracting SICONFI RGF (Anexos 01, 02 e 06) for IBGE %s...", portal.cod_ibge)
        rgf_extractor = SiconfiRgfExtractor()
        for year in years:
            try:
                rgf_rows = rgf_extractor.extract_ano(
                    portal.cod_ibge,
                    year,
                    periodos_carregados=read_periodos_carregados(portal.slug, year) if args.delta else None,
                )
                out = run_dir / "siconfi_rgf" / f"{portal.cod_ibge}_{year}.json"
                out.parent.mkdir(parents=True, exist_ok=True)
                out.write_text(json.dumps(rgf_rows, ensure_ascii=False, indent=2))
                logger.info("Extracted siconfi_rgf / %s / %d → %d rows", portal.slug, year, len(rgf_rows))
            except Exception as exc:
                logger.warning("Failed: siconfi_rgf / %s / %d: %s", portal.slug, year, exc)
                _log_failed(run_dir, "siconfi_rgf", str(portal.cod_ibge), year, exc, fonte="siconfi_rgf")

    if not only or only & pncp_keys:
        # O CNPJ vem do cadastro (cnpj_prefeitura); sem ele, da entidade padrão do seed de órgãos da cidade.
        portal_cnpj = portal.cnpj_prefeitura or None
        if not portal_cnpj and portal.has_municipal_provider:
            try:
                with open(portal.orgaos_csv_path, newline="", encoding="utf-8") as f:
                    portal_cnpj = next(
                        (
                            r.get("cnpj")
                            for r in csv.DictReader(f)
                            if r.get("empresa_id") == str(portal.empresa_padrao) and r.get("cnpj")
                        ),
                        None,
                    )
            except OSError:
                portal_cnpj = None

        portal_cnpj = "".join(ch for ch in str(portal_cnpj or "") if ch.isdigit()) or None
        if args.years:
            logger.warning(
                "pncp / %s: --years não vale para o PNCP (janela fixa de 12 meses a partir de hoje); "
                "compras mais antigas já carregadas não são atualizadas",
                portal.slug,
            )

        if not portal_cnpj:
            logger.warning(
                "Skipped: pncp / %s: sem CNPJ no cadastro (cnpj_prefeitura) nem no seed de órgãos", portal.slug
            )
        else:
            logger.info(
                "Extracting PNCP headers for %s (CNPJ: %s, IBGE: %s)...", portal.slug, portal_cnpj, portal.cod_ibge
            )
            try:
                from elt.extract.pncp import MODE_FULL, MODE_INCREMENTAL, PncpRateLimited, extract_compras_por_municipio

                since = None
                if args.incremental:
                    from elt.core.db import get_engine
                    from elt.load.pncp import read_last_extraction

                    since = read_last_extraction(get_engine(), portal_cnpj)
                try:
                    counts = extract_compras_por_municipio(
                        cnpj=portal_cnpj,
                        cod_ibge=portal.cod_ibge,
                        modo=MODE_INCREMENTAL if args.incremental else MODE_FULL,
                        desde=since,
                        run_dir=run_dir,
                    )
                    logger.info("Extracted PNCP headers for %s: %s", portal.slug, counts)
                except PncpRateLimited as exc:
                    # O motivo e a pausa ficam em pncp/requests.json; o runner pausa a rodada e a retomada recomeça aqui.
                    logger.warning("PNCP rate limited: %s / %s: %s", portal.slug, "pncp", exc)
            except Exception as exc:
                logger.warning("Failed: pncp / %s: %s", portal.slug, exc)
                _log_failed(run_dir, "pncp", portal.slug, years[-1] if years else 0, exc, fonte="pncp")

    if not only or only & obrasgov_keys:
        from elt.extract.obrasgov import ObrasGovExtractor

        logger.info("Extracting ObrasGov data for %s (cod_ibge: %s)...", portal.slug, portal.cod_ibge)
        try:
            obrasgov_extractor = ObrasGovExtractor()
            obrasgov_data = obrasgov_extractor.extract(portal_slug=portal.slug, cod_ibge=portal.cod_ibge)
            obrasgov_dir = run_dir / "obrasgov"
            obrasgov_dir.mkdir(parents=True, exist_ok=True)
            for key, rows in obrasgov_data.items():
                out = obrasgov_dir / f"{key}.json"
                out.write_text(json.dumps(rows, ensure_ascii=False, indent=2))
                logger.info("Extracted obrasgov / %s / %s → %d rows", portal.slug, key, len(rows))
        except Exception as exc:
            logger.warning("Failed: obrasgov / %s: %s", portal.slug, exc)
            _log_failed(run_dir, "obrasgov", portal.slug, years[-1] if years else 0, exc, fonte="obrasgov")

    if not only or only & tcerj_keys:
        from elt.extract.tcerj import TcerjExtractor, serves_uf

        # Só portais sem provedor municipal: os demais já têm portal próprio e ficam fora desta fonte.
        if not portal.provider and serves_uf(portal.uf):
            logger.info("Extracting TCE-RJ contracts for %s (entity: %s)...", portal.slug, portal.nome_ente_tcerj)
            try:
                tcerj_data = TcerjExtractor().extract(portal.nome_ente_tcerj, years)
                for dataset, rows_by_year in tcerj_data.items():
                    for year, rows in rows_by_year.items():
                        _write_json(run_dir / dataset / f"{year}.json", rows)
                        logger.info("Extracted %s / %s / %d → %d rows", dataset, portal.slug, year, len(rows))
            except Exception as exc:
                logger.warning("Failed: tcerj / %s: %s", portal.slug, exc)
                _log_failed(run_dir, "tcerj", portal.slug, years[-1] if years else 0, exc, fonte="tce_estadual")
        else:
            logger.info(
                "TCE-RJ source not applicable to %s (provider %r, UF %s); skipping",
                portal.slug,
                portal.provider,
                portal.uf,
            )

    if not only or only & emendas_federais_keys:
        from elt.extract.emendas_federais import extract_to_directory

        logger.info("Extracting federal amendments for %s (cod_ibge: %s)...", portal.slug, portal.cod_ibge)
        try:
            federal_data = extract_to_directory(portal.uf, portal.cidade_clean, portal.cod_ibge)
            for dataset in ("principal", "por_favorecido", "plano_transferencia_especial", "convenios", "parcerias"):
                _write_json(run_dir / f"emendas_federais_{dataset}" / "rows.json", federal_data[dataset])
                logger.info(
                    "Extracted emendas_federais_%s / %s → %d rows (file date %s)",
                    dataset,
                    portal.slug,
                    len(federal_data[dataset]),
                    federal_data["data_arquivo"],
                )
            logger.info(
                "emendas_federais / %s: %d beneficiary rows left out (not a legal entity)",
                portal.slug,
                federal_data["favorecidos_fora_do_raw"],
            )
            logger.info(
                "emendas_federais / %s: %d rows without an amendment code (kept in raw, left out of the mart)",
                portal.slug,
                federal_data["linhas_sem_codigo_de_emenda"],
            )
        except Exception as exc:
            logger.warning("Failed: emendas_federais / %s: %s", portal.slug, exc)
            _log_failed(run_dir, "emendas_federais", portal.slug, 0, exc, fonte="emendas_federais")

    if not only or only & farmacia_sus_keys:
        from elt.extract.farmacia_sus import FarmaciaSusExtractor

        logger.info("Extracting Farmácia SUS data for %s (cod_ibge: %s)...", portal.slug, portal.cod_ibge)
        try:
            farmacia_extractor = FarmaciaSusExtractor()
            farmacia_data = farmacia_extractor.extract(portal_slug=portal.slug, cod_ibge=portal.cod_ibge)
            farmacia_error_code = getattr(farmacia_extractor, "last_error_code", None)
            if farmacia_error_code:
                # A coleta com falha preserva o estoque e só gera coletas.json; o código segue para o loader pelo CSV.
                _log_failed(
                    run_dir,
                    "farmacia_sus",
                    portal.slug,
                    years[-1] if years else 0,
                    farmacia_extractor.last_error_message or farmacia_error_code,
                    fonte="farmacia_sus",
                    erro_codigo=farmacia_error_code,
                )
            farmacia_dir = run_dir / "farmacia_sus"
            farmacia_dir.mkdir(parents=True, exist_ok=True)
            for key, rows in farmacia_data.items():
                out = farmacia_dir / f"{key}.json"
                out.write_text(json.dumps(rows, ensure_ascii=False, indent=2))
                logger.info("Extracted farmacia_sus / %s / %s → %d rows", portal.slug, key, len(rows))
        except Exception as exc:
            logger.warning("Failed: farmacia_sus / %s: %s", portal.slug, exc)
            _log_failed(run_dir, "farmacia_sus", portal.slug, years[-1] if years else 0, exc, fonte="farmacia_sus")

    if only & farmacia_sus_uf_keys:
        from elt.extract.farmacia_sus import FarmaciaSusExtractor, extract_municipios_por_sistema

        logger.info("Extracting Farmácia SUS source systems for the UF of %s...", portal.slug)
        try:
            uf_rows = extract_municipios_por_sistema(FarmaciaSusExtractor(), portal.cod_ibge)
            _write_json(run_dir / "farmacia_sus_uf" / "municipios_por_sistema.json", uf_rows)
            logger.info("Extracted farmacia_sus_uf / %s → %d rows", portal.slug, len(uf_rows))
        except Exception as exc:
            # Fonte própria no catálogo: a falha é registrada sem marcar o estoque da farmácia do portal como falho.
            logger.warning("Failed: farmacia_sus_uf / %s: %s", portal.slug, exc)
            _log_failed(
                run_dir, "farmacia_sus_uf", portal.slug, years[-1] if years else 0, exc, fonte="farmacia_sus_uf"
            )

    if only & siope_keys:
        from elt.extract.siope import SiopeSemDadosError, extrair_siope

        logger.info("Extracting SIOPE indicators for %s...", portal.slug)
        try:
            siope_rows = extrair_siope(portal, args.years)
            _write_json(run_dir / "siope_indicadores" / "indicadores.json", siope_rows)
            logger.info("Extracted siope_indicadores / %s → %d rows", portal.slug, len(siope_rows))
        except SiopeSemDadosError as exc:
            # A fonte não tem o município: coleta vazia (no_data), sem registrar falha.
            logger.warning("SIOPE sem dados / %s: %s", portal.slug, exc)
            _write_json(run_dir / "siope_indicadores" / "indicadores.json", [])
        except Exception as exc:
            logger.warning("Failed: siope / %s: %s", portal.slug, exc)
            _log_failed(run_dir, "siope", portal.slug, years[-1] if years else 0, exc, fonte="siope")

    if only & siops_keys:
        from elt.extract.siops import SiopsExtractor, extrair_siops, slowest_requests

        logger.info("Extracting SIOPS indicators for %s...", portal.slug)
        siops_extractor = SiopsExtractor()
        try:
            siops_rows = extrair_siops([portal], args.years, siops_extractor)
            _write_json(run_dir / "siops_indicadores" / "indicadores.json", siops_rows)
            logger.info("Extracted siops_indicadores / %s → %d rows", portal.slug, len(siops_rows))
        except Exception as exc:
            logger.warning("Failed: siops / %s: %s", portal.slug, exc)
            _log_failed(run_dir, "siops", portal.slug, years[-1] if years else 0, exc, fonte="siops")
        logger.info("SIOPS slowest requests for %s: %s", portal.slug, slowest_requests(siops_extractor))

    logger.info("Extraction complete → %s", run_dir)


if __name__ == "__main__":
    main()
