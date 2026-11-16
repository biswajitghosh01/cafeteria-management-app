#!/usr/bin/env python
"""Create the schema and seed default users exactly once.

Gunicorn starts several workers, and each would otherwise run ``create_all``
in its own lifespan. They race, and the loser dies on
``CREATE TYPE userrole`` with a UniqueViolation. Running the DDL here, before
any worker starts, removes that race: by the time the workers boot, the
objects already exist and ``create_all`` becomes a no-op.
"""

import asyncio
import sys

from app.config import settings
from app.database import Base, SessionLocal, engine
from app.logging_config import configure_logging


async def bootstrap() -> None:
    configure_logging()

    # Importing the models registers them on Base.metadata.
    import app.models  # noqa: F401

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    # Reuse the application's own seeding so behaviour cannot drift.
    from app.main import seed_users

    await seed_users()
    print(
        f"bootstrap complete: {settings.resolved_database_url.split('@')[-1]}",
        flush=True,
    )


if __name__ == "__main__":
    try:
        asyncio.run(bootstrap())
    except Exception as exc:  # surface the cause, then fail the container
        print(f"bootstrap failed: {exc}", file=sys.stderr, flush=True)
        sys.exit(1)