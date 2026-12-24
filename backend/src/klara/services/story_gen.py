import json
from dataclasses import dataclass
from typing import Any
from uuid import UUID

import structlog
from json_repair import repair_json
from pydantic import ValidationError
from sqlalchemy import case, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from klara.curriculum.coverage import verify_coverage
from klara.curriculum.gender_lex import resolve_gender
from klara.curriculum.lemmatize import canonical_lemma
from klara.i18n import language_label
from klara.llm.base import LLMClient, Message
from klara.llm.prompts import build_story_system_prompt, build_story_user_prompt
from klara.models import Story, VocabItem
from klara.models.enums import CEFRLevel, PartOfSpeech
from klara.schemas.story import StoryContent
from klara.services.finish_lessons import usable_quiz_items
from klara.services.story_lint import gender_article_violations

log = structlog.get_logger(__name__)

# Portada (spec 2026-09-30 §3.1). Topes de columna: el prompt pide menos
# (70 y 300 caracteres) y lo que se pase se recorta, no se rechaza.
SUBTITLE_MAX = 160
SCENE_MAX = 600


def trim_text(value: Any, limit: int) -> str | None:
    """Colapsa espacios y recorta. Lo que no es texto, o queda vacío, es None."""
    if not isinstance(value, str):
        return None
    return " ".join(value.split())[:limit] or None


class StoryGenerationError(RuntimeError):
    """The LLM response could not be parsed into a usable story."""


@dataclass(slots=True)
class GeneratedStory:
    story: Story
    target_words: list[VocabItem]
    dropped_lemmas: list[str]
    gender_violations: list[str]


@dataclass(slots=True)
class StoryDraft:
    title: str
    content: dict
    target_words: list[VocabItem]
    dropped_lemmas: list[str]
    quiz_items: list[dict] | None
    insight_title: str | None
    insight_body: str | None
    provider: str | None
    model: str | None
    cost_usd: float | None
    gender_violations: list[str]
    subtitle: str | None = None
    scene: str | None = None


def _parse_pos(value: str | None) -> PartOfSpeech:
    if not value:
        return PartOfSpeech.OTHER
    try:
        return PartOfSpeech(value.lower())
    except ValueError:
        return PartOfSpeech.OTHER


def _parse_gender(value: str | None, *, target_language: str) -> str | None:
    if target_language != "de" or not value:
        return None
    v = value.strip().lower()
    if v in {"der", "die", "das"}:
        return v
    return None


# Articles per language. The German set is split because der/die/das also feed
# the `gender` field; the others are best-effort cleanup defensive against LLM
# noise even though the prompt forbids articles in `lemma`.
_GERMAN_GENDERED_ARTICLES = {"der", "die", "das"}
_LEADING_ARTICLES: dict[str, set[str]] = {
    "en": {"the", "a", "an"},
    "fr": {"le", "la", "les", "un", "une", "des"},
    "es": {"el", "la", "los", "las", "un", "una", "unos", "unas"},
    "pt": {"o", "a", "os", "as", "um", "uma", "uns", "umas"},
}
_FRENCH_ELISION_PREFIXES = ("l'", "l’", "d'", "d’")


def _strip_leading_article(text: str, articles: set[str]) -> str:
    parts = text.split(maxsplit=1)
    if len(parts) == 2 and parts[0].lower() in articles:
        return parts[1]
    return text


def _clean_lemma(lemma: str, *, target_language: str) -> tuple[str, str | None]:
    cleaned = lemma.strip().lstrip("•").strip()
    if target_language == "de":
        parts = cleaned.split(maxsplit=1)
        if len(parts) == 2 and parts[0].lower() in _GERMAN_GENDERED_ARTICLES:
            return parts[1], parts[0].lower()
        return cleaned, None
    if target_language == "fr":
        lower = cleaned.lower()
        for prefix in _FRENCH_ELISION_PREFIXES:
            if lower.startswith(prefix) and len(cleaned) > len(prefix):
                cleaned = cleaned[len(prefix) :]
                break
    articles = _LEADING_ARTICLES.get(target_language)
    if articles:
        cleaned = _strip_leading_article(cleaned, articles)
    return cleaned, None


def _extract_json(text: str) -> dict[str, Any]:
    text = text.strip()
    if text.startswith("```"):
        text = text.strip("`")
        if text.lower().startswith("json"):
            text = text[4:].lstrip()
    start = text.find("{")
    end = text.rfind("}")
    if start == -1 or end == -1:
        raise StoryGenerationError("No JSON object found in LLM response")
    candidate = text[start : end + 1]
    try:
        return json.loads(candidate)
    except json.JSONDecodeError as exc:
        # The story model occasionally emits not-quite-valid JSON (a stray token,
        # a trailing comma). Repair as a fallback before surfacing the error or
        # spending an LLM retry; this runs ONLY when strict parsing already
        # failed, so well-formed responses are untouched. If the repair can't
        # produce a usable object, surface the original error (never a raw
        # JSONDecodeError, which would 500 the request).
        repaired = repair_json(candidate, return_objects=True)
        if isinstance(repaired, dict) and repaired:
            return repaired
        raise StoryGenerationError(f"Malformed JSON in LLM response: {exc}") from exc


