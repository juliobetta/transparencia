import csv
import os
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import yaml

# Limiares de escala do raw_<fonte> (um schema por provedor, portal_slug na chave): ao ultrapassar qualquer um,
# o log da carga mensal destaca e aponta docs/raw-por-fonte-escala.md. Calibrar com 5 a 10 municípios.
SCALE_MAX_MUNICIPALITIES_PER_PROVIDER = 20
SCALE_MAX_ROWS_PER_TABLE = 5_000_000
SCALE_MAX_LOAD_MINUTES = 10
SCALE_MAX_COLUMNS_PER_TABLE = 150
SCALE_DESIGN_NOTE = "docs/raw-por-fonte-escala.md"


def resolve_raw_schema(portal: Any) -> str:
    """Schema raw único da fonte: raw_<provider> (o município vai em portal_slug na chave)."""
    if not portal.provider:
        raise ValueError(f"Portal '{portal.slug}' não tem provedor municipal: não há schema raw para ele")
    return f"raw_{portal.provider}"


def seed_name_for(slug: str) -> str:
    """Nome de seed do dbt é identificador: o hífen do slug `nome-uf` vira sublinhado."""
    return slug.replace("-", "_")


def resolve_key_cols(key_cols: list[str]) -> list[str]:
    """Chave da tabela raw: portal_slug sempre à frente."""
    return list(key_cols) if "portal_slug" in key_cols else ["portal_slug", *key_cols]


def tag_rows_with_portal(portal: Any, rows: list[dict]) -> list[dict]:
    return [{**row, "portal_slug": portal.slug} for row in rows]


@dataclass
class PortalConfig:
    slug: str
    display_name: str
    uf: str
    portal_url: str
    base_host: str
    cidade_clean: str
    ano_inicial: int
    empresa_padrao: str
    assets: dict[str, str]
    cod_ibge: int
    github_url: str | None = None
    provider: str = ""
    rpps: dict[str, Any] | None = None
    entidades_alternativas: dict[str, list[str]] | None = None
    slugs_legados: list[str] = field(default_factory=list)
    cnpj_prefeitura: str | None = None
    ente_tcerj: str | None = None

    @property
    def nome_ente_tcerj(self) -> str:
        """Grafia do ente na API do TCE-RJ; difere do IBGE em alguns municípios."""
        return self.ente_tcerj or self.cidade_clean

    @property
    def seed_name(self) -> str:
        """Identificador do slug para nomes de seed do dbt: `nome-uf` vira `nome_uf`."""
        return seed_name_for(self.slug)

    @property
    def orgaos_csv_path(self) -> Path:
        root = Path(__file__).resolve().parent.parent.parent
        return root / "elt" / "transform" / "seeds" / f"seed_{self.seed_name}_orgaos.csv"

    def nomes_entidade(self, empresa_id: str, nome: str) -> list[str]:
        """Nome do seed seguido dos nomes que o portal usou em outros exercícios."""
        principal = nome.upper()
        alternativos = (self.entidades_alternativas or {}).get(str(empresa_id), [])
        return [principal, *(n.upper() for n in alternativos if n.upper() != principal)]

    @property
    def has_municipal_provider(self) -> bool:
        return bool(self.provider)

    def load_orgaos(self) -> dict[str, str]:
        """Returns {empresa_id: nome} from the seed CSV; empty for portals without a municipal provider."""
        if not self.has_municipal_provider:
            return {}
        orgaos: dict[str, str] = {}
        with open(self.orgaos_csv_path, newline="", encoding="utf-8") as f:
            for row in csv.DictReader(f):
                orgaos[row["empresa_id"]] = row["nome"]
        return orgaos

    @classmethod
    def from_env(cls) -> "PortalConfig":
        """Portal do processo legado de um município só: `PORTAL_SLUG` é obrigatório, sem município padrão."""
        slug = os.environ.get("PORTAL_SLUG", "").strip()
        if not slug:
            raise RuntimeError("PORTAL_SLUG não definido: informe o slug do portal (nenhum município é presumido)")
        return cls.load(slug)

    @classmethod
    def load(cls, slug: str) -> "PortalConfig":
        if not (slug or "").strip():
            raise ValueError("Slug do portal é obrigatório: nenhum município é presumido")
        path = Path(__file__).parent.parent / "portals" / f"{slug}.yml"
        if not path.exists():
            raise FileNotFoundError(f"Arquivo de configuração do portal '{slug}' não encontrado em {path}")
        data = yaml.safe_load(path.read_text())
        if not data:
            raise ValueError(f"Configuração vazia no arquivo {path}")
        return cls(**data)
