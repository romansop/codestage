"""Retry with exponential backoff."""

from __future__ import annotations

import random
import time
from dataclasses import dataclass
from typing import Callable, TypeVar

T = TypeVar("T")


class RetryError(Exception):
    """All attempts failed."""


@dataclass
class RetryPolicy:
    """How often and how long to wait between attempts."""

    max_tries: int = 4
    base: float = 0.5
    jitter: float = 0.1

    @staticmethod
    def backoff(attempt: int, base: float = 0.5) -> float:
        """Delay before the next attempt: base * 2 ** attempt."""
        return base * 2 ** attempt

    def delays(self) -> list[float]:
        return [self.backoff(n, self.base) for n in range(self.max_tries - 1)]

    def run(self, fn: Callable[[], T], sleep: Callable[[float], None] = time.sleep) -> T:
        last: Exception | None = None
        for attempt in range(self.max_tries):
            try:
                return fn()
            except ConnectionError as exc:
                last = exc
                if attempt < self.max_tries - 1:
                    sleep(self.backoff(attempt, self.base) + random.uniform(0, self.jitter))
        raise RetryError(f"gave up after {self.max_tries} tries") from last
