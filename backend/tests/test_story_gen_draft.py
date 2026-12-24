"""generate_story_draft: the user-less generation core (library build + create_story share it)."""

from __future__ import annotations

import json

import pytest
from sqlalchemy import func, select

from klara.llm.base import LLMResponse
from klara.models import Story
from klara.models.enums import CEFRLevel
from klara.services.story_gen import StoryGenerationError, generate_story_draft

STORY_JSON = {
    "title": "Der Kaffee am Morgen",
    "sentences": [
        {
            "target": "Ich trinke Kaffee mit Milch.",
            "native": "Bebo café con leche.",
            "new_words": ["Kaffee", "Milch"],
            "breakdown": [
                {"word": "Ich", "translation": "yo"},
                {"word": "trinke", "translation": "bebo"},
                {"word": "Kaffee", "translation": "café"},
                {"word": "mit", "translation": "con"},
                {"word": "Milch", "translation": "leche"},
            ],
        }
    ],
    "comprehension_questions": [],
    "target_words": [
        {"lemma": "Kaffee", "pos": "noun", "gender": "der", "translation": "café"},
        {"lemma": "Milch", "pos": "noun", "gender": "die", "translation": "leche"},
        {"lemma": "Zucker", "pos": "noun", "gender": "der", "translation": "azúcar"},
    ],
    "quiz_items": None,
}


class FakeLLM:
    """Answers with each content in turn; the last one repeats."""

    def __init__(self, *contents: str) -> None:
        self.contents = contents
        self.calls = 0

    async def complete(
        self, *, messages, model=None, max_tokens=1024, temperature=0.7, response_format=None
    ):
        content = self.contents[min(self.calls, len(self.contents) - 1)]
        self.calls += 1
        return LLMResponse(content=content, model="fake", provider="fake", cost_usd=0.001)

    async def stream(self, *, messages, model=None, max_tokens=1024, temperature=0.7):
        raise NotImplementedError


@pytest.mark.asyncio
async def test_draft_creates_no_story_row_and_reports_dropped(db_session):
    llm = FakeLLM(json.dumps(STORY_JSON))
    draft = await generate_story_draft(
        db_session,
        llm,
        level=CEFRLevel.A1,
        target_language="de",
        native_language="es",
        learning_context=None,
        topic="pedir un café",
        model=None,
        target_lemmas=["Kaffee", "Milch", "Zucker"],
        module_objective=None,
        avoid_lemmas=[],
    )
    assert draft.title == "Der Kaffee am Morgen"
    # Zucker was declared but never appears in the text → coverage drops it.
    assert "Zucker" in draft.dropped_lemmas
    kept = {w.lemma for w in draft.target_words}
    assert kept == {"Kaffee", "Milch"}
    assert draft.provider == "fake"
    n_stories = (await db_session.execute(select(func.count()).select_from(Story))).scalar_one()
    assert n_stories == 0


@pytest.mark.asyncio
@pytest.mark.parametrize("keeps", [True, False])
async def test_draft_leaves_out_exam_questions_that_cannot_be_shown(db_session, keeps):
    good = {"type": "shadow", "cap": "Repite", "sentence": "Ich trinke Kaffee."}
    bad = {"type": "mc", "cap": "c", "prompt": "p", "options": ["a", "b"], "correct": 7}
    story = {**STORY_JSON, "quiz_items": [bad, good] if keeps else [bad]}
    draft = await generate_story_draft(
        db_session,
        FakeLLM(json.dumps(story)),
        level=CEFRLevel.A1,
        target_language="de",
        native_language="es",
        learning_context=None,
        topic=None,
        model=None,
        target_lemmas=None,
        module_objective=None,
        avoid_lemmas=[],
    )
    assert draft.quiz_items == ([good] if keeps else None)


async def _draft(db_session, llm: FakeLLM):
    return await generate_story_draft(
        db_session,
        llm,
        level=CEFRLevel.A1,
        target_language="de",
        native_language="es",
        learning_context=None,
        topic=None,
        model=None,
    )


@pytest.mark.asyncio
async def test_draft_stores_every_sentence_in_the_shape_its_readers_expect(db_session):
    """The model sometimes names a whole line with the keys of its breakdown."""
    line = STORY_JSON["sentences"][0]
    slipped = {
        "word": "Der Zucker fehlt.",
        "translation": "Falta el azúcar.",
        "new_words": None,
        "breakdown": [
            {"word": "Der", "translation": "el"},
            {"word": "Zucker"},
            {"word": "fehlt", "translation": "falta", "pos": "a verb in the present tense"},
        ],
    }
    llm = FakeLLM(json.dumps({**STORY_JSON, "sentences": [line, slipped]}))
    draft = await _draft(db_session, llm)

    assert llm.calls == 1
    stored = draft.content["sentences"][1]
    assert (stored["target"], stored["native"]) == ("Der Zucker fehlt.", "Falta el azúcar.")
    # A word without its translation is left out; the sentence stays.
    assert [w["word"] for w in stored["breakdown"]] == ["Der", "fehlt"]
    # What the model left out stays out: a reader that wants a list refuses a null.
    assert "new_words" not in stored
    # Coverage reads the same text the learner does.
    assert draft.dropped_lemmas == []


@pytest.mark.asyncio
@pytest.mark.parametrize("sentences", [[], None, [{"text": "Ich trinke Kaffee."}]])
async def test_draft_without_a_readable_story_is_asked_for_once_more(db_session, sentences):
    unreadable = json.dumps({**STORY_JSON, "sentences": sentences})

    second_try = FakeLLM(unreadable, json.dumps(STORY_JSON))
    draft = await _draft(db_session, second_try)
    assert second_try.calls == 2
    assert len(draft.content["sentences"]) == 1

    never = FakeLLM(unreadable)
    with pytest.raises(StoryGenerationError):
        await _draft(db_session, never)
    assert never.calls == 2


@pytest.mark.asyncio
async def test_a_question_nobody_can_answer_does_not_cost_the_story(db_session):
    good = {"q_target": "Was?", "q_native": "¿Qué?", "options_target": ["a"], "correct_index": 0}
    story = {**STORY_JSON, "comprehension_questions": [{"q_target": "Wer?"}, good]}
    llm = FakeLLM(json.dumps(story))
    draft = await _draft(db_session, llm)
    assert llm.calls == 1
    assert draft.content["comprehension_questions"] == [good]
