"""Outbound HTTP with an approved-host allowlist, bounded retries, rate limits and a
download budget. Nothing here ever contacts a host that is not in configs/sources.yaml.
"""
from __future__ import annotations

import time
from pathlib import Path
from urllib.parse import urlparse

import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

from .paths import MANIFESTS
from .provenance import read_json, write_json

USER_AGENT = "agent-capability-lab/0.1 (independent research; offline analysis of public metadata)"
BUDGET_FILE = MANIFESTS / "download_budget.json"


class HostNotAllowed(RuntimeError):
    pass


class BudgetExceeded(RuntimeError):
    pass


class Net:
    def __init__(self, allowed_hosts: list[str], budget_bytes: int):
        self.allowed = set(allowed_hosts)
        self.budget = budget_bytes
        self.session = requests.Session()
        retry = Retry(total=4, backoff_factor=1.5, status_forcelist=(429, 500, 502, 503, 504),
                      allowed_methods=("GET", "HEAD"), respect_retry_after_header=True)
        self.session.mount("https://", HTTPAdapter(max_retries=retry))
        self.session.headers["User-Agent"] = USER_AGENT
        self._last: dict[str, float] = {}

    # -- guards ---------------------------------------------------------------
    def check(self, url: str) -> None:
        u = urlparse(url)
        if u.scheme != "https" or u.hostname not in self.allowed:
            raise HostNotAllowed(f"refusing non-allowlisted URL: {url}")

    def spent(self) -> int:
        return int(read_json(BUDGET_FILE, {"bytes": 0})["bytes"])

    def _charge(self, n: int, url: str) -> None:
        state = read_json(BUDGET_FILE, {"bytes": 0, "log": []})
        state["bytes"] = int(state["bytes"]) + n
        state.setdefault("log", []).append({"url": url, "bytes": n})
        write_json(BUDGET_FILE, state)

    def throttle(self, key: str, rps: float) -> None:
        if rps <= 0:
            return
        wait = self._last.get(key, 0) + 1.0 / rps - time.monotonic()
        if wait > 0:
            time.sleep(wait)
        self._last[key] = time.monotonic()

    # -- requests -------------------------------------------------------------
    def get_json(self, url: str, rps: float = 2.0, timeout: int = 60):
        self.check(url)
        self.throttle(urlparse(url).hostname or "", rps)
        r = self.session.get(url, timeout=timeout, allow_redirects=False)
        r.raise_for_status()
        self._charge(len(r.content), url)
        return r.json(), r

    def download(self, url: str, dest: Path, expected_size: int | None = None, timeout: int = 120) -> int:
        """Stream to a temp file; follow redirects only to allowlisted hosts."""
        self.check(url)
        if expected_size and self.spent() + expected_size > self.budget:
            raise BudgetExceeded(f"{url}: {expected_size} bytes would exceed the {self.budget}-byte budget")
        hops = 0
        while True:
            r = self.session.get(url, stream=True, timeout=timeout, allow_redirects=False)
            if r.status_code in (301, 302, 303, 307, 308):
                url = requests.compat.urljoin(url, r.headers["Location"])
                self.check(url)  # SSRF guard on every redirect hop
                hops += 1
                if hops > 5:
                    raise RuntimeError("too many redirects")
                continue
            r.raise_for_status()
            break
        dest.parent.mkdir(parents=True, exist_ok=True)
        tmp = dest.with_name(dest.name + ".part")
        n = 0
        with open(tmp, "wb") as f:
            for chunk in r.iter_content(1 << 20):
                f.write(chunk)
                n += len(chunk)
                if self.spent() + n > self.budget:
                    tmp.unlink(missing_ok=True)
                    raise BudgetExceeded(f"{url}: budget exhausted mid-download")
        tmp.replace(dest)
        self._charge(n, url)
        return n
