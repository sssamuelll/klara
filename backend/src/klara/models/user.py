from typing import TYPE_CHECKING
from uuid import UUID

from fastapi_users_db_sqlalchemy import SQLAlchemyBaseUserTableUUID
from sqlalchemy import ForeignKey, Index, String, Text, text
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from klara.models.base import Base, created_ts, nullable_ts, pg_enum, updated_ts
from klara.models.enums import CEFRLevel

if TYPE_CHECKING:
    from klara.models.oauth import OAuthAccount


class User(SQLAlchemyBaseUserTableUUID, Base):
    __tablename__ = "users"
    # Mirrors what the migrations actually built, so `alembic check` and
    # autogenerate stay quiet: the mixin's plain index on email would
    # otherwise be "added" and this case-insensitive one "removed" —
    # dropping the guard that stops Foo@x.com and foo@x.com from both
    # signing up (20260516_0004). Plain uniqueness is the users_email_key
    # constraint, hence index=False on the column below.
    __table_args__ = (
        Index(
            "ix_users_email_lower",
            text("lower(email)"),
            unique=True,
            postgresql_where=text("email IS NOT NULL"),
        ),
    )

    # Override the FastAPI-Users mixin defaults: email and hashed_password must be
    # nullable so (a) the legacy single-user row can exist with email IS NULL
    # until INITIAL_OWNER_EMAIL claims it, and (b) Google-OAuth-only accounts
    # don't carry a password.
    email: Mapped[str | None] = mapped_column(  # type: ignore[assignment]
        String(320), unique=True, index=False, nullable=True
    )
    hashed_password: Mapped[str | None] = mapped_column(  # type: ignore[assignment]
        String(1024), nullable=True
    )

    display_name: Mapped[str] = mapped_column(String(100), nullable=False)
    level: Mapped[CEFRLevel] = mapped_column(
        pg_enum(CEFRLevel, name="cefr_level"),
        default=CEFRLevel.A0,
        nullable=False,
    )
    native_language: Mapped[str] = mapped_column(String(8), default="es", nullable=False)
    target_language: Mapped[str] = mapped_column(String(8), default="de", nullable=False)
    learning_context: Mapped[str | None] = mapped_column(Text, nullable=True)
    # Los idiomas de las líneas de Hoy (spec 2026-10-09 §2.2). Null vale
    # [target_language]; el orden desempata cuál va primero.
    study_languages: Mapped[list[str] | None] = mapped_column(ARRAY(String(5)), nullable=True)
    current_module_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("modules.id", ondelete="SET NULL"),
        nullable=True,
    )
    onboarding_completed_at: Mapped[nullable_ts]
    created_at: Mapped[created_ts]
    updated_at: Mapped[updated_ts]

    # fastapi-users-db-sqlalchemy's add_oauth_account() does
    # `user.oauth_accounts.append(...)` and get_by_oauth_account() iterates
    # the relationship — both require this attribute. lazy="selectin" so async
    # sessions don't hit MissingGreenlet on implicit lazy loads.
    oauth_accounts: Mapped[list["OAuthAccount"]] = relationship("OAuthAccount", lazy="selectin")
