#!/usr/bin/env bash
#
# docker-setup.sh — prepare and run the HTTP + mkcert/TLS Compose stack.
#
# Creates .env with generated application/database secrets if it does not exist,
# then builds and starts the local HTTP + mkcert/TLS stack.
#
# Usage:
#   ./docker-setup.sh                 # build and start in the background
#   ./docker-setup.sh --check         # verify Docker and .env only
#   ./docker-setup.sh --build         # build images without starting
#   ./docker-setup.sh --logs          # follow logs of a running stack
#   ./docker-setup.sh --down          # stop and remove containers
#   ./docker-setup.sh --purge         # stop and delete containers AND volumes
#   ./docker-setup.sh --no-start      # build images without starting services
#   -h, --help                        # show this help
#
set -Eeuo pipefail

cd -- "$(dirname -- "${BASH_SOURCE[0]}")"

# ---------------------------------------------------------------- appearance
if [[ -t 1 ]]; then
  C_RESET=$'\033[0m'; C_BOLD=$'\033[1m'
  C_RED=$'\033[31m';   C_GREEN=$'\033[32m'
  C_YELLOW=$'\033[33m'; C_BLUE=$'\033[34m'
else
  C_RESET=''; C_BOLD=''; C_RED=''; C_GREEN=''; C_YELLOW=''; C_BLUE=''
fi

step() { printf '\n%s▸%s %s\n' "$C_BLUE$C_BOLD" "$C_RESET" "$*"; }
ok()   { printf '  %s✓%s %s\n' "$C_GREEN$C_BOLD" "$C_RESET" "$*"; }
warn() { printf '  %s!%s %s\n' "$C_YELLOW$C_BOLD" "$C_RESET" "$*" >&2; }
die()  { printf '%s✗%s %s\n' "$C_RED$C_BOLD" "$C_RESET" "$*" >&2; exit 1; }

usage() { sed -n '3,17p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 0; }

CHECK_ONLY=0
BUILD_ONLY=0
FOLLOW_LOGS=0
DOWN=0
PURGE=0
NO_START=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --check)     CHECK_ONLY=1 ;;
    --build)     BUILD_ONLY=1 ;;
    --logs)      FOLLOW_LOGS=1 ;;
    --down)      DOWN=1 ;;
    --purge)     PURGE=1 ;;
    --no-start)  NO_START=1 ;;
    -h|--help)   usage ;;
    *)           die "unknown option: $1 (try --help)" ;;
  esac
  shift
done

# ---------------------------------------------------------------- preflight
step "Preflight"

command -v docker >/dev/null 2>&1 || die "docker is not installed."
docker info >/dev/null 2>&1 || die "Docker daemon is not running. Start Docker and retry."
ok "docker $(docker --version | awk '{print $3}' | tr -d ',')"

# Fail early on the Compose v2 plugin, which this setup requires.
if ! docker compose version >/dev/null 2>&1; then
  die "docker compose v2 is required (the 'docker-compose' v1 binary is not supported)."
fi
ok "compose $(docker compose version --short)"

COMPOSE_FILES=(-f docker-compose.yml -f docker-compose.tls.yml)
[[ -f docker-compose.yml ]] || die "docker-compose.yml not found; run from the project root."
[[ -f docker-compose.tls.yml ]] || die "docker-compose.tls.yml is missing."

# --------------------------------------------------------------- teardown
# Teardown must work even when .env is missing or stale, but Compose still
# interpolates the required variables. A throwaway env file satisfies that
# without touching the real configuration.
TEARDOWN_ENV=""
teardown() {
  if [[ -z "$TEARDOWN_ENV" ]]; then
    TEARDOWN_ENV="$(mktemp)"
    printf 'SECRET_KEY=teardown\nPOSTGRES_PASSWORD=teardown\nDEFAULT_ADMIN_EMAIL=admin@teardown.invalid\nDEFAULT_ADMIN_PASSWORD=teardown-admin-password\nDEFAULT_COUNTER_EMAIL=counter@teardown.invalid\nDEFAULT_COUNTER_PASSWORD=teardown-counter-password\n' > "$TEARDOWN_ENV"
  fi
  docker compose --env-file "$TEARDOWN_ENV" "${COMPOSE_FILES[@]}" "$@"
}

