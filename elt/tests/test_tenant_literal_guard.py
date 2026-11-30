"""Guarda da Regra 23: código de produção não pode escrever município, slug de tenant ou UF do cadastro como literal.

Os nomes vêm do próprio cadastro (`seed_portais.csv`): cidade nova entra na varredura sem editar este teste.
Só arquivos versionados são lidos. Cada exceção abaixo tem o motivo ao lado; acrescentar exceção exige justificar aqui.
"""

import csv
import re
import subprocess
import unicodedata
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
SEED_PORTAIS = ROOT / "elt" / "transform" / "seeds" / "seed_portais.csv"

PRODUCTION_ROOTS = (
    "apps/web/",
    "packages/db/src/",
    "packages/ui/src/",
    "elt/",
    "Makefile",
    ".github/",
    "docker/",
    "docker-compose.yml",
)

BRAZILIAN_UFS = "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split()
TEXT_SUFFIXES = {".ts", ".tsx", ".js", ".mjs", ".cjs", ".py", ".sql", ".yml", ".yaml", ".sh", ".toml", ".json"}

# Arquivos que NÃO são código de produção ou são dado/cadastro por natureza.
NOT_PRODUCTION = re.compile(
    r"(^|/)(tests?|__tests__|e2e|spikes|fixtures)/"
    r"|\.(spec|test)\.(ts|tsx|js)$"
    r"|(^|/)(test_[^/]*\.py|conftest\.py|test-helpers\.ts)$"
    r"|(^|/)elt/transform/seeds/"  # seeds são dado
    r"|(^|/)elt/portals/"  # cadastro por cidade
    r"|(^|/)elt/migrations/manual/"  # SQL manual datado de uma migração já executada
    r"|(^|/)elt/transform/models/.*/_[^/]*\.yml$"  # schemas dbt: as fixtures dos unit tests usam slugs sintéticos ou de teste
)

# Exceções explícitas: (prefixo do caminho, motivo).
EXCEPTIONS: tuple[tuple[str, str], ...] = (
    ("apps/web/public/llms", "gerado do cadastro (pnpm llms:generate); o teste llms-files.spec.ts mantém em dia"),
    ("apps/web/lib/legacy-slug-redirects.json", "espelho gerado de slugs_legados do cadastro"),
    ("apps/web/public/brasoes/", "arquivos de imagem por cidade, nomeados pelo slug do cadastro"),
    ("apps/web/lib/estados-brasileiros.ts", "tabela de referência das 27 UFs (dado nacional, não escolha de tenant)"),
    (
        "elt/transform/models/intermediate/int_orgaos_consolidadas.sql",
        "união de seeds por cidade (exceção da Regra 23)",
    ),
    (
        "elt/transform/models/intermediate/int_siconfi_orgaos_consolidadas.sql",
        "união de seeds por cidade (exceção da Regra 23)",
    ),
    (
        "elt/transform/models/staging/fiorilli",
        "união de fontes municipais: tag de tenant na consolidação inicial (Regra 23)",
    ),
    ("apps/web/app/termos/page.tsx", "cita o nome do Estado na descrição do TCE-RJ, não uma cidade"),
    ("elt/fontes/emendas_estaduais.yml", "nome oficial do órgão publicador estadual, não uma cidade"),
    ("elt/scripts/sync_inep_ideb_seed.py", "docstring que cita o Estado do Rio de Janeiro, não uma cidade"),
    ("elt/transform/seeds/", "dado"),
    ("elt/tests/", "testes"),
)


def _normalize(text: str) -> str:
    return unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode().lower()


def _tracked_production_files() -> list[str]:
    listed = subprocess.run(
        ["git", "ls-files"], cwd=ROOT, check=True, capture_output=True, text=True
    ).stdout.splitlines()
    return [
        path
        for path in listed
        if path.startswith(PRODUCTION_ROOTS)
        and Path(path).suffix in TEXT_SUFFIXES | {""}
        and not NOT_PRODUCTION.search(path)
        and not any(path.startswith(prefix) for prefix, _ in EXCEPTIONS)
    ]


