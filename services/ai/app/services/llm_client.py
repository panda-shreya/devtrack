import asyncio
from dataclasses import dataclass
import json
import re
from typing import Any, Protocol
from fastapi import status
import httpx
from app.config import Settings
from app.utils.exceptions import AIServiceError

_TRANSIENT_STATUS_CODES = {408, 429, 500, 502, 503, 504}
_FENCE_PATTERN = re.compile(r"^```(?:json)?\s*(.*?)\s*```$", re.DOTALL | re.IGNORECASE)


@dataclass(frozen=True)
class LLMCompletionResult:
    parsed_json: dict[str, Any]
    provider: str
    model: str
    prompt_tokens: int | None
    completion_tokens: int | None
    total_tokens: int | None
    attempts: int


class LLMClient(Protocol):
    async def generate_structured_json(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
    ) -> LLMCompletionResult: ...


def extract_json_object(raw_text: str) -> dict[str, Any]:
    """Extracts and validates a JSON object from raw model output, stripping optional code fences."""
    cleaned = raw_text.strip()
    fence_match = _FENCE_PATTERN.match(cleaned)
    if fence_match:
        cleaned = fence_match.group(1).strip()

    try:
        parsed = json.loads(cleaned)
    except json.JSONDecodeError as exc:
        raise AIServiceError(
            status_code=status.HTTP_502_BAD_GATEWAY,
            code="AI_INVALID_STRUCTURED_OUTPUT",
            message=f"Model did not return valid JSON: {exc.msg}",
        ) from exc

    if not isinstance(parsed, dict):
        raise AIServiceError(
            status_code=status.HTTP_502_BAD_GATEWAY,
            code="AI_INVALID_STRUCTURED_OUTPUT",
            message="Model output must be a JSON object",
        )
    return parsed


