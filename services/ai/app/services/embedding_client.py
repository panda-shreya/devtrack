import asyncio
import hashlib
import math
import re
from dataclasses import dataclass
from typing import Protocol
from fastapi import status
import httpx
from app.config import Settings
from app.utils.exceptions import AIServiceError

_TRANSIENT_STATUS_CODES = {408, 429, 500, 502, 503, 504}
_WORD_RE = re.compile(r"[a-z0-9]{2,}")

# Semantic concept clusters allow offline/local semantic embeddings to match paraphrases
# such as "login fails with correct password" <-> "unable to sign in with valid credentials".
_CONCEPT_MAP: dict[str, tuple[str, ...]] = {
    "concept_auth_signin": ("login", "signin", "sign", "auth", "authenticate", "sso", "oauth", "logon"),
    "concept_auth_secret": ("password", "passcode", "credential", "credentials", "secret", "pin"),
    "concept_valid": ("correct", "valid", "accurate", "proper", "right", "legitimate"),
    "concept_failure": (
        "fail",
        "fails",
        "failed",
        "failure",
        "unable",
        "cannot",
        "cant",
        "error",
        "crash",
        "crashes",
        "crashed",
        "broken",
        "reject",
        "rejected",
    ),
    "concept_session_token": ("jwt", "token", "refresh", "cookie", "cookies", "session", "expired", "expiry"),
    "concept_file_upload": ("upload", "uploads", "uploading", "avatar", "picture", "photo", "image", "file", "attachment"),
    "concept_payload_size": ("large", "size", "mb", "megabyte", "limit", "oversized", "payload"),
    "concept_latency": ("slow", "latency", "p95", "p99", "lag", "sluggish", "freeze", "freezes", "timeout", "timeouts"),
    "concept_database": ("postgres", "postgresql", "prisma", "sql", "migration", "schema", "query", "index", "deadlock"),
    "concept_cache": ("redis", "cache", "cached", "caching", "ttl", "stale", "invalidate"),
    "concept_security": ("xss", "csrf", "sqli", "injection", "idor", "rbac", "leak", "tenant", "bypass", "forbidden"),
    "concept_ui_layout": ("layout", "sidebar", "mobile", "responsive", "overlap", "overflow", "css", "tailwind", "contrast"),
    "concept_kanban": ("kanban", "board", "column", "card", "drag", "drop", "reorder"),
    "concept_notification": ("notification", "notifications", "email", "smtp", "alert", "unread", "bell"),
    "concept_worker": ("worker", "bullmq", "queue", "job", "background", "retry", "dlq"),
}

_WORD_TO_CONCEPTS: dict[str, list[str]] = {}
for _concept, _words in _CONCEPT_MAP.items():
    for _word in _words:
        _WORD_TO_CONCEPTS.setdefault(_word, []).append(_concept)


