import math
from collections import defaultdict, deque
from typing import Deque, Dict

_latency_samples: Dict[str, Deque[float]] = defaultdict(lambda: deque(maxlen=500))


def record_latency(path: str, elapsed_ms: float) -> None:
    _latency_samples[path].append(elapsed_ms)


def get_p95_summary() -> Dict[str, dict]:
    summary: Dict[str, dict] = {}
    for path, samples in _latency_samples.items():
        if not samples:
            continue
        ordered = sorted(samples)
        idx = max(0, min(len(ordered) - 1, math.ceil(0.95 * len(ordered)) - 1))
        summary[path] = {
            "count": len(ordered),
            "p95_ms": round(ordered[idx], 2),
            "max_ms": round(ordered[-1], 2),
        }
    return summary
