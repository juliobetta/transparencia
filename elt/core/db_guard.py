"""Travas de segurança de conexão compartilhadas pelos scripts que escrevem ou leem em lote (Regra 15)."""

from urllib.parse import parse_qs, urlparse

LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1"}
# O libpq dá prioridade a estes parâmetros da URL sobre o host do endereço.
DATABASE_URL_HOST_OVERRIDES = {"host", "hostaddr", "service"}
POOLER_PORTS = (6543,)


class NonLocalDatabaseError(RuntimeError):
    """URL de banco ausente ou fora do localhost: o script recusa executar (Regra 15)."""


class AdvisoryLockBusyError(RuntimeError):
    """Outra execução de escrita já detém o advisory lock neste banco."""


def assert_local_database(database_url: str | None, name: str = "DATABASE_URL") -> None:
    """Aceita só URL com um único host explícito em localhost, sem parâmetro que o libpq use no lugar dele."""
    if not database_url:
        raise NonLocalDatabaseError(f"{name} não definido: só roda no banco local")
    parsed = urlparse(database_url)
    host = parsed.hostname
    if host not in LOCAL_HOSTS or "," in parsed.netloc.rpartition("@")[2]:
        raise NonLocalDatabaseError(f"{name} aponta para '{host}': só roda no banco local (Regra 15)")
    overrides = DATABASE_URL_HOST_OVERRIDES & {key.lower() for key in parse_qs(parsed.query)}
    if overrides:
        raise NonLocalDatabaseError(
            f"{name} traz {', '.join(sorted(overrides))} na query, que o libpq usa no lugar do host: recusado"
        )


def looks_like_pooler(database_url: str | None) -> bool:
    """Pooler em modo transação (porta 6543 ou host com `pooler`): o advisory lock de sessão não vale nele."""
    parsed = urlparse(database_url or "")
    return parsed.port in POOLER_PORTS or "pooler" in (parsed.hostname or "").lower()


def acquire_advisory_lock(conn, key: int, message: str) -> None:
    """`pg_try_advisory_lock` de sessão: se já está tomado, levanta `AdvisoryLockBusyError(message)`."""
    with conn.cursor() as cur:
        cur.execute("SELECT pg_try_advisory_lock(%s)", (key,))
        if not cur.fetchone()[0]:
            raise AdvisoryLockBusyError(message)
    conn.commit()


def same_database(url_a: str, url_b: str) -> bool:
    """Mesmo host, porta e banco (usuário e senha não distinguem bancos)."""
    a, b = urlparse(url_a), urlparse(url_b)
    return ((a.hostname or "").lower(), a.port or 5432, a.path) == ((b.hostname or "").lower(), b.port or 5432, b.path)
