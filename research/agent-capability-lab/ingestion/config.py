from __future__ import annotations

from typing import Any

import yaml

from common.paths import CONFIGS


def load_sources() -> dict[str, Any]:
    return yaml.safe_load((CONFIGS / "sources.yaml").read_text())


def source(source_id: str) -> dict[str, Any]:
    cfg = load_sources()
    for s in cfg["sources"]:
        if s["id"] == source_id:
            return s
    raise KeyError(source_id)
