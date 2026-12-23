"""Schemas for the end-of-story flow: quiz, insight, and attempt records."""

from __future__ import annotations

from datetime import datetime
from typing import Literal, Self
from uuid import UUID

from pydantic import BaseModel, Field, model_validator

# ---- Quiz item types (discriminated by `type`) ---------------------------
# Stored as JSONB inside Story.quiz_items, served as a polymorphic list to
# the frontend. Keep each type's fields minimal — the rendering details
# live in the frontend's question components.


class MCQuizItem(BaseModel):
    type: Literal["mc"]
    cap: str
    prompt: str = Field(..., min_length=1)
    options: list[str] = Field(..., min_length=2, max_length=4)
    correct: int = Field(..., ge=0)
    after: str | None = None

    @model_validator(mode="after")
    def _correct_is_an_option(self) -> Self:
        if self.correct >= len(self.options):
            raise ValueError("correct is not one of the options")
        return self


class ClozeQuizItem(BaseModel):
    type: Literal["cloze"]
    cap: str
    sentence_pre: str
    sentence_post: str = ""
    answer: str = Field(..., min_length=1)
    en: str | None = None
    hint: str | None = None


class ShadowQuizItem(BaseModel):
    type: Literal["shadow"]
    cap: str
    sentence: str = Field(..., min_length=1)
    en: str | None = None
    after: str | None = None


class GenderClozeQuizItem(BaseModel):
    type: Literal["gender_cloze"]
    cap: str
    lemma: str
    vocab_item_id: str
    en: str | None = None  # native-language gloss for context; NOT the answer


QuizItem = MCQuizItem | ClozeQuizItem | ShadowQuizItem | GenderClozeQuizItem


class QuizOut(BaseModel):
    items: list[QuizItem]


class InsightOut(BaseModel):
    title: str
    body: str


class KlaraNoteOut(BaseModel):
    body: str


# ---- Attempt records ----------------------------------------------------


class PronunciationAttemptIn(BaseModel):
    """Recorded after Azure scoring lands client-side. Best-effort."""

    # -1 is the sentinel for a Finish-quiz shadow/cloze attempt (not a story
    # sentence); story-sentence attempts pass their real 0-based index. Readers
    # that map back to a sentence (practice_queue) already range-guard, so the
    # sentinel rows are ignored there and only feed raw attempt analytics.
    sentence_index: int = Field(..., ge=-1, le=100)
    reference_text: str = Field(..., min_length=1, max_length=2000)
    recognized_text: str | None = Field(default=None, max_length=2000)
    overall_score: float = Field(..., ge=0, le=100)
    # Keyed by full token index (matches bandsByTokenIndex on the frontend).
    word_bands: dict[str, str] = Field(default_factory=dict)


class PronunciationAttemptOut(BaseModel):
    id: UUID
    sentence_index: int
    overall_score: float
    attempted_at: datetime


class QuizAttemptIn(BaseModel):
    question_index: int = Field(..., ge=0, le=20)
    # gender_cloze is deliberately NOT accepted here: this generic endpoint trusts
    # the client's was_correct, whereas gender is graded server-side and recorded
    # via POST /gender/attempts. Excluding it keeps the single-write guarantee.
    question_type: Literal["mc", "cloze", "shadow"]
    was_correct: bool
    was_revealed: bool = False
    detail: dict | None = None


class QuizAttemptOut(BaseModel):
    id: UUID
    question_index: int
    question_type: str
    was_correct: bool
    was_revealed: bool
    attempted_at: datetime


class GenderL1NoteItem(BaseModel):
    lemma: str
    gender: Literal["der", "die", "das"]
    note: str


class GenderL1NotesOut(BaseModel):
    notes: list[GenderL1NoteItem]


# ---- Schedule entries — per-target-word SRS state for the Finish summary -


# Coarse buckets the frontend turns into localized labels. The exact day
# thresholds live on the backend so all clients format identically.
ScheduleBucket = Literal[
    "not_in_srs",  # never added a card for this word
    "due_now",  # overdue OR due within 24h
    "soon",  # due in 1-3 days
    "this_week",  # due in 4-7 days
    "next_week",  # due in 8-14 days
    "later",  # due in 15+ days
]


class ScheduleEntry(BaseModel):
    vocab_item_id: UUID
    has_card: bool
    bucket: ScheduleBucket
    next_review_at: datetime | None = None


class ScheduleOut(BaseModel):
    entries: list[ScheduleEntry]


class MCResolveOut(BaseModel):
    """Result of voice-resolving an MC quiz answer.

    `picked_index` is null when nothing matches well enough — the UI
    should ask the user to repeat instead of guessing.
    """

    transcript: str
    picked_index: int | None
    option_scores: list[float] = Field(default_factory=list)


class StoryFinishOut(BaseModel):
    """The 'historia completada' event. Idempotent — finished_at is the first
    finish, not the latest."""

    finished_at: datetime
    module_advanced: bool


StoryDifficulty = Literal["too_easy", "right", "too_hard"]


class StoryDifficultyIn(BaseModel):
    value: StoryDifficulty


class StoryDifficultyOut(BaseModel):
    value: StoryDifficulty
