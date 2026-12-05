#!/usr/bin/env sh
# Container entrypoint: migrate once, then hand off to the given command.
#
# Several gunicorn workers start at the same time and would otherwise each try
# to create the schema, so one of them dies on CREATE TYPE with a
# UniqueViolation. Doing the DDL here, before any worker exists, removes the
# race. SKIP_STARTUP_DDL then tells the app not to repeat it.
set -e

echo "[entrypoint] Seed accounts:"
echo "  Admin:    ${DEFAULT_ADMIN_EMAIL} / ${DEFAULT_ADMIN_PASSWORD}"
echo "  Counter:  ${DEFAULT_COUNTER_EMAIL} / ${DEFAULT_COUNTER_PASSWORD}"

if [ "${SKIP_BOOTSTRAP:-0}" != "1" ]; then
  echo "[entrypoint] bootstrapping database schema"
  python bootstrap_db.py
fi

export SKIP_STARTUP_DDL=1

exec "$@"