if [[ "$PURGE" == "1" ]]; then
  step "Removing containers and volumes"
  teardown down --volumes --remove-orphans
  ok "stack and volumes removed"
  exit 0
fi

if [[ "$DOWN" == "1" ]]; then
  step "Stopping stack"
  teardown down --remove-orphans
  ok "stack stopped (database volume preserved)"
  exit 0
fi

if [[ "$FOLLOW_LOGS" == "1" ]]; then
  step "Following logs (Ctrl-C to stop)"
  teardown logs -f --tail=100
  exit 0
fi

# ------------------------------------------------------------------- .env
step "Environment"

if [[ -f .env ]]; then
  ok ".env already exists; leaving it untouched"
else
  [[ -f .env.example ]] || die ".env.example is missing."
  command -v openssl >/dev/null 2>&1 || die "openssl is required to generate secrets."
  cp .env.example .env
  chmod 600 .env

  # Replace the blank generated secrets in place. Using python keeps this
  # portable across sed variants (BSD vs GNU).
  SECRET_KEY="$(openssl rand -hex 32)"
  POSTGRES_PASSWORD="$(openssl rand -hex 24)"
  SECRET_KEY="$SECRET_KEY" POSTGRES_PASSWORD="$POSTGRES_PASSWORD" python3 - <<'PY'
import os
import pathlib

path = pathlib.Path(".env")
text = path.read_text()
secrets = {
    "SECRET_KEY": os.environ["SECRET_KEY"],
    "POSTGRES_PASSWORD": os.environ["POSTGRES_PASSWORD"],
}
lines = []
seen = set()
for line in text.splitlines():
    key = line.split("=", 1)[0].strip()
    if key in secrets and not line.startswith("#"):
        lines.append(f"{key}={secrets[key]}")
        seen.add(key)
    else:
        lines.append(line)
for key, value in secrets.items():
    if key not in seen:
        lines.append(f"{key}={value}")
path.write_text("\n".join(lines) + "\n")
PY

  ok "created .env with generated SECRET_KEY and POSTGRES_PASSWORD"
  warn "set real seed account emails and unique passwords before starting."

  # PostgreSQL only applies POSTGRES_PASSWORD when it initialises the data
  # directory. If a db_data volume already exists from an earlier run, a freshly
  # generated password will not match it and every connection will fail.
  project="${COMPOSE_PROJECT_NAME:-opsledger}"
  if docker volume ls --format '{{.Name}}' | grep -qx "${project}_db_data"; then
    warn "an existing database volume was found but .env was just regenerated."
    warn "the new POSTGRES_PASSWORD will not match it, and the API will fail to connect."
    warn "either restore the previous .env, or start clean with: ./docker-setup.sh --purge"
    die "refusing to start against a mismatched database volume"
  fi
fi

