"""Extrator dos indicadores de saúde do SIOPS (Ministério da Saúde).

Duas vias, ambas por HTTP simples e sem contrato de estabilidade (raspagem de HTML):

- `tabnet`: série histórica do TABNET (`SerHist/municipio/mIndicadores.def`). Uma requisição por indicador e ano
  devolve os 5.570 municípios; o extrator filtra pelos `cod_ibge` dos portais. Só existe para ano fechado.
- `consulta_ano`: página `relindicadoresmun2.php`, a mesma que o Poder Executivo vê no SIOPS. Cobre o ano fechado
  (6º bimestre) e o ano em andamento (bimestre mais avançado já transmitido, valor acumulado parcial).

Toda resposta é validada antes de gravar; qualquer divergência de formato encerra a carga sem gravar nada
(ver `SiopsError`). "Não houve transmissão" é sem dado (valor nulo), nunca zero. Divergência numérica entre as
duas vias não aborta a carga: as duas linhas são gravadas e o dbt expõe a divergência.
"""

import html
import logging
import re
import time
from dataclasses import dataclass
from datetime import date, datetime, timezone
from decimal import Decimal
from typing import Any
from urllib.parse import urlencode

import requests

from elt.core.config import PortalConfig

logger = logging.getLogger(__name__)

SIOPS_CONSULTA_URL = "http://siops.datasus.gov.br/relindicadoresmun2.php"
SIOPS_TABNET_URL = "http://siops-asp.datasus.gov.br/cgi/tabcgi.exe?SIOPS/SerHist/municipio/mIndicadores.def"
SIOPS_USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36"
)

VIA_TABNET = "tabnet"
VIA_CONSULTA_ANO = "consulta_ano"
TIPO_PERIODO_ANUAL = "anual"
TIPO_PERIODO_BIMESTRAL = "bimestral"
PERIODO_FECHAMENTO = 6
PERIODOS_PARCIAIS_DECRESCENTES = (5, 4, 3, 2, 1)
# `cmbPeriodo` da consulta por ano: código do formulário de cada bimestre.
CODIGO_PERIODO_CONSULTA = {1: "12", 2: "14", 3: "1", 4: "18", 5: "20", 6: "2"}

UNIDADE_PERCENTUAL = "percentual"
UNIDADE_MONETARIA = "monetario"

# Indicadores exibidos ao cidadão: presentes nas duas vias para a conferência.
INDICADORES_TELA: dict[str, dict[str, str]] = {
    "2.1": {"incremento": "2.1_D.Total_Saúde/Hab", "unidade": UNIDADE_MONETARIA},
    "3.1": {"incremento": "3.1_%Transf.SUS/D.Total", "unidade": UNIDADE_PERCENTUAL},
    "3.2": {"incremento": "3.2_%R.Próprios_em_Saúde-EC_29", "unidade": UNIDADE_PERCENTUAL},
}
INDICADOR_MINIMO = "3.2"
# Percentual que é razão entre dois fluxos distintos, sem teto de 100: o 3.1 divide as transferências do SUS (receita)
# pela despesa total com saúde, e passa de 100 quando o município recebeu mais do que gastou no período. No TABNET de
# 2025, 144 de 5.568 municípios passam de 100 (máximo 1.250); o 3.2 (parte de um todo) vai de 13 a 47.
INDICADORES_SEM_TETO_PERCENTUAL = frozenset({"3.1"})
# Valores absolutos (só no TABNET) que permitem conciliar o 3.2 com o cálculo próprio do dbt.
INDICADORES_BASE: dict[str, dict[str, str]] = {
    "receita_impostos_transferencias_constitucionais": {
        "incremento": "R.Impostos_e_Transf.Const",
        "unidade": UNIDADE_MONETARIA,
    },
    "despesa_recursos_proprios": {"incremento": "D.R.Próprios", "unidade": UNIDADE_MONETARIA},
    "despesa_total_saude": {"incremento": "D.Total_Saúde", "unidade": UNIDADE_MONETARIA},
}
INDICADORES_TABNET = {**INDICADORES_TELA, **INDICADORES_BASE}

