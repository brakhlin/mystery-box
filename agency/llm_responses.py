"""
LiteLLM Responses API adapter for Swarms Agent.

Use this for GPT-5.x models which are served via the Responses API.
"""
from __future__ import annotations

from typing import Any, Iterable, Optional

import litellm


def _extract_response_text(response: Any) -> str:
    """Extract concatenated output_text from a Responses API response."""
    output_items = []
    if isinstance(response, dict):
        output_items = response.get("output", []) or []
    else:
        output_items = getattr(response, "output", []) or []

    text_parts: list[str] = []
    for item in output_items:
        content = []
        if isinstance(item, dict):
            content = item.get("content", []) or []
        else:
            content = getattr(item, "content", []) or []
        for c in content:
            c_type = c.get("type") if isinstance(c, dict) else getattr(c, "type", None)
            if c_type == "output_text":
                text = c.get("text") if isinstance(c, dict) else getattr(c, "text", "")
                if text:
                    text_parts.append(text)

    return "".join(text_parts).strip()


class ResponsesLLM:
    """Minimal LLM wrapper that calls litellm.responses()."""

    def __init__(
        self,
        model_name: str,
        system_prompt: Optional[str] = None,
        temperature: Optional[float] = None,
        max_output_tokens: int = 4096,
        **kwargs: Any,
    ) -> None:
        self.model_name = model_name
        self.system_prompt = system_prompt
        self.temperature = temperature
        self.max_output_tokens = max_output_tokens
        self.kwargs = kwargs
        self.stream = False

    def run(self, task: Optional[str] = None, **kwargs: Any) -> str:
        text = task or ""
        max_output_tokens = max(int(self.max_output_tokens), 16)

        request = {
            "model": self.model_name,
            "input": text,
            "instructions": self.system_prompt,
            "max_output_tokens": max_output_tokens,
            **self.kwargs,
        }
        if self.temperature is not None:
            request["temperature"] = self.temperature

        response = litellm.responses(**request)
        return _extract_response_text(response)

    def __call__(self, *args: Any, **kwargs: Any) -> str:
        return self.run(*args, **kwargs)
