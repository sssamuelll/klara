"""facet_reviews acepta el modo `tantear`: lo que se pregunta antes de enseñarlo

Revision ID: 20261217_0025
Revises: 20261009_0024
Create Date: 2026-12-17

"""

from collections.abc import Sequence

from alembic import op

revision: str = "20261217_0025"
down_revision: str | None = "20261009_0024"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

NOMBRE = "ck_facet_review_modo"


def upgrade() -> None:
    op.drop_constraint(NOMBRE, "facet_reviews", type_="check")
    op.create_check_constraint(
        NOMBRE, "facet_reviews", "modo IN ('tantear', 'presentar', 'practicar', 'comprobar')"
    )


def downgrade() -> None:
    op.execute("DELETE FROM facet_reviews WHERE modo = 'tantear'")
    op.drop_constraint(NOMBRE, "facet_reviews", type_="check")
    op.create_check_constraint(
        NOMBRE, "facet_reviews", "modo IN ('presentar', 'practicar', 'comprobar')"
    )
