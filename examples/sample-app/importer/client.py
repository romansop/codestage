"""HTTP-like client with retries. The network is simulated."""

from __future__ import annotations

from .retry import RetryPolicy


class Client:
    def __init__(self, base_url: str, policy: RetryPolicy | None = None) -> None:
        self.base_url = base_url
        self.policy = policy or RetryPolicy()
        self.calls = 0

    def fetch(self, path: str) -> dict:
        """Fetch one resource. Retries on connection errors."""
        return self.policy.run(lambda: self._get(path), sleep=lambda _s: None)

    def _get(self, path: str) -> dict:
        self.calls += 1
        if self.calls % 3 == 1:
            raise ConnectionError("simulated network error")
        return {"url": f"{self.base_url}/{path}", "status": 200}
