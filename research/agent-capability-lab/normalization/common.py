"""Shared normalization primitives: identity keys, definition fingerprints, token counts.

Definitions of the serialized forms used throughout the lab (documented in data_dictionary.md):

* canonical definition  = JSON of {"name", "description", "inputSchema"} with sorted keys and
  compact separators. Its SHA-256 is the definition fingerprint (identical definitions,
  whoever publishes them, share it).
* serialized definition = JSON of {"name", "description", "input_schema"} in the publisher's key
  order with compact separators. Its o200k_base token count is the definition-token footprint.
  It approximates, and is not equal to, what any provider bills for tool definitions.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
from functools import lru_cache
from typing import Any, Iterable
from urllib.parse import urlparse

from common.paths import CACHE

os.environ.setdefault("TIKTOKEN_CACHE_DIR", str(CACHE / "tiktoken"))

TOKENIZER = "o200k_base"


@lru_cache(maxsize=1)
def encoder():
    import tiktoken
    return tiktoken.get_encoding(TOKENIZER)


def count_tokens(texts: list[str], threads: int = 4) -> list[int]:
    enc = encoder()
    out: list[int] = []
    step = 20000
    for i in range(0, len(texts), step):
        out.extend(len(t) for t in enc.encode_ordinary_batch(texts[i:i + step], num_threads=threads))
    return out


def sha(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def parse_schema(raw: Any) -> tuple[Any, str]:
    """Return (schema object or None, status) where status is present|missing|invalid_json."""
    if raw is None:
        return None, "missing"
    if isinstance(raw, (dict, list)):
        return raw, "present"
    s = str(raw).strip()
    if not s or s in ("null", "None"):
        return None, "missing"
    try:
        return json.loads(s), "present"
    except Exception:
        return None, "invalid_json"


def canonical_definition(name: str, description: str | None, schema: Any) -> str:
    return json.dumps({"name": name, "description": description or "", "inputSchema": schema},
                      sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def serialized_definition(name: str, description: str | None, schema: Any) -> str:
    return json.dumps({"name": name, "description": description or "", "input_schema": schema},
                      separators=(",", ":"), ensure_ascii=False)


def schema_fingerprint(schema: Any) -> str | None:
    if schema is None:
        return None
    return sha(json.dumps(schema, sort_keys=True, separators=(",", ":"), ensure_ascii=False))


def param_names(schema: Any) -> list[str]:
    if isinstance(schema, dict) and isinstance(schema.get("properties"), dict):
        return sorted(schema["properties"].keys())
    return []


# --- identity keys -------------------------------------------------------------------------
_REPO_RE = re.compile(r"^(?:git\+)?(?:https?://|git://|ssh://git@|git@)?(?:www\.)?(github\.com|gitlab\.com|bitbucket\.org)[/:]([^/\s]+)/([^/\s#?]+)", re.I)


def norm_repo(url: str | None) -> str | None:
    """github.com/owner/repo (lowercase, no .git, no subpath). None when not a forge URL."""
    if not url:
        return None
    m = _REPO_RE.match(str(url).strip())
    if not m:
        return None
    host, owner, repo = m.group(1).lower(), m.group(2).lower(), m.group(3).lower()
    repo = re.sub(r"\.git$", "", repo)
    if not owner or not repo:
        return None
    return f"{host}/{owner}/{repo}"


def norm_endpoint(url: str | None) -> str | None:
    """host + path, lowercase host, no query/fragment/trailing slash. Templated URLs kept as-is."""
    if not url:
        return None
    u = urlparse(str(url).strip())
    if u.scheme not in ("http", "https") or not u.hostname:
        return None
    path = re.sub(r"/+$", "", u.path or "")
    return f"{u.hostname.lower()}{path}"


def endpoint_host(url: str | None) -> str | None:
    if not url:
        return None
    u = urlparse(str(url).strip())
    return u.hostname.lower() if u.hostname else None


def norm_package(registry: str | None, identifier: str | None) -> str | None:
    """npm:<name> / pypi:<name> (PEP 503 normalized) / oci:<image> / cargo:<crate> ..."""
    if not identifier:
        return None
    reg = (registry or "").lower().strip()
    ident = str(identifier).strip()
    if reg in ("npm", "npmjs"):
        ident = re.sub(r"@[^@/]+$", "", ident) if ident.count("@") > (1 if ident.startswith("@") else 0) else ident
        return f"npm:{ident.lower()}"
    if reg in ("pypi", "pip"):
        ident = re.split(r"[=<>!~\[ ]", ident)[0]
        return f"pypi:{re.sub(r'[-_.]+', '-', ident).lower()}"
    if reg in ("oci", "docker"):
        return f"oci:{ident.lower()}"
    if reg:
        return f"{reg}:{ident.lower()}"
    return None


def split_versioned_npm(spec: str) -> tuple[str, str | None]:
    """'@scope/pkg@1.2.3' -> ('@scope/pkg', '1.2.3')."""
    if spec.startswith("@"):
        parts = spec[1:].split("@", 1)
        return "@" + parts[0], (parts[1] if len(parts) > 1 else None)
    parts = spec.split("@", 1)
    return parts[0], (parts[1] if len(parts) > 1 else None)


def provider_from(registry_name: str | None = None, repo: str | None = None, package: str | None = None,
                  host: str | None = None, publisher: str | None = None) -> tuple[str | None, str]:
    """Best-effort provider identity and the method that produced it.

    Order: reverse-DNS registry namespace (non-io.github), forge repository owner, npm scope,
    io.github.<owner> namespace, publisher field, endpoint registrable domain.
    """
    if registry_name and "/" in registry_name:
        ns = registry_name.split("/", 1)[0].lower()
        if ns.startswith("io.github."):
            pass
        elif "." in ns:
            parts = ns.split(".")
            return ".".join(reversed(parts[:2])), "registry_namespace"
    if repo:
        return repo.split("/")[1], "repository_owner"
    if registry_name and registry_name.lower().startswith("io.github."):
        return registry_name.split("/", 1)[0][len("io.github."):].lower(), "registry_github_namespace"
    if package and package.startswith("npm:@"):
        return package[5:].split("/", 1)[0], "npm_scope"
    if publisher:
        return re.sub(r"\s+", "-", publisher.strip().lower()), "publisher_field"
    if host:
        labels = host.split(".")
        return ".".join(labels[-2:]), "endpoint_domain"
    return None, "unknown"


def first(values: Iterable[Any]) -> Any:
    for v in values:
        if v not in (None, "", []):
            return v
    return None