# O TABNET devolve ~5.570 municípios; abaixo disto a resposta veio truncada ou é outra página.
MINIMO_MUNICIPIOS_TABNET = 1000
TAMANHO_CODIGO_SIOPS = 6
TOLERANCIA_DIVERGENCIA = Decimal("0.01")

_RE_LINHA_TABNET = re.compile(r'^"(\d{6}) .*"$')
_RE_NUMERO_TABNET = re.compile(r"^-?\d+(,\d+)?$")
_RE_NUMERO_CONSULTA = re.compile(r"^-?\d{1,3}(\.\d{3})*,\d+$|^-?\d+,\d+$")
_RE_CABECALHO_CONSULTA = re.compile(r"Ano-Base:\s*(\d{4})\s*-\s*(\d)º\s*Bimestre", re.IGNORECASE)
_RE_CODIGO_CONSULTA = re.compile(r"Código:\s*(\d{6})")
_RE_LINHA_CONSULTA = re.compile(
    r'<td[^>]*class="td2 tdc linha"[^>]*>\s*(\d\.\d+)\s*</td>.*?<td[^>]*class="tdr caixa"[^>]*>(.*?)</td>',
    re.DOTALL,
)


class SiopsError(RuntimeError):
    """Resposta inesperada, incompleta ou indisponível: a carga termina sem gravar nada."""


def codigo_siops(cod_ibge: int) -> str:
    """Código do município no SIOPS: o IBGE sem o dígito verificador (6 dígitos)."""
    codigo = str(cod_ibge)[:TAMANHO_CODIGO_SIOPS]
    if len(codigo) != TAMANHO_CODIGO_SIOPS or not codigo.isdigit():
        raise SiopsError(f"cod_ibge inválido para derivar o código SIOPS: {cod_ibge}")
    return codigo


def codigo_uf(cod_ibge: int) -> str:
    return str(cod_ibge)[:2]


def validar_faixa(valor: Decimal | None, unidade: str, contexto: str, tem_teto: bool = True) -> Decimal | None:
    """Valor negativo é suspeito em qualquer indicador; o teto de 100 vale só para o percentual que tem teto."""
    if valor is None:
        return None
    if valor < 0 or (tem_teto and unidade == UNIDADE_PERCENTUAL and valor > 100):
        raise SiopsError(f"Valor fora da faixa válida no SIOPS ({contexto}): {valor}")
    return valor


def parse_tabnet(corpo: str, incremento: str) -> dict[str, Decimal | None]:
    """Lê a tabela `<PRE>` do TABNET: código de 6 dígitos -> valor (nulo quando a fonte traz '...')."""
    achado = re.search(r"<PRE>(.*?)</PRE>", corpo, re.IGNORECASE | re.DOTALL)
    if not achado:
        raise SiopsError("Resposta do TABNET sem bloco de dados (<PRE>)")
    linhas = [linha.strip() for linha in achado.group(1).splitlines() if linha.strip().startswith('"')]
    if not linhas:
        raise SiopsError("Resposta do TABNET sem linhas de dados")
    rotulo = html.unescape(linhas[0].split(";", 1)[-1]).strip('"')
    if rotulo != incremento.replace("_", " ") and rotulo != incremento:
        raise SiopsError(f"Coluna inesperada no TABNET: {rotulo!r}, esperado {incremento!r}")

    def ler(linha: str) -> tuple[str, Decimal | None]:
        # O nome do município vem com entidade HTML (`Porci&uacute;ncula`): o `;` dela quebra um split simples.
        # O valor é sempre o que vem depois do último `;`.
        nome, _, bruto = linha.rpartition(";")
        if not _RE_LINHA_TABNET.match(nome):
            raise SiopsError(f"Linha do TABNET com formato inesperado: {linha!r}")
        if bruto == "...":
            return nome[1:7], None
        if not _RE_NUMERO_TABNET.match(bruto):
            raise SiopsError(f"Valor do TABNET com formato inesperado: {linha!r}")
        return nome[1:7], Decimal(bruto.replace(",", "."))

    pares = [ler(linha) for linha in linhas[1:] if not linha.startswith('"Total";')]
    codigos = [codigo for codigo, _ in pares]
    if len(set(codigos)) != len(codigos):
        raise SiopsError("Município repetido na resposta do TABNET")
    if len(pares) < MINIMO_MUNICIPIOS_TABNET:
        raise SiopsError(f"Resposta do TABNET com poucos municípios ({len(pares)}): provável truncamento")
    return dict(pares)