# Fail loudly if a required production secret or initial account password is
# still blank. Values are read only for validation and are never printed.
for key in SECRET_KEY POSTGRES_PASSWORD DEFAULT_ADMIN_EMAIL DEFAULT_ADMIN_PASSWORD DEFAULT_COUNTER_EMAIL DEFAULT_COUNTER_PASSWORD; do
  value="$(sed -n "s/^${key}=//p" .env | head -1)"
  [[ -n "$value" ]] || die "${key} is empty in .env. Set it before starting."
  if [[ "$key" == "SECRET_KEY" && ${#value} -lt 32 ]]; then
    die "SECRET_KEY must be at least 32 characters."
  fi
  if [[ "$key" == "POSTGRES_PASSWORD" && ${#value} -lt 24 ]]; then
    die "POSTGRES_PASSWORD must be at least 24 characters."
  fi
  if [[ "$key" == DEFAULT_*_PASSWORD && ${#value} -lt 14 ]]; then
    die "${key} must be at least 14 characters."
  fi
done

ADMIN_PASSWORD="$(sed -n 's/^DEFAULT_ADMIN_PASSWORD=//p' .env | head -1)"
COUNTER_PASSWORD="$(sed -n 's/^DEFAULT_COUNTER_PASSWORD=//p' .env | head -1)"
[[ "$ADMIN_PASSWORD" != "$COUNTER_PASSWORD" ]] || die "Initial account passwords must differ."
ADMIN_EMAIL="$(sed -n 's/^DEFAULT_ADMIN_EMAIL=//p' .env | head -1)"
COUNTER_EMAIL="$(sed -n 's/^DEFAULT_COUNTER_EMAIL=//p' .env | head -1)"
[[ "$ADMIN_EMAIL" != "$COUNTER_EMAIL" ]] || die "Initial account emails must differ."
[[ "$ADMIN_EMAIL" != *@example.com && "$COUNTER_EMAIL" != *@example.com ]] || die "Use real seed account emails, not example.com addresses."
[[ "$ADMIN_EMAIL" =~ ^[^@]+@[^@]+[.][^@]+$ && "$COUNTER_EMAIL" =~ ^[^@]+@[^@]+[.][^@]+$ ]] || die "Initial account emails must be valid email addresses."

if [[ "$CHECK_ONLY" == "1" ]]; then
  WEB_PORT="$(sed -n 's/^WEB_PORT=//p' .env | head -1)"
  WEB_TLS_PORT="$(sed -n 's/^WEB_TLS_PORT=//p' .env | head -1)"
  ok "ready. HTTP: http://localhost:${WEB_PORT:-8080}"
  ok "TLS: https://localhost:${WEB_TLS_PORT:-8443} (mkcert generates its certificate at startup)"
  exit 0
fi

# ------------------------------------------------------------------- build
if [[ "$BUILD_ONLY" == "1" ]]; then
  step "Building images"
  docker compose "${COMPOSE_FILES[@]}" build
  ok "images built"
  exit 0
fi

# ------------------------------------------------------------------- start
step "Building images"
docker compose "${COMPOSE_FILES[@]}" build

if [[ "$NO_START" == "1" ]]; then
  ok "images built; not starting (--no-start)"
  exit 0
fi

step "Starting stack"
docker compose "${COMPOSE_FILES[@]}" up -d

# Wait for the web container to report healthy, then confirm the API answers.
step "Waiting for the app"
WEB_PORT="$(sed -n 's/^WEB_PORT=//p' .env | head -1)"
WEB_PORT="${WEB_PORT:-8080}"
WEB_TLS_PORT="$(sed -n 's/^WEB_TLS_PORT=//p' .env | head -1)"
WEB_TLS_PORT="${WEB_TLS_PORT:-8443}"
HEALTH_URL="http://localhost:${WEB_PORT}/api/health"

for _ in $(seq 1 60); do
  if curl -fsS --max-time 2 "$HEALTH_URL" >/dev/null 2>&1; then
    ok "API healthy at $HEALTH_URL"
    break
  fi
  sleep 2
done

if ! curl -fsS --max-time 2 "$HEALTH_URL" >/dev/null 2>&1; then
  warn "API did not become healthy in time. Recent logs:"
  docker compose "${COMPOSE_FILES[@]}" logs --tail=40 certgen web api || true
  die "startup incomplete"
fi

TLS_HEALTH_URL="https://localhost:${WEB_TLS_PORT}/api/health"
if ! curl --cacert deploy/certs/rootCA.pem -fsS --max-time 5 "$TLS_HEALTH_URL" >/dev/null 2>&1; then
  warn "TLS endpoint did not become healthy. Recent logs:"
  docker compose "${COMPOSE_FILES[@]}" logs --tail=40 certgen web api || true
  die "TLS startup incomplete"
fi

step "Done"
cat <<SUMMARY

────────────────────────────────────────────────────────────────
  App (TLS)  : https://localhost:${WEB_TLS_PORT}
  HTTP       : http://localhost:${WEB_PORT}
  Health     : ${TLS_HEALTH_URL}
  Certificate: deploy/certs/cert.pem
  Trust CA   : deploy/certs/rootCA.pem (install on this device)
  Logs       : docker compose -f docker-compose.yml -f docker-compose.tls.yml logs -f
  Stop       : ./docker-setup.sh --down
  Erase all  : ./docker-setup.sh --purge   (deletes the database)
────────────────────────────────────────────────────────────────

  Initial account credentials are configured in .env.
  Keep that file private and change the seed passwords after first login.
────────────────────────────────────────────────────────────────
SUMMARY