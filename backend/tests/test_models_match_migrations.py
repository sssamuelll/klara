"""The ORM models and the migrated schema must describe the same database.

CI is off, so nothing else runs `alembic check`. Drift here is not cosmetic:
the next `alembic revision --autogenerate` turns every difference into an
operation, and the auth tables once had drift that would have dropped the
case-insensitive unique index on users.email (see models/user.py).
"""


def test_alembic_check_finds_no_pending_operations(run_alembic):
    # _prepare_database (session, autouse) has already upgraded to head.
    run_alembic(["check"])