def parse_consulta_ano(corpo: str, codigo: str, ano: int, periodo: int) -> dict[str, Decimal | None] | None:
    """Lê a página de indicadores do município. `None` = não houve transmissão (sem dado, nunca zero)."""
    texto = html.unescape(corpo)
    if "Não houve transmissão de dados" in texto:
        return None
    cabecalho = _RE_CABECALHO_CONSULTA.search(texto)
    codigo_pagina = _RE_CODIGO_CONSULTA.search(texto)
    if "<table" not in texto or not cabecalho or not codigo_pagina:
        raise SiopsError(f"Página do SIOPS sem tabela de indicadores ({codigo}, {ano}, bimestre {periodo})")
    if codigo_pagina.group(1) != codigo or (int(cabecalho.group(1)), int(cabecalho.group(2))) != (ano, periodo):
        raise SiopsError(
            f"Página do SIOPS fora do pedido: pediu {codigo}/{ano}/{periodo}, "
            f"veio {codigo_pagina.group(1)}/{cabecalho.group(1)}/{cabecalho.group(2)}"
        )
    por_codigo: dict[str, Decimal | None] = {}
    for indicador, bruto in _RE_LINHA_CONSULTA.findall(texto):
        if indicador in por_codigo:
            raise SiopsError(f"Indicador {indicador} repetido na página do SIOPS ({codigo}, {ano})")
        limpo = re.sub(r"[%\s]|R\$", "", bruto.replace("\xa0", ""))
        if not _RE_NUMERO_CONSULTA.match(limpo):
            raise SiopsError(f"Valor do indicador {indicador} com formato inesperado no SIOPS: {bruto.strip()!r}")
        por_codigo[indicador] = Decimal(limpo.replace(".", "").replace(",", "."))
    ausentes = [c for c in INDICADORES_TELA if c not in por_codigo]
    if ausentes:
        raise SiopsError(f"Indicadores ausentes na página do SIOPS ({codigo}, {ano}): {', '.join(ausentes)}")
    return {c: por_codigo[c] for c in INDICADORES_TELA}


def vias_incompletas(linhas: list[dict[str, Any]]) -> list[str]:
    """Descrições dos indicadores de tela com valor em só uma das vias (a outra sem transmissão)."""
    por_chave: dict[tuple[Any, ...], dict[str, Decimal | None]] = {}
    for linha in linhas:
        if linha["codigo_indicador"] in INDICADORES_TELA:
            chave = (linha["portal_slug"], linha["ano"], linha["periodo"], linha["codigo_indicador"])
            por_chave.setdefault(chave, {})[linha["via"]] = linha["valor"]
    return [
        f"{portal} {ano} bimestre {periodo} indicador {indicador}: tabnet={vias.get(VIA_TABNET)} "
        f"consulta_ano={vias.get(VIA_CONSULTA_ANO)}"
        for (portal, ano, periodo, indicador), vias in sorted(por_chave.items())
        if VIA_TABNET in vias
        and VIA_CONSULTA_ANO in vias
        and (vias[VIA_TABNET] is None) != (vias[VIA_CONSULTA_ANO] is None)
    ]