def compute_content_hash(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def extract_semantic_tokens(text: str) -> tuple[list[str], list[str]]:
    """Extracts normalized tokens plus canonical concept tags for semantic overlap analysis."""
    lowered = text.lower().replace("sign in", "signin").replace("log in", "login")
    words = _WORD_RE.findall(lowered)
    concepts: list[str] = []
    seen_concepts: set[str] = set()
    for word in words:
        for concept in _WORD_TO_CONCEPTS.get(word, ()):
            if concept not in seen_concepts:
                seen_concepts.add(concept)
                concepts.append(concept)
    return words, concepts


def _l2_normalize(vector: list[float]) -> list[float]:
    norm = math.sqrt(sum(v * v for v in vector))
    if norm <= 1e-12:
        fallback = [0.0] * len(vector)
        if fallback:
            fallback[0] = 1.0
        return fallback
    return [round(v / norm, 7) for v in vector]


def _add_hashed_feature(vector: list[float], feature: str, weight: float, dims: int) -> None:
    digest = hashlib.blake2b(feature.encode("utf-8"), digest_size=8).digest()
    bucket = int.from_bytes(digest[:4], "big") % dims
    sign = 1.0 if (digest[4] & 1) == 0 else -1.0
    vector[bucket] += sign * weight


def generate_local_semantic_embedding(text: str, dimensions: int = 768) -> list[float]:
    """
    Deterministic L2-normalized local semantic embedding combining domain concept clusters,
    word unigrams/bigrams, and subword 4-grams into a pgvector-compatible vector.
    """
    words, concepts = extract_semantic_tokens(text)
    vec = [0.0] * dimensions

    for concept in concepts:
        _add_hashed_feature(vec, f"c:{concept}", 3.2, dimensions)

    for idx, word in enumerate(words):
        _add_hashed_feature(vec, f"w:{word}", 1.1, dimensions)
        if idx + 1 < len(words):
            _add_hashed_feature(vec, f"bg:{word}_{words[idx + 1]}", 0.9, dimensions)
        if len(word) >= 4:
            for pos in range(len(word) - 3):
                _add_hashed_feature(vec, f"ng:{word[pos:pos + 4]}", 0.35, dimensions)

    return _l2_normalize(vec)


@dataclass(frozen=True)
class EmbeddingBatchResult:
    vectors: list[list[float]]
    model: str
    attempts: int


class EmbeddingClient(Protocol):
    async def embed_texts(self, texts: list[str]) -> EmbeddingBatchResult: ...


class HttpEmbeddingClient:
    """Async provider embedding client wrapping Gemini / OpenAI embedding APIs with retries."""

    def __init__(
        self,
        settings: Settings,
        transport: httpx.AsyncBaseTransport | None = None,
        retry_base_delay_seconds: float = 0.4,
    ) -> None:
        self._settings = settings
        self._transport = transport
        self._retry_base_delay = retry_base_delay_seconds

    async def embed_texts(self, texts: list[str]) -> EmbeddingBatchResult:
        if not self._settings.llm_configured or not self._settings.llm_api_key:
            raise AIServiceError(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                code="AI_PROVIDER_NOT_CONFIGURED",
                message="LLM_API_KEY is not configured on the AI service",
            )

        max_attempts = 1 + self._settings.llm_max_retries
        timeout = httpx.Timeout(float(self._settings.request_timeout_seconds))

        async with httpx.AsyncClient(timeout=timeout, transport=self._transport) as client:
            for attempt in range(1, max_attempts + 1):
                try:
                    if self._settings.llm_provider == "openai":
                        vectors = await self._embed_openai(client, texts)
                    else:
                        vectors = await self._embed_gemini(client, texts)
                    return EmbeddingBatchResult(
                        vectors=[_l2_normalize(v) for v in vectors],
                        model=self._settings.embedding_model,
                        attempts=attempt,
                    )
                except AIServiceError as exc:
                    if exc.status_code not in _TRANSIENT_STATUS_CODES or attempt >= max_attempts:
                        raise
                except httpx.TimeoutException as exc:
                    if attempt >= max_attempts:
                        raise AIServiceError(
                            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
                            code="AI_PROVIDER_TIMEOUT",
                            message="Upstream embedding request timed out after retries",
                        ) from exc
                except httpx.RequestError as exc:
                    if attempt >= max_attempts:
                        raise AIServiceError(
                            status_code=status.HTTP_502_BAD_GATEWAY,
                            code="AI_PROVIDER_UNREACHABLE",
                            message="Unable to reach upstream embedding provider",
                        ) from exc

                await asyncio.sleep(self._retry_base_delay * (2 ** (attempt - 1)))

        raise AIServiceError(
            status_code=status.HTTP_502_BAD_GATEWAY,
            code="AI_PROVIDER_ERROR",
            message="Embedding call failed unexpectedly",
        )

    async def _embed_gemini(self, client: httpx.AsyncClient, texts: list[str]) -> list[list[float]]:
        model_name = self._settings.embedding_model.strip()
        if not model_name.startswith("models/"):
            model_name = f"models/{model_name}"
        url = f"https://generativelanguage.googleapis.com/v1beta/{model_name}:batchEmbedContents"
        headers = {
            "Content-Type": "application/json",
            "x-goog-api-key": self._settings.llm_api_key or "",
        }
        payload = {
            "requests": [
                {
                    "model": model_name,
                    "content": {"parts": [{"text": text}]},
                    "outputDimensionality": self._settings.embedding_dimensions,
                }
                for text in texts
            ]
        }
        response = await client.post(url, headers=headers, json=payload)
        self._raise_for_upstream_status(response)
        embeddings = response.json().get("embeddings") or []
        if len(embeddings) != len(texts):
            raise AIServiceError(
                status_code=status.HTTP_502_BAD_GATEWAY,
                code="AI_INVALID_STRUCTURED_OUTPUT",
                message="Gemini batchEmbedContents returned unexpected embedding count",
            )
        return [[float(x) for x in item.get("values", [])] for item in embeddings]

    async def _embed_openai(self, client: httpx.AsyncClient, texts: list[str]) -> list[list[float]]:
        base = (self._settings.llm_base_url or "https://api.openai.com/v1").rstrip("/")
        url = f"{base}/embeddings"
        headers = {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {self._settings.llm_api_key or ''}",
        }
        payload = {
            "model": self._settings.embedding_model,
            "input": texts,
            "dimensions": self._settings.embedding_dimensions,
        }
        response = await client.post(url, headers=headers, json=payload)
        self._raise_for_upstream_status(response)
        data = response.json().get("data") or []
        if len(data) != len(texts):
            raise AIServiceError(
                status_code=status.HTTP_502_BAD_GATEWAY,
                code="AI_INVALID_STRUCTURED_OUTPUT",
                message="OpenAI embeddings returned unexpected item count",
            )
        sorted_items = sorted(data, key=lambda item: int(item.get("index", 0)))
        return [[float(x) for x in item.get("embedding", [])] for item in sorted_items]

    @staticmethod
    def _raise_for_upstream_status(response: httpx.Response) -> None:
        if response.status_code < 400:
            return
        if response.status_code == 429:
            raise AIServiceError(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                code="AI_PROVIDER_RATE_LIMITED",
                message="Upstream embedding rate limit exceeded",
            )
        if response.status_code in _TRANSIENT_STATUS_CODES:
            raise AIServiceError(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                code="AI_PROVIDER_UNAVAILABLE",
                message=f"Upstream embedding provider unavailable (HTTP {response.status_code})",
            )
        raise AIServiceError(
            status_code=status.HTTP_502_BAD_GATEWAY,
            code="AI_PROVIDER_ERROR",
            message=f"Upstream embedding provider rejected request (HTTP {response.status_code})",
        )
