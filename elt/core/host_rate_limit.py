"""Limitador de taxa por host compartilhado entre processos.

Cada extrator respeita o próprio intervalo mínimo; com várias cidades em paralelo (workers do runner ou terminais
separados) as taxas se somariam contra o mesmo servidor. Este limitador guarda em um arquivo o instante da última
requisição ao host e serializa quem espera com `flock`, então o intervalo vale para a máquina inteira.
"""

import fcntl
import re
import tempfile
import time
from pathlib import Path


class SharedHostRateLimiter:
    def __init__(self, host: str, min_interval_seconds: float, state_dir: Path | None = None) -> None:
        self.min_interval_seconds = min_interval_seconds
        directory = state_dir or Path(tempfile.gettempdir()) / "transparencia-rate-limits"
        directory.mkdir(parents=True, exist_ok=True)
        self._state_path = directory / f"{re.sub(r'[^A-Za-z0-9._-]', '_', host)}.last"

    def wait(self) -> None:
        """Bloqueia até que se passe o intervalo mínimo desde a última requisição ao host, de qualquer processo."""
        if self.min_interval_seconds <= 0:
            return
        with self._state_path.open("a+") as state:
            fcntl.flock(state, fcntl.LOCK_EX)
            try:
                state.seek(0)
                raw = state.read().strip()
                last = float(raw) if raw else 0.0
                pause = last + self.min_interval_seconds - time.time()
                if pause > 0:
                    time.sleep(pause)
                state.seek(0)
                state.truncate()
                state.write(repr(time.time()))
                state.flush()
            finally:
                fcntl.flock(state, fcntl.LOCK_UN)