def divergencias_entre_vias(linhas: list[dict[str, Any]]) -> list[tuple[str, str]]:
    """Pares (indicador, descrição) dos indicadores de tela cujo valor difere entre as duas vias (ambas com valor)."""
    por_chave: dict[tuple[Any, ...], dict[str, Decimal | None]] = {}
    for linha in linhas:
        if linha["codigo_indicador"] in INDICADORES_TELA:
            chave = (linha["portal_slug"], linha["ano"], linha["periodo"], linha["codigo_indicador"])
            por_chave.setdefault(chave, {})[linha["via"]] = linha["valor"]

    def diverge(vias: dict[str, Decimal | None]) -> bool:
        tabnet, consulta = vias.get(VIA_TABNET), vias.get(VIA_CONSULTA_ANO)
        return tabnet is not None and consulta is not None and abs(tabnet - consulta) > TOLERANCIA_DIVERGENCIA

    return [
        (
            indicador,
            f"{portal} {ano} bimestre {periodo} indicador {indicador}: tabnet={vias[VIA_TABNET]} "
            f"consulta_ano={vias[VIA_CONSULTA_ANO]}",
        )
        for (portal, ano, periodo, indicador), vias in sorted(por_chave.items())
        if diverge(vias)
    ]


@dataclass(frozen=True)
class ResultadoSiops:
    """Resultado do lote: linhas só das cidades completas e o motivo da falha das demais (chave = `portal_slug`)."""

    linhas: dict[str, list[dict[str, Any]]]
    erros: dict[str, str]


