"""GET /stories/{id}/quiz when the model did not write an exam the app can show."""

from __future__ import annotations

import json
import uuid

import pytest
from httpx import ASGITransport, AsyncClient

from klara.auth.users import current_active_user
from klara.dependencies import db_session as db_session_dep
from klara.dependencies import get_chat_llm
from klara.llm.base import LLMResponse
from klara.main import create_app
from klara.models import Story, VocabItem
from klara.models.enums import CEFRLevel, PartOfSpeech
from tests.ayudas import crear_usuario

SHADOW = {"type": "shadow", "cap": "Repite", "sentence": "Hallo."}
MC = {"type": "mc", "cap": "Pregunta", "prompt": "¿Qué dice?", "options": ["a", "b"], "correct": 0}
UNUSABLE = {
    "too many options": {**MC, "options": ["a", "b", "c", "d", "e"]},
    "the answer is not an option": {**MC, "correct": 2},
    "a negative answer": {**MC, "correct": -1},
    "no caption": {"type": "shadow", "sentence": "Hallo."},
    "nothing to say": {**SHADOW, "sentence": ""},
    "unknown type": {**SHADOW, "type": "essay"},
    "not an object": "Hallo.",
}


class FakeLLM:
    """Writes `items` as the exam, or fails like a provider that is down."""

    def __init__(self, items: list | None = None) -> None:
        self.items = items
        self.calls = 0

    async def complete(self, **_):
        self.calls += 1
        if self.items is None:
            raise RuntimeError("provider down")
        content = json.dumps({"quiz_items": self.items})
        return LLMResponse(content=content, model="fake", provider="fake")


async def _get_quiz(db, stored: list | None, llm: FakeLLM):
    """The exam of a German story whose noun also earns the der/die/das question."""
    user = await crear_usuario(db)
    noun = VocabItem(
        id=uuid.uuid4(),
        language="de",
        lemma=f"Tisch{uuid.uuid4().hex[:6]}",
        pos=PartOfSpeech.NOUN,
        gender="der",
        gender_source="oracle",
    )
    story = Story(
        id=uuid.uuid4(),
        user_id=user.id,
        level=CEFRLevel.A1,
        target_language="de",
        native_language="es",
        title="t",
        content={"sentences": [], "comprehension_questions": []},
        target_vocab_item_ids=[noun.id],
        quiz_items=stored,
    )
    db.add_all([noun, story])
    await db.commit()

    app = create_app()
    app.dependency_overrides[current_active_user] = lambda: user
    app.dependency_overrides[db_session_dep] = lambda: db
    app.dependency_overrides[get_chat_llm] = lambda: llm
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        return await ac.get(f"/api/v1/stories/{story.id}/quiz"), story


def _types(resp) -> list[str]:
    assert resp.status_code == 200, resp.text
    return [item["type"] for item in resp.json()["items"]]


@pytest.mark.asyncio
async def test_an_exam_that_cannot_be_written_is_an_error(db_session):
    """Not a one-question exam: the learner has to know, and be able to ask again."""
    resp, story = await _get_quiz(db_session, None, FakeLLM())
    assert resp.status_code == 503, resp.text
    await db_session.refresh(story)
    assert story.quiz_items is None


@pytest.mark.asyncio
@pytest.mark.parametrize("bad", UNUSABLE.values(), ids=UNUSABLE.keys())
async def test_a_stored_question_that_cannot_be_shown_is_left_out(db_session, bad):
    llm = FakeLLM()
    resp, _ = await _get_quiz(db_session, [bad, SHADOW], llm)
    assert _types(resp) == ["shadow", "gender_cloze"]
    assert llm.calls == 0


@pytest.mark.asyncio
async def test_an_exam_with_nothing_to_show_is_written_again(db_session):
    bad = UNUSABLE["too many options"]
    llm = FakeLLM([bad, SHADOW])
    resp, story = await _get_quiz(db_session, [bad], llm)
    assert _types(resp) == ["shadow", "gender_cloze"]
    assert llm.calls == 1
    await db_session.refresh(story)
    assert story.quiz_items == [SHADOW]
