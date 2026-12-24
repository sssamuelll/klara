from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import AliasChoices, BaseModel, Field, OnErrorOmit

from klara.models.enums import CEFRLevel, PartOfSpeech


class StoryWordOut(BaseModel):
    id: UUID
    lemma: str
    pos: PartOfSpeech
    gender: str | None = None
    plural: str | None = None
    translation: str | None = None
    example_target: str | None = None
    frequency_rank: int | None = None


class WordBreakdown(BaseModel):
    """Per-word translation for the in-sentence tooltip (issue #24).

    Optional on the parent sentence — old stories generated before this
    field existed have `breakdown=None` and the UI falls back to making
    only the LLM-flagged target_words tappable.
    """

    word: str = Field(..., min_length=1, max_length=80)
    translation: str = Field(..., min_length=1, max_length=120)
    pos: str | None = None


class StorySentenceOut(BaseModel):
    # The model sometimes names a whole line with the keys of its breakdown. The
    # text is all there, so the line is read under either name.
    target: str = Field(validation_alias=AliasChoices("target", "word"))
    native: str = Field(validation_alias=AliasChoices("native", "translation"))
    new_words: list[OnErrorOmit[str]] | None = None
    breakdown: list[OnErrorOmit[WordBreakdown]] | None = None


def stored_line(sentence: dict) -> tuple[str, str]:
    """A line and its translation, for whoever reads the stored JSON without this schema."""
    return (
        sentence.get("target") or sentence.get("word") or "",
        sentence.get("native") or sentence.get("translation") or "",
    )


class ComprehensionQuestionOut(BaseModel):
    q_target: str
    q_native: str
    options_target: list[str]
    correct_index: int


class StoryContent(BaseModel):
    """What is stored of a generated story, and what its readers receive.

    A word or a question that cannot be read is left out: the story stands
    without it. A sentence never is, because attempts are stored by its position.
    """

    sentences: list[StorySentenceOut] = Field(default_factory=list)
    comprehension_questions: list[OnErrorOmit[ComprehensionQuestionOut]] = Field(
        default_factory=list
    )


class StoryOut(BaseModel):
    id: UUID
    level: CEFRLevel
    target_language: str
    native_language: str
    title: str
    content: StoryContent
    target_words: list[StoryWordOut]
    generated_by_provider: str | None = None
    generated_by_model: str | None = None
    generation_cost_usd: float | None = None
    created_at: datetime
    curriculum_note: str | None = None
    module_id: UUID | None = None
    perceived_difficulty: str | None = None


class StoryCreateRequest(BaseModel):
    topic: str | None = None
    level: CEFRLevel | None = None
    # Explicit module conditioning (path module screen). None → active module.
    module_id: UUID | None = None
    # The backend can't distinguish a suggestion chip from free text; the pool
    # must never serve personal free-text topics to other users (spec §7).
    topic_origin: Literal["chip", "free", "none"] = "none"


class StoryListItem(BaseModel):
    id: UUID
    level: CEFRLevel
    target_language: str
    title: str
    created_at: datetime