def _registered_city_words() -> list[str]:
    with SEED_PORTAIS.open(newline="", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    names = {_normalize(row["cidade_clean"]) for row in rows}
    slugs = {_normalize(row["portal_slug"]).replace("_", "-") for row in rows}
    return sorted(w for w in names | slugs if len(w) >= 4)


def _uf_pattern() -> re.Pattern[str]:
    """Qualquer uma das 27 UFs entre aspas (literal de string de UF); o cadastro de hoje só tem uma delas."""
    return re.compile(r"""["'](?:%s)["']""" % "|".join(BRAZILIAN_UFS))


def _registered_ibge_and_cnpj_pattern() -> re.Pattern[str]:
    """Código IBGE (7 dígitos) e CNPJ (14 dígitos, com ou sem máscara) que existem no cadastro ou nos seeds de órgãos."""
    with SEED_PORTAIS.open(newline="", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    numbers = {row["cod_ibge"].strip() for row in rows} | {row["cnpj_prefeitura"].strip() for row in rows}
    for path in (ROOT / "elt" / "transform" / "seeds").glob("seed_*_orgaos.csv"):
        with path.open(newline="", encoding="utf-8") as f:
            numbers |= {"".join(ch for ch in (row.get("cnpj") or "") if ch.isdigit()) for row in csv.DictReader(f)}
    numbers = {n for n in numbers if len(n) in (7, 14)}
    masked = {f"{n[:2]}.{n[2:5]}.{n[5:8]}/{n[8:12]}-{n[12:]}" for n in numbers if len(n) == 14}
    alternatives = "|".join(re.escape(n) for n in sorted(numbers | masked))
    return re.compile(rf"(?<!\d)(?:{alternatives})(?!\d)")


def _city_in_line(city: re.Pattern[str], line: str) -> bool:
    """Cidade ou slug do cadastro como palavra própria: `dividaReal` não é `Areal`, mas `getPorciunculaData` é Porciúncula.

    O casamento é no texto normalizado (sem acento, minúsculo); a fronteira usa o texto original: início de palavra é
    início da linha, caractere anterior que não é letra ou dígito, ou letra maiúscula (camelCase); o fim é o fim da
    linha ou um caractere que não é letra minúscula.
    """
    normalized = _normalize(line).replace("_", "-")
    if len(normalized) != len(line):
        return bool(city.search(normalized))
    return any(
        (match.start() == 0 or not line[match.start() - 1].isalnum() or line[match.start()].isupper())
        and (match.end() == len(line) or not line[match.end()].islower())
        for match in city.finditer(normalized)
    )


def _violations_in(path: str, lines: list[str]) -> list[str]:
    """Violações de uma lista de linhas: cidade ou slug do cadastro, UF entre aspas, IBGE ou CNPJ do cadastro."""
    city = re.compile("|".join(re.escape(w) for w in _registered_city_words()))
    uf = _uf_pattern()
    numbers = _registered_ibge_and_cnpj_pattern()
    return [
        f"{path}:{number}: {line.strip()[:110]}"
        for number, line in enumerate(lines, start=1)
        if _city_in_line(city, line) or uf.search(line) or numbers.search(line)
    ]


def _violations() -> list[str]:
    found: list[str] = []
    for path in _tracked_production_files():
        try:
            lines = (ROOT / path).read_text(encoding="utf-8").splitlines()
        except (UnicodeDecodeError, FileNotFoundError):
            continue
        found.extend(_violations_in(path, lines))
    return found


def test_production_code_has_no_city_slug_or_uf_literal():
    violations = _violations()

    assert violations == [], "Literal de município/tenant/UF em código de produção (Regra 23):\n" + "\n".join(
        violations
    )


@pytest.mark.parametrize(("prefix", "reason"), EXCEPTIONS)
def test_every_exception_has_a_reason_and_still_exists(prefix, reason):
    assert reason.strip()
    assert any(
        p.startswith(prefix)
        for p in subprocess.run(
            ["git", "ls-files"], cwd=ROOT, check=True, capture_output=True, text=True
        ).stdout.splitlines()
    ), f"exceção obsoleta: {prefix}"


def test_the_guard_reads_city_names_and_ufs_from_the_registry():
    words = _registered_city_words()

    assert "natividade" in words and "porciuncula" in words
    assert _uf_pattern().search('uf = "RJ"')
    assert _uf_pattern().search("uf = 'MG'")
    assert not _uf_pattern().search('uf = "XX"')
    assert _registered_ibge_and_cnpj_pattern().search("ibge = 3304102")
    assert _registered_ibge_and_cnpj_pattern().search('cnpj "28.920.999/0001-06"')
    assert not _registered_ibge_and_cnpj_pattern().search("ibge = 1100001")


@pytest.mark.parametrize(
    "line",
    [
        'slug = "porciuncula-rj"',
        'label = "Prefeitura de Natividade"',
        'uf = "MG"',
        "uf = 'SP'",
        "ibge = 3304102",
        'cnpj = "28920999000106"',
        'cnpj = "28.920.999/0001-06"',
    ],
)
def test_the_guard_fails_on_an_injected_literal(line):
    assert _violations_in("apps/web/lib/exemplo.ts", [line]) != []


@pytest.mark.parametrize(
    "line",
    [
        'const label = "SPA"',
        'const color = "#33aa04"',
        "const id = 'a1b2c3d4'",
        "const n = 133041020",  # 8+ dígitos que contêm o IBGE de uma cidade
        "const n = 428920999000106",  # 15 dígitos que contêm o CNPJ de uma cidade
        'uf = "XX"',
        "const slug = portalSlug",
    ],
)
def test_the_guard_ignores_lookalikes_that_are_not_tenant_literals(line):
    assert _violations_in("apps/web/lib/exemplo.ts", [line]) == []


def test_cidade_so_conta_como_palavra_propria_e_uf_entre_aspas_continua_proibida():
    words = re.compile("|".join(re.escape(w) for w in ("areal", "porciuncula")))

    assert not _city_in_line(words, "dividaRealAcumulada: number;")
    assert not _city_in_line(words, "const arealizado = 1;")
    assert _city_in_line(words, "const x = 'Areal';")
    assert _city_in_line(words, "getPorciunculaData()")
    assert _city_in_line(words, "slug = 'porciuncula-rj'")
    assert _violations_in("x.ts", ["const uf = 'RJ';"])