class HttpLLMClient:
    """
    Async HTTP client wrapping Gemini and OpenAI-compatible chat/structured-JSON endpoints
    with explicit timeouts, exponential backoff retries, and token accounting.
    """

    def __init__(
        self,
        settings: Settings,
        transport: httpx.AsyncBaseTransport | None = None,
        retry_base_delay_seconds: float = 0.4,
    ) -> None:
        self._settings = settings
        self._transport = transport
        self._retry_base_delay = retry_base_delay_seconds

    async def generate_structured_json(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
    ) -> LLMCompletionResult:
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
                    raw_text, prompt_tok, completion_tok, total_tok = await self._dispatch_once(
                        client,
                        system_prompt=system_prompt,
                        user_prompt=user_prompt,
                    )
                    parsed = extract_json_object(raw_text)
                    return LLMCompletionResult(
                        parsed_json=parsed,
                        provider=self._settings.llm_provider,
                        model=self._settings.llm_model,
                        prompt_tokens=prompt_tok,
                        completion_tokens=completion_tok,
                        total_tokens=total_tok,
                        attempts=attempt,
                    )
                except AIServiceError as exc:
                    should_retry = exc.status_code in _TRANSIENT_STATUS_CODES and attempt < max_attempts
                    if not should_retry:
                        raise
                except httpx.TimeoutException as exc:
                    if attempt >= max_attempts:
                        raise AIServiceError(
                            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
                            code="AI_PROVIDER_TIMEOUT",
                            message="Upstream LLM request timed out after retries",
                        ) from exc
                except httpx.HTTPError as exc:
                    if attempt >= max_attempts:
                        raise AIServiceError(
                            status_code=status.HTTP_502_BAD_GATEWAY,
                            code="AI_PROVIDER_UNREACHABLE",
                            message="Unable to reach upstream LLM provider",
                        ) from exc

                await asyncio.sleep(self._retry_base_delay * (2 ** (attempt - 1)))

        raise AIServiceError(
            status_code=status.HTTP_502_BAD_GATEWAY,
            code="AI_PROVIDER_ERROR",
            message="LLM inference exhausted retries",
        )

    async def _dispatch_once(
        self,
        client: httpx.AsyncClient,
        *,
        system_prompt: str,
        user_prompt: str,
    ) -> tuple[str, int | None, int | None, int | None]:
        if self._settings.llm_provider == "openai":
            return await self._call_openai(client, system_prompt, user_prompt)
        return await self._call_gemini(client, system_prompt, user_prompt)

    async def _call_gemini(
        self,
        client: httpx.AsyncClient,
        system_prompt: str,
        user_prompt: str,
    ) -> tuple[str, int | None, int | None, int | None]:
        base = (self._settings.llm_base_url or "https://generativelanguage.googleapis.com").rstrip(
            "/"
        )
        url = f"{base}/v1beta/models/{self._settings.llm_model}:generateContent"
        headers = {
            "Content-Type": "application/json",
            "x-goog-api-key": self._settings.llm_api_key or "",
        }
        payload = {
            "systemInstruction": {"parts": [{"text": system_prompt}]},
            "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
            "generationConfig": {
                "temperature": 0.2,
                "responseMimeType": "application/json",
            },
        }

        response = await client.post(url, headers=headers, json=payload)
        self._raise_for_upstream_status(response)

        data = response.json()
        candidates = data.get("candidates") or []
        if not candidates:
            raise AIServiceError(
                status_code=status.HTTP_502_BAD_GATEWAY,
                code="AI_EMPTY_RESPONSE",
                message="Gemini returned no completion candidates",
            )

        parts = candidates[0].get("content", {}).get("parts", [])
        text = "".join(str(part.get("text", "")) for part in parts).strip()
        if not text:
            raise AIServiceError(
                status_code=status.HTTP_502_BAD_GATEWAY,
                code="AI_EMPTY_RESPONSE",
                message="Gemini candidate contained empty content",
            )

        usage = data.get("usageMetadata") or {}
        return (
            text,
            usage.get("promptTokenCount"),
            usage.get("candidatesTokenCount"),
            usage.get("totalTokenCount"),
        )

    async def _call_openai(
        self,
        client: httpx.AsyncClient,
        system_prompt: str,
        user_prompt: str,
    ) -> tuple[str, int | None, int | None, int | None]:
        base = (self._settings.llm_base_url or "https://api.openai.com/v1").rstrip("/")
        url = f"{base}/chat/completions"
        headers = {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {self._settings.llm_api_key or ''}",
        }
        payload = {
            "model": self._settings.llm_model,
            "temperature": 0.2,
            "response_format": {"type": "json_object"},
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
        }

        response = await client.post(url, headers=headers, json=payload)
        self._raise_for_upstream_status(response)

        data = response.json()
        choices = data.get("choices") or []
        if not choices:
            raise AIServiceError(
                status_code=status.HTTP_502_BAD_GATEWAY,
                code="AI_EMPTY_RESPONSE",
                message="OpenAI-compatible provider returned no choices",
            )

        text = str(choices[0].get("message", {}).get("content", "")).strip()
        if not text:
            raise AIServiceError(
                status_code=status.HTTP_502_BAD_GATEWAY,
                code="AI_EMPTY_RESPONSE",
                message="OpenAI-compatible choice contained empty content",
            )

        usage = data.get("usage") or {}
        return (
            text,
            usage.get("prompt_tokens"),
            usage.get("completion_tokens"),
            usage.get("total_tokens"),
        )

    @staticmethod
    def _raise_for_upstream_status(response: httpx.Response) -> None:
        if response.status_code < 400:
            return
        if response.status_code == 429:
            raise AIServiceError(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                code="AI_PROVIDER_RATE_LIMITED",
                message="Upstream LLM rate limit exceeded; retry shortly",
            )
        if response.status_code in _TRANSIENT_STATUS_CODES:
            raise AIServiceError(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                code="AI_PROVIDER_UNAVAILABLE",
                message=f"Upstream LLM temporarily unavailable (HTTP {response.status_code})",
            )
        raise AIServiceError(
            status_code=status.HTTP_502_BAD_GATEWAY,
            code="AI_PROVIDER_ERROR",
            message=f"Upstream LLM rejected request with HTTP {response.status_code}",
        )