def _read_content(data: dict[str, Any]) -> dict[str, Any]:
    """The text of the story, in the one shape that every later reader expects."""
    try:
        content = StoryContent.model_validate(
            {field: data.get(field) or [] for field in StoryContent.model_fields}
        )
    except ValidationError as exc:
        first = exc.errors(include_url=False, include_input=False)[0]
        raise StoryGenerationError(
            f"Unreadable story in LLM response: {first['loc']} {first['msg']}"
        ) from exc
    if not content.sentences:
        raise StoryGenerationError("No sentences in LLM response")
    return content.model_dump(exclude_none=True)


async def _upsert_vocab_items(
    db: AsyncSession,
    target_words: list[dict[str, Any]],
    level: CEFRLevel,
    *,
    target_language: str,
    native_language: str,
) -> list[VocabItem]:
    if not target_words:
        return []

    saved: list[VocabItem] = []
    for w in target_words:
        raw_lemma = (w.get("lemma") or "").strip()
        if not raw_lemma:
            continue
        pos = _parse_pos(w.get("pos"))
        lemma, inferred_gender = _clean_lemma(raw_lemma, target_language=target_language)
        llm_gender = (
            _parse_gender(w.get("gender"), target_language=target_language) or inferred_gender
        )

        # Oracle wins: if the authoritative lexicon resolves this lemma, use it
        # and mark provenance 'oracle'; otherwise fall back to the LLM's guess.
        oracle_gender = await resolve_gender(db, lemma) if target_language == "de" else None
        if oracle_gender is not None:
            gender, gender_source = oracle_gender, "oracle"
        else:
            gender, gender_source = llm_gender, "llm"

        translation = (w.get("translation") or "").strip() or None
        translations = {native_language: translation} if translation else {}

        stmt = pg_insert(VocabItem).values(
            lemma=lemma,
            language=target_language,
            pos=pos,
            gender=gender,
            gender_source=gender_source,
            plural=w.get("plural") or None,
            translations=translations,
            example_target=w.get("example_target") or None,
            cefr_level=level,
        )
        stmt = stmt.on_conflict_do_update(
            constraint="uq_vocab_lemma_lang_pos",
            set_={
                "translations": VocabItem.translations.op("||")(stmt.excluded.translations),
                "example_target": stmt.excluded.example_target,
                "plural": stmt.excluded.plural,
                # Never let a non-oracle write clobber an existing oracle gender.
                "gender": case(
                    (VocabItem.gender_source == "oracle", VocabItem.gender),
                    else_=stmt.excluded.gender,
                ),
                "gender_source": case(
                    (VocabItem.gender_source == "oracle", VocabItem.gender_source),
                    else_=stmt.excluded.gender_source,
                ),
            },
        ).returning(VocabItem.id)
        result = await db.execute(stmt)
        vocab_id = result.scalar_one()

        item = await db.get(VocabItem, vocab_id)
        if item is not None:
            await db.refresh(item)
            saved.append(item)
    return saved


async def _recent_vocab_lemmas(db: AsyncSession, user_id: UUID, limit: int = 25) -> list[str]:
    recent_stmt = (
        select(Story.target_vocab_item_ids)
        .where(Story.user_id == user_id)
        .order_by(Story.created_at.desc())
        .limit(5)
    )
    rows = (await db.execute(recent_stmt)).all()
    ids: list[UUID] = []
    for row in rows:
        ids.extend(row[0] or [])
    if not ids:
        return []
    unique_ids = list(dict.fromkeys(ids))[:limit]
    lemma_stmt = select(VocabItem.lemma).where(VocabItem.id.in_(unique_ids))
    return [r[0] for r in (await db.execute(lemma_stmt)).all()]


