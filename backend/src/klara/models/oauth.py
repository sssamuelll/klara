from fastapi_users_db_sqlalchemy import SQLAlchemyBaseOAuthAccountTableUUID
from fastapi_users_db_sqlalchemy.generics import GUID
from sqlalchemy import ForeignKey, Index, String
from sqlalchemy.orm import Mapped, mapped_column

from klara.models.base import Base


class OAuthAccount(SQLAlchemyBaseOAuthAccountTableUUID, Base):
    __tablename__ = "oauth_accounts"
    # The indexes 20260516_0004 built, in place of the mixin's per-column
    # ones (see User.__table_args__ for why the model must match).
    __table_args__ = (
        Index("ix_oauth_accounts_oauth_account", "oauth_name", "account_id", unique=True),
        Index("ix_oauth_accounts_user_id", "user_id"),
    )

    oauth_name: Mapped[str] = mapped_column(String(100), index=False, nullable=False)
    account_id: Mapped[str] = mapped_column(String(320), index=False, nullable=False)

    # Override the inherited FK target. The base class points at the singular
    # table name "user", but Klara's users table is "users" — and the Alembic
    # migration (20260516_0004) already creates the DB-level FK against
    # "users.id", so this rewires only the ORM-level mapping.
    user_id: Mapped[GUID] = mapped_column(
        GUID, ForeignKey("users.id", ondelete="cascade"), nullable=False
    )