class SiopsExtractor:
    def __init__(self, min_interval_seconds: float = 1.0, max_retries: int = 3, timeout: int = 120) -> None:
        self.min_interval_seconds = min_interval_seconds
        self.max_retries = max_retries
        self.timeout = timeout
        self._last_request_time = 0.0
        self.metricas: list[tuple[str, float]] = []

    def _wait_rate_limit(self) -> None:
        if self.min_interval_seconds <= 0:
            return
        elapsed = time.monotonic() - self._last_request_time
        if elapsed < self.min_interval_seconds:
            time.sleep(self.min_interval_seconds - elapsed)

    def _post(self, url: str, campos: list[tuple[str, str]]) -> str:
        """POST em latin1 (o TABNET recusa UTF-8) com limite de taxa e retry só para falha transitória."""
        corpo = urlencode(campos, encoding="latin1").encode("ascii")
        headers = {"User-Agent": SIOPS_USER_AGENT, "Content-Type": "application/x-www-form-urlencoded"}
        backoff = 2.0
        ultimo_erro: Exception | None = None

        for tentativa in range(1, self.max_retries + 1):
            self._wait_rate_limit()
            inicio = time.monotonic()
            self._last_request_time = inicio
            try:
                resp = requests.post(url, data=corpo, headers=headers, timeout=self.timeout)
            except requests.RequestException as err:
                ultimo_erro = err
            else:
                self.metricas.append((url, time.monotonic() - inicio))
                if resp.status_code == 200:
                    return resp.content.decode("latin1")
                if resp.status_code not in (429, 500, 502, 503, 504):
                    raise SiopsError(f"HTTP {resp.status_code} inesperado do SIOPS")
                ultimo_erro = requests.HTTPError(f"HTTP {resp.status_code} do SIOPS")
            logger.warning("Falha transitória no SIOPS (tentativa %s/%s): %s", tentativa, self.max_retries, ultimo_erro)
            if tentativa < self.max_retries:
                time.sleep(backoff)
                backoff *= 2

        raise SiopsError(f"SIOPS indisponível após {self.max_retries} tentativas") from ultimo_erro

    def baixar_tabnet(self, ano: int, incremento: str) -> dict[str, Decimal | None]:
        campos = [
            ("Linha", "Munic-BR"),
            ("Coluna", "--Não-Ativa--"),
            ("Incremento", incremento),
            ("Arquivos", f"indmun{ano % 100:02d}.dbf"),
            ("SAno", "TODAS_AS_CATEGORIAS__"),
            ("formato", "prn"),
            ("mostre", "Mostra"),
        ]
        return parse_tabnet(self._post(SIOPS_TABNET_URL, campos), incremento)

    def consultar_ano(self, cod_ibge: int, ano: int, periodo: int) -> dict[str, Decimal | None] | None:
        codigo = codigo_siops(cod_ibge)
        campos = [
            ("cmbAno", str(ano)),
            ("cmbUF", codigo_uf(cod_ibge)),
            ("cmbPeriodo", CODIGO_PERIODO_CONSULTA[periodo]),
            ("cmbMunicipio[]", codigo),
            ("BtConsultar", "Consultar"),
        ]
        return parse_consulta_ano(self._post(SIOPS_CONSULTA_URL, campos), codigo, ano, periodo)

    def extrair(self, portais: list[PortalConfig], anos: list[int] | None = None) -> list[dict[str, Any]]:
        """Extrai as duas vias de todos os portais. Tudo ou nada: qualquer lacuna levanta `SiopsError`."""
        resultado = self.extrair_por_cidade(portais, anos)
        if resultado.erros:
            raise SiopsError(next(iter(resultado.erros.values())))
        return [item for portal in portais for item in resultado.linhas[portal.slug]]

    def extrair_por_cidade(self, portais: list[PortalConfig], anos: list[int] | None = None) -> ResultadoSiops:
        """Extrai o lote com um TABNET por ano para todas as cidades; tudo ou nada vale por cidade.

        Cidade com lacuna, indicador ausente ou divergência crítica entre as vias entra em `erros` e não grava nenhuma
        linha; as demais seguem. TABNET fora do ar ainda levanta `SiopsError` (vale para o lote inteiro). A cidade é
        casada com a linha do TABNET pelo código de 6 dígitos e toda linha leva o `portal_slug` dela.
        """
        ano_corrente = date.today().year
        anos_por_portal = {p.slug: anos or list(range(p.ano_inicial, ano_corrente + 1)) for p in portais}
        anos_fechados = sorted({a for lista in anos_por_portal.values() for a in lista if a < ano_corrente})
        coletado_em = datetime.now(timezone.utc).isoformat()

        def tabnet_do_ano(ano: int, incremento: str) -> dict[str, Decimal | None]:
            try:
                return self.baixar_tabnet(ano, incremento)
            except SiopsError as err:
                raise SiopsError(f"TABNET de {ano} indisponível ou ainda não publicado: {err}") from err

        tabnet = {
            (ano, codigo): tabnet_do_ano(ano, meta["incremento"])
            for ano in anos_fechados
            for codigo, meta in INDICADORES_TABNET.items()
        }

        def linha(
            portal: PortalConfig, ano: int, periodo: int, tipo: str, via: str, indicador: str, valor: Any
        ) -> dict[str, Any]:
            unidade = INDICADORES_TABNET[indicador]["unidade"]
            return {
                "portal_slug": portal.slug,
                "ano": ano,
                "periodo": periodo,
                "tipo_periodo": tipo,
                "via": via,
                "codigo_indicador": indicador,
                "unidade": unidade,
                "valor": validar_faixa(
                    valor,
                    unidade,
                    f"{portal.slug} {ano} {indicador} via {via}",
                    tem_teto=indicador not in INDICADORES_SEM_TETO_PERCENTUAL,
                ),
                "coletado_em": coletado_em,
            }

        def do_tabnet(portal: PortalConfig, ano: int) -> list[dict[str, Any]]:
            codigo = codigo_siops(portal.cod_ibge)
            ausentes = [i for i in INDICADORES_TABNET if codigo not in tabnet[(ano, i)]]
            if ausentes:
                raise SiopsError(f"Município {portal.slug} ausente no TABNET de {ano}: {', '.join(ausentes)}")
            return [
                linha(portal, ano, PERIODO_FECHAMENTO, TIPO_PERIODO_ANUAL, VIA_TABNET, i, tabnet[(ano, i)][codigo])
                for i in INDICADORES_TABNET
            ]

        def da_consulta(portal: PortalConfig, ano: int, periodo: int, tipo: str) -> list[dict[str, Any]]:
            valores = self.consultar_ano(portal.cod_ibge, ano, periodo)
            return [
                linha(portal, ano, periodo, tipo, VIA_CONSULTA_ANO, i, None if valores is None else valores[i])
                for i in INDICADORES_TELA
            ]

        def parcial(portal: PortalConfig, ano: int) -> list[dict[str, Any]]:
            """Bimestre mais avançado já transmitido; sem nenhum, o ano fica sem linhas."""
            for periodo in PERIODOS_PARCIAIS_DECRESCENTES:
                linhas = da_consulta(portal, ano, periodo, TIPO_PERIODO_BIMESTRAL)
                if any(item["valor"] is not None for item in linhas):
                    return linhas
            logger.warning("SIOPS sem transmissão para %s em %s; nada gravado", portal.slug, ano)
            return []

        def da_cidade(portal: PortalConfig) -> list[dict[str, Any]]:
            linhas = [
                item
                for ano in anos_por_portal[portal.slug]
                for item in (
                    [*do_tabnet(portal, ano), *da_consulta(portal, ano, PERIODO_FECHAMENTO, TIPO_PERIODO_ANUAL)]
                    if ano < ano_corrente
                    else parcial(portal, ano)
                    if ano == ano_corrente
                    else []
                )
            ]
            divergentes = divergencias_entre_vias(linhas)
            # O 3.2 é o número comparado com o mínimo legal: divergir entre as vias impede a carga.
            criticas = [descricao for indicador, descricao in divergentes if indicador == INDICADOR_MINIMO]
            if criticas:
                raise SiopsError(f"Divergência entre as vias no indicador do mínimo de saúde: {'; '.join(criticas)}")
            for _, descricao in divergentes:
                logger.warning("Divergência entre as vias do SIOPS: %s", descricao)
            for descricao in vias_incompletas(linhas):
                logger.warning("Só uma das vias do SIOPS tem valor: %s", descricao)
            return linhas

        def tentar(portal: PortalConfig) -> tuple[list[dict[str, Any]], str | None]:
            try:
                return da_cidade(portal), None
            except SiopsError as err:
                logger.warning("SIOPS de %s falhou; nada gravado dela: %s", portal.slug, err)
                return [], str(err)

        tentativas = {portal.slug: tentar(portal) for portal in portais}
        return ResultadoSiops(
            linhas={slug: linhas for slug, (linhas, erro) in tentativas.items() if erro is None},
            erros={slug: erro for slug, (_, erro) in tentativas.items() if erro is not None},
        )


def extrair_siops(
    portais: list[PortalConfig],
    years: list[int] | None = None,
    extractor: SiopsExtractor | None = None,
) -> list[dict[str, Any]]:
    """Extrai os indicadores dos portais e devolve as linhas; não grava em lugar nenhum. Erro levanta `SiopsError`."""
    return (extractor or SiopsExtractor()).extrair(portais, years)


def extrair_siops_por_cidade(
    portais: list[PortalConfig],
    years: list[int] | None = None,
    extractor: SiopsExtractor | None = None,
) -> ResultadoSiops:
    """Como `extrair_siops`, mas um TABNET por ano para o lote e falha só da cidade com lacuna."""
    return (extractor or SiopsExtractor()).extrair_por_cidade(portais, years)


def slowest_requests(extractor: SiopsExtractor, limit: int = 3) -> list[tuple[str, float]]:
    """Requisições mais lentas da coleta (URL, segundos), para medir timeout e limite de taxa."""
    return sorted(extractor.metricas, key=lambda metrica: metrica[1], reverse=True)[:limit]
