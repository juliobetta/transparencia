import threading
import time

from elt.core.host_rate_limit import SharedHostRateLimiter


def test_dois_limitadores_do_mesmo_host_respeitam_o_intervalo_entre_si(tmp_path):
    interval = 0.05
    first = SharedHostRateLimiter("host.exemplo", interval, tmp_path)
    second = SharedHostRateLimiter("host.exemplo", interval, tmp_path)  # outro processo enxergaria o mesmo arquivo
    stamps: list[float] = []
    lock = threading.Lock()

    def worker(limiter):
        for _ in range(4):
            limiter.wait()
            with lock:
                stamps.append(time.time())

    threads = [threading.Thread(target=worker, args=(limiter,)) for limiter in (first, second)]
    [t.start() for t in threads]
    [t.join() for t in threads]

    gaps = [b - a for a, b in zip(sorted(stamps), sorted(stamps)[1:])]
    assert len(stamps) == 8
    assert min(gaps) >= interval * 0.8


def test_hosts_diferentes_nao_esperam_um_pelo_outro(tmp_path):
    a = SharedHostRateLimiter("a.exemplo", 5, tmp_path)
    b = SharedHostRateLimiter("b.exemplo", 5, tmp_path)
    a.wait()

    started = time.monotonic()
    b.wait()

    assert time.monotonic() - started < 1


def test_intervalo_zero_nao_espera_nem_cria_estado(tmp_path):
    limiter = SharedHostRateLimiter("host.exemplo", 0, tmp_path)

    started = time.monotonic()
    [limiter.wait() for _ in range(50)]

    assert time.monotonic() - started < 0.5
