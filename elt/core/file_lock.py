"""Trava de arquivo entre processos (flock): quem perde espera e reaproveita o que o vencedor produziu."""

import fcntl
import time
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

POLL_SECONDS = 0.2


class LockTimeoutError(TimeoutError):
    """A trava não foi liberada dentro do prazo."""


@contextmanager
def file_lock(target: Path, timeout: float | None = 1800.0) -> Iterator[None]:
    """Trava exclusiva no arquivo `<target>.lock`, ao lado do alvo.

    O kernel solta a trava quando o processo morre, então não existe trava órfã. O arquivo `.lock` fica no disco
    (inofensivo) para que todos os processos disputem o mesmo inode.
    """
    lock_path = target.with_name(f"{target.name}.lock")
    lock_path.parent.mkdir(parents=True, exist_ok=True)
    deadline = None if timeout is None else time.monotonic() + timeout
    with lock_path.open("a") as handle:
        while True:
            try:
                fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
                break
            except BlockingIOError:
                if deadline is not None and time.monotonic() >= deadline:
                    raise LockTimeoutError(f"trava {lock_path.name} não liberada em {timeout}s") from None
                time.sleep(POLL_SECONDS)
        try:
            yield
        finally:
            fcntl.flock(handle, fcntl.LOCK_UN)
