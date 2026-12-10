"""LCEL chains: prompt | model | parser. Structured output when the provider supports it,
otherwise JSON parsing with one corrective retry. Every call has a hard timeout."""

from __future__ import annotations

import asyncio
import json
import re
from typing import Any, TypeVar

from langchain_core.language_models import BaseChatModel
from langchain_core.messages import HumanMessage
from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate
from pydantic import BaseModel, ValidationError

from .prompts import load_prompt

T = TypeVar("T", bound=BaseModel)


class ExplainItemOut(BaseModel):
    impact_id: str
    text: str


class ExplainOut(BaseModel):
    summary: str
    items: list[ExplainItemOut]


class ChatOut(BaseModel):
    answer: str
    source_ids: list[str] = []
    found: bool = True


def prompt(name: str) -> ChatPromptTemplate:
    system, human = load_prompt(name)
    return ChatPromptTemplate.from_messages([("system", system), ("human", human)])


_FENCE = re.compile(r"^```(?:json)?\s*|\s*```$", re.M)


def parse_json(text: str, schema: type[T]) -> T:
    cleaned = _FENCE.sub("", text.strip())
    start, end = cleaned.find("{"), cleaned.rfind("}")
    if start == -1 or end == -1:
        raise ValueError("no JSON object in model output")
    return schema.model_validate(json.loads(cleaned[start : end + 1]))


def _structured(model: BaseChatModel, schema: type[T], method: str | None) -> Any | None:
    try:
        return model.with_structured_output(schema, method=method) if method else model.with_structured_output(schema)
    except (NotImplementedError, AttributeError, TypeError, ValueError):
        return None


async def run_structured(
    name: str, model: BaseChatModel, schema: type[T], inputs: dict[str, Any], timeout_s: float, method: str | None = None
) -> T:
    p = prompt(name)
    structured = _structured(model, schema, method)
    if structured is not None:
        try:
            out = await asyncio.wait_for((p | structured).ainvoke(inputs), timeout_s)
            return out if isinstance(out, schema) else schema.model_validate(out)
        except (TimeoutError, asyncio.TimeoutError):
            raise
        except Exception:  # noqa: BLE001 - provider's structured mode failed; try plain JSON below
            pass

    chain = p | model | StrOutputParser()
    text = await asyncio.wait_for(chain.ainvoke(inputs), timeout_s)
    try:
        return parse_json(text, schema)
    except (ValueError, ValidationError):
        # one retry, telling the model what went wrong
        messages = p.format_messages(**inputs) + [
            HumanMessage("Your last reply was not valid JSON for the required shape. Reply with the JSON object only.")
        ]
        text = await asyncio.wait_for((model | StrOutputParser()).ainvoke(messages), timeout_s)
        return parse_json(text, schema)


async def run_text(name: str, model: BaseChatModel, inputs: dict[str, Any], timeout_s: float) -> str:
    return await asyncio.wait_for((prompt(name) | model | StrOutputParser()).ainvoke(inputs), timeout_s)