async def generate_story_draft(
    db: AsyncSession,
    llm: LLMClient,
    *,
    level: CEFRLevel,
    target_language: str,
    native_language: str,
    learning_context: str | None,
    topic: str | None,
    model: str | None,
    target_lemmas: list[str] | None = None,
    module_objective: str | None = None,
    avoid_lemmas: list[str] | None = None,
) -> StoryDraft:
    target_label = language_label(target_language)
    native_label = language_label(native_language)
    recent = avoid_lemmas or []
    system = build_story_system_prompt(
        target_label=target_label,
        native_label=native_label,
        level=level.value,
        target_language=target_language,
        learning_context=learning_context,
    )
    user = build_story_user_prompt(
        topic=topic or "libre — algo cotidiano",
        target_label=target_label,
        recent_vocab=", ".join(recent) if recent else "(ninguno)",
        target_lemmas=target_lemmas or [],
        module_objective=module_objective,
    )

    # The LLM occasionally returns malformed JSON despite json_object mode, or
    # valid JSON without a readable story in it. Retry once before surfacing a
    # clean error so a single bad generation doesn't 500 the request.
    data: dict[str, Any] = {}
    content: dict[str, Any] | None = None
    last_error: StoryGenerationError | None = None
    for attempt in range(2):
        response = await llm.complete(
            messages=[Message("system", system), Message("user", user)],
            model=model,
            max_tokens=4000,
            temperature=0.8,
            response_format={"type": "json_object"},
        )
        try:
            data = _extract_json(response.content)
            content = _read_content(data)
            break
        except StoryGenerationError as exc:
            last_error = exc
            log.warning("story_gen.parse_retry", attempt=attempt, error=str(exc))
    if content is None:
        raise last_error or StoryGenerationError("story generation failed")

    title = (data.get("title") or "Eine kleine Geschichte").strip()
    target_words_raw = data.get("target_words") or []
    # quiz_items and insight are newer fields. They may be missing from
    # historical prompts or trimmed by the LLM; downstream code treats them
    # as best-effort and lazily backfills via dedicated endpoints.
    insight_raw = data.get("insight") or None
    insight_title = None
    insight_body = None
    if isinstance(insight_raw, dict):
        t = insight_raw.get("title")
        b = insight_raw.get("body")
        if isinstance(t, str) and t.strip():
            insight_title = t.strip()[:200]
        if isinstance(b, str) and b.strip():
            insight_body = b.strip()[:2000]
    subtitle = trim_text(data.get("subtitle"), SUBTITLE_MAX)
    scene = trim_text(data.get("scene"), SCENE_MAX)

    target_words = await _upsert_vocab_items(
        db,
        target_words_raw,
        level,
        target_language=target_language,
        native_language=native_language,
    )

    covered = verify_coverage(content, [w.lemma for w in target_words], target_language)
    kept_words = [w for w in target_words if canonical_lemma(w.lemma, target_language) in covered]
    dropped = [
        w.lemma for w in target_words if canonical_lemma(w.lemma, target_language) not in covered
    ]
    if dropped:
        log.info("story.coverage.dropped", story_dropped=dropped, target_language=target_language)
    # Registrar qué lemas del CURRÍCULO ignoró el LLM (señal de calidad, no bloquea).
    # Se mide contra el contenido directamente, no contra `covered` (que solo cubre
    # los target_words que el modelo declaró), para no reportar falsos "missed".
    if target_lemmas:
        covered_curriculum = verify_coverage(content, target_lemmas, target_language)
        missed = [
            lemma
            for lemma in target_lemmas
            if canonical_lemma(lemma, target_language) not in covered_curriculum
        ]
        if missed:
            log.info("story.curriculum.missed", missed=missed, target_language=target_language)

    gender_violations = await gender_article_violations(db, content, language=target_language)
    if gender_violations:
        # Señal de calidad. NO bloquea servir la story on-demand; bloquea
        # compartirla (recycle/build la leen).
        log.info(
            "story.lint.gender_violations",
            violations=gender_violations,
            target_language=target_language,
        )

    return StoryDraft(
        title=title,
        content=content,
        target_words=kept_words,
        dropped_lemmas=dropped,
        quiz_items=usable_quiz_items(data.get("quiz_items")) or None,
        insight_title=insight_title,
        insight_body=insight_body,
        provider=response.provider,
        model=response.model,
        cost_usd=response.cost_usd,
        gender_violations=gender_violations,
        subtitle=subtitle,
        scene=scene,
    )


async def generate_story(
    db: AsyncSession,
    llm: LLMClient,
    *,
    user_id: UUID,
    level: CEFRLevel,
    target_language: str,
    native_language: str,
    learning_context: str | None,
    topic: str | None,
    model: str | None,
    target_lemmas: list[str] | None = None,
    module_objective: str | None = None,
) -> GeneratedStory:
    log.info(
        "story.generate.request",
        user_id=str(user_id),
        level=level.value,
        target_language=target_language,
        native_language=native_language,
        topic=topic,
    )
    avoid = await _recent_vocab_lemmas(db, user_id)
    draft = await generate_story_draft(
        db,
        llm,
        level=level,
        target_language=target_language,
        native_language=native_language,
        learning_context=learning_context,
        topic=topic,
        model=model,
        target_lemmas=target_lemmas,
        module_objective=module_objective,
        avoid_lemmas=avoid,
    )
    story = Story(
        user_id=user_id,
        level=level,
        target_language=target_language,
        native_language=native_language,
        title=draft.title,
        content=draft.content,
        target_vocab_item_ids=[w.id for w in draft.target_words],
        generated_by_provider=draft.provider,
        generated_by_model=draft.model,
        generation_cost_usd=draft.cost_usd,
        quiz_items=draft.quiz_items,
        insight_title=draft.insight_title,
        insight_body=draft.insight_body,
        subtitle=draft.subtitle,
        scene=draft.scene,
    )
    db.add(story)
    await db.flush()
    await db.refresh(story)
    # NOTE: no commit here — the caller (create_story) owns the commit so the
    # story and its module card-enrollment land in a single transaction.
    log.info(
        "story.generate.done",
        story_id=str(story.id),
        n_sentences=len(draft.content.get("sentences") or []),
        n_target_words=len(draft.target_words),
        cost_usd=draft.cost_usd,
    )
    return GeneratedStory(
        story=story,
        target_words=draft.target_words,
        dropped_lemmas=draft.dropped_lemmas,
        gender_violations=draft.gender_violations,
    )
