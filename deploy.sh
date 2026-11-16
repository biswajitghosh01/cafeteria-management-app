#!/usr/bin/env bash
#
# deploy.sh — one-command deployment to a fresh Ubuntu server.
#
# Installs PostgreSQL, builds the backend and frontend, creates a systemd
# service, and (optionally) an Nginx site with HTTPS.
#
# Run on the Ubuntu server itself, as a sudo-capable user:
#
#   git clone <repo> && cd cafeteria_app_asent
#   sudo ./deploy.sh --domain counter.example.com
#
# Options:
#   --domain <name>     Domain or IP for the site. Required unless --no-web.
#   --email <addr>      Email for Let's Encrypt (default: admin@<domain>).
#   --no-web            Skip Nginx; run the API on 127.0.0.1:8000 only.
#   --no-ssl            Skip Let's Encrypt (useful for a bare IP or LAN host).
#   --app-dir <path>    Install location (default: /opt/opsledger).
#   --yes               Do not prompt for confirmation.
#   --dry-run           Print the plan and exit.
#   -h, --help          Show this help.
#
# Environment overrides:
#   DB_NAME, DB_USER    PostgreSQL database and role (defaults below).
#   APP_DIR             Same as --app-dir.
#
# After it finishes, change the default passwords immediately:
#   admin@example.com / Admin@12345
#   counter@example.com / Counter@12345
#
set -Eeuo pipefail

# ---------------------------------------------------------------- settings
DOMAIN=""
LETSENCRYPT_EMAIL=""
NO_WEB=0
NO_SSL=0
ASSUME_YES=0
DRY_RUN=0

APP_DIR="${APP_DIR:-/opt/opsledger}"
DB_NAME="${DB_NAME:-opsledger}"
DB_USER="${DB_USER:-opsledger}"
SERVICE_NAME="opsledger-api"
API_HOST="127.0.0.1"
API_PORT="8000"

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
run()  { if [[ "$DRY_RUN" == "1" ]]; then printf '  %s[dry-run]%s %s\n' "$C_YELLOW" "$C_RESET" "$*"; else "$@"; fi; }

usage() { sed -n '3,30p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 0; }

# ---------------------------------------------------------------- arguments
while [[ $# -gt 0 ]]; do
  case "$1" in
    --domain)   DOMAIN="${2:?--domain needs a value}"; shift 2 ;;
    --email)    LETSENCRYPT_EMAIL="${2:?--email needs a value}"; shift 2 ;;
    --app-dir)  APP_DIR="${2:?--app-dir needs a value}"; shift 2 ;;
    --no-web)   NO_WEB=1; shift ;;
    --no-ssl)   NO_SSL=1; shift ;;
    --yes|-y)   ASSUME_YES=1; shift ;;
    --dry-run)  DRY_RUN=1; shift ;;
    -h|--help)  usage ;;
    *)          die "unknown option: $1 (try --help)" ;;
  esac
done

# ---------------------------------------------------------------- preflight
step "Preflight"

if [[ "$NO_WEB" == "0" ]]; then
  [[ -n "$DOMAIN" ]] || die "set --domain <name> (or use --no-web for API-only)."
  [[ -n "$LETSENCRYPT_EMAIL" ]] || LETSENCRYPT_EMAIL="admin@${DOMAIN}"
fi

# Resolve the source tree: this script lives in the project root.
SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
SOURCE_ROOT="$SCRIPT_DIR"
[[ -f "$SOURCE_ROOT/backend/requirements.txt" ]] \
  || die "cannot find backend/requirements.txt under $SOURCE_ROOT"
[[ -f "$SOURCE_ROOT/frontend/package.json" ]] \
  || die "cannot find frontend/package.json under $SOURCE_ROOT"
ok "source tree: $SOURCE_ROOT"
ok "install dir: $APP_DIR"

if [[ "$DRY_RUN" == "1" ]]; then
  step "Plan"
  if [[ "$NO_WEB" == "1" ]]; then
    printf '    packages      : postgresql, python3-venv, nodejs\n'
  else
    printf '    packages      : postgresql, python3-venv, nodejs, nginx\n'
  fi
  printf '    app directory : %s\n' "$APP_DIR"
  printf '    database      : %s (user %s)\n' "$DB_NAME" "$DB_USER"
  printf '    service       : %s\n' "$SERVICE_NAME"
  if [[ "$NO_WEB" == "0" ]]; then
    printf '    web           : nginx site for %s\n' "$DOMAIN"
    printf '    ssl           : %s\n' "$([[ "$NO_SSL" == "1" ]] && echo "skipped" || echo "Let's Encrypt ($LETSENCRYPT_EMAIL)")"
  else
    printf '    web           : none (API on %s:%s)\n' "$API_HOST" "$API_PORT"
  fi
  printf '\n  Dry run complete; nothing changed.\n'
  exit 0
fi

# Everything below changes the system.
[[ $EUID -eq 0 ]] || die "must run as root (use sudo ./deploy.sh ...)."

[[ -f /etc/os-release ]] || die "not a Linux host."
# shellcheck disable=SC1091
. /etc/os-release
case "${ID:-}" in
  ubuntu)  ok "detected Ubuntu ${VERSION_ID}" ;;
  debian)  warn "detected Debian ${VERSION_ID}; proceeding" ;;
  *)       die "unsupported distro: ${ID:-unknown}" ;;
esac

# Refuse to clobber a live install unless the operator confirms.
if [[ -d "$APP_DIR" ]]; then
  warn "application directory already exists: $APP_DIR"
  if [[ "$ASSUME_YES" == "0" ]]; then
    printf '  Overwrite it? Type %sREDEPLOY%s to continue: ' "$C_BOLD$C_RED" "$C_RESET"
    read -r reply
    [[ "$reply" == "REDEPLOY" ]] || die "aborted."
  fi
fi

# ------------------------------------------------------------ system setup
step "Installing system packages"
export DEBIAN_FRONTEND=noninteractive
run apt-get update -y -qq
run apt-get install -y -qq \
  postgresql postgresql-contrib \
  python3 python3-venv python3-pip \
  nodejs npm git curl ca-certificates rsync
if [[ "$NO_WEB" == "0" ]]; then
  run apt-get install -y -qq nginx
fi
ok "system packages installed"

step "Node.js version"
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)"
if [[ "$NODE_MAJOR" -lt 18 ]]; then
  warn "Node $NODE_MAJOR is old; installing Node 20 from NodeSource"
  run curl -fsSL https://deb.nodesource.com/setup_20.x -o /tmp/nodesource_setup.sh
  run bash /tmp/nodesource_setup.sh
  run apt-get install -y -qq nodejs
fi
ok "node $(node --version), npm $(npm --version)"

# ------------------------------------------------------------- PostgreSQL
# On a redeploy the existing .env already holds the database password. Reuse it
# instead of rotating it, or the API would lose access to its own database.
DB_PASS=""
EXISTING_ENV="$APP_DIR/backend/.env"
if [[ -f "$EXISTING_ENV" ]]; then
  DB_PASS="$(sed -n 's|^DATABASE_URL=.*://[^:]*:\([^@]*\)@.*|\1|p' "$EXISTING_ENV")"
  if [[ -n "$DB_PASS" ]]; then
    warn "reusing database password from existing $EXISTING_ENV"
  fi
fi

if [[ -z "$DB_PASS" ]]; then
  DB_PASS="$(openssl rand -hex 24)"
fi

step "Configuring PostgreSQL"

run systemctl enable --now postgresql
for _ in $(seq 1 30); do
  pg_isready -q 2>/dev/null && break
  sleep 1
done
pg_isready -q || die "PostgreSQL did not become ready."
ok "postgresql running"

if sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname='${DB_NAME}'" | grep -q 1; then
  ok "database ${DB_NAME} already exists"
else
  run sudo -u postgres createdb "$DB_NAME"
  ok "created database ${DB_NAME}"
fi

if sudo -u postgres psql -tAc "SELECT 1 FROM pg_roles WHERE rolname='${DB_USER}'" | grep -q 1; then
  if [[ -n "$DB_PASS" ]]; then
    run sudo -u postgres psql -c "ALTER USER ${DB_USER} WITH PASSWORD '${DB_PASS}';" >/dev/null
  fi
  ok "role ${DB_USER} already exists"
else
  run sudo -u postgres psql -c "CREATE USER ${DB_USER} WITH PASSWORD '${DB_PASS}';" >/dev/null
  ok "created role ${DB_USER}"
fi

# PostgreSQL 15 revoked CREATE on the public schema from non-owners. The app
# creates its tables at startup, so grant explicitly.
run sudo -u postgres psql -d "$DB_NAME" -c \
  "GRANT ALL ON SCHEMA public TO ${DB_USER};" >/dev/null
run sudo -u postgres psql -d "$DB_NAME" -c \
  "ALTER DATABASE ${DB_NAME} OWNER TO ${DB_USER};" >/dev/null
ok "grants applied"

# ------------------------------------------------------------------- code
step "Installing application"
run mkdir -p "$APP_DIR"
# --delete would otherwise remove or overwrite the server's own .env and
# uploads. Excluding them keeps production config and data intact.
run rsync -a --delete \
  --exclude '.git' --exclude 'node_modules' --exclude '.venv' \
  --exclude 'frontend/dist' --exclude 'backend/logs' \
  --exclude 'backend/*.db' --exclude 'backend/uploads' \
  --exclude '.env' --exclude 'backend/.env' \
  --exclude '__pycache__' --exclude '*.pyc' \
  "$SOURCE_ROOT"/ "$APP_DIR"/
ok "source copied"

# ---------------------------------------------------------------- backend
step "Installing backend"
cd "$APP_DIR/backend"

PYTHON_BIN=""
for candidate in python3 python3.12 python3.11 python3.10; do
  if command -v "$candidate" >/dev/null 2>&1; then
    ver="$("$candidate" -c 'import sys;print("%d.%d"%sys.version_info[:2])' 2>/dev/null || echo 0.0)"
    major="${ver%%.*}"; minor="${ver#*.}"; minor="${minor%%.*}"
    if [[ "$major" -eq 3 && "$minor" -ge 10 ]]; then PYTHON_BIN="$candidate"; break; fi
  fi
done
[[ -n "$PYTHON_BIN" ]] || die "need Python 3.10+ for the backend."
ok "using $PYTHON_BIN ($("$PYTHON_BIN" --version 2>&1))"

run "$PYTHON_BIN" -m venv .venv
run .venv/bin/pip install --upgrade pip -q
if ! run .venv/bin/pip install --only-binary=:all: -r requirements.txt -q 2>/dev/null; then
  warn "wheel-only install failed; retrying with source builds"
  run .venv/bin/pip install -r requirements.txt -q
fi

# Verify the app actually imports before declaring success.
if ! .venv/bin/python -c 'from app.main import app' 2>/dev/null; then
  die "backend import check failed; run '.venv/bin/python -c \"from app.main import app\"' for details"
fi
ok "backend installed"

# -------------------------------------------------------------------- .env
step "Writing backend/.env"
SECRET_KEY="$(openssl rand -hex 32)"

if [[ -f "$APP_DIR/backend/.env" ]]; then
  warn "backend/.env exists; leaving it untouched"
  ENV_FILE="$APP_DIR/backend/.env"
else
  ENV_FILE="$APP_DIR/backend/.env"
  if [[ "$NO_WEB" == "1" ]]; then
    CORS_ORIGINS="http://localhost:5173,http://${API_HOST}:5173"
  else
    CORS_ORIGINS="https://${DOMAIN},http://localhost:5173"
  fi

  run tee "$ENV_FILE" >/dev/null <<EOF
ENVIRONMENT=production
DEBUG=false
HOST=${API_HOST}
PORT=${API_PORT}

DATABASE_URL=postgresql+asyncpg://${DB_USER}:${DB_PASS}@localhost:5432/${DB_NAME}
SECRET_KEY=${SECRET_KEY}
ACCESS_TOKEN_EXPIRE_MINUTES=720

BACKEND_CORS_ORIGINS=${CORS_ORIGINS}

DEFAULT_ADMIN_EMAIL=admin@example.com
DEFAULT_ADMIN_PASSWORD=Admin@12345
DEFAULT_COUNTER_EMAIL=counter@example.com
DEFAULT_COUNTER_PASSWORD=Counter@12345

UPLOAD_ROOT=./uploads/documents
LOG_DIR=${APP_DIR}/backend/logs
LOG_LEVEL=INFO
EOF
  ok "wrote $ENV_FILE"
fi
run chmod 640 "$ENV_FILE"

run mkdir -p "$APP_DIR/backend/uploads/documents" "$APP_DIR/backend/logs"

# ---------------------------------------------------------------- frontend
step "Installing frontend"
cd "$APP_DIR/frontend"
if [[ -f package-lock.json ]]; then
  run npm ci --no-audit --no-fund
else
  run npm install --no-audit --no-fund
fi
run npm run build
ok "frontend built"

# ---------------------------------------------------------------- service
step "Installing systemd service"
run tee "/etc/systemd/system/${SERVICE_NAME}.service" >/dev/null <<EOF
[Unit]
Description=OpsLedger API
After=network.target postgresql.service
Wants=postgresql.service

[Service]
Type=simple
User=www-data
Group=www-data
WorkingDirectory=${APP_DIR}/backend
Environment="PATH=${APP_DIR}/backend/.venv/bin"
ExecStart=${APP_DIR}/backend/.venv/bin/gunicorn \\
    --workers 3 \\
    --worker-class uvicorn.workers.UvicornWorker \\
    --bind ${API_HOST}:${API_PORT} \\
    --timeout 120 \\
    --access-logfile - \\
    --error-logfile - \\
    app.main:app
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF

run systemctl daemon-reload
run systemctl enable "$SERVICE_NAME" >/dev/null 2>&1 || true

# www-data must own the app before the service starts: it writes uploads and
# logs, and the venv was created as root.
run chown -R www-data:www-data "$APP_DIR"
run chmod 640 "$ENV_FILE"

run systemctl restart "$SERVICE_NAME"

for _ in $(seq 1 30); do
  curl -fsS --max-time 2 "http://${API_HOST}:${API_PORT}/api/health" >/dev/null 2>&1 && break
  sleep 1
done
if curl -fsS --max-time 2 "http://${API_HOST}:${API_PORT}/api/health" >/dev/null 2>&1; then
  ok "service healthy"
else
  warn "health check failed; recent logs:"
  journalctl -u "$SERVICE_NAME" -n 25 --no-pager || true
  die "service did not become healthy"
fi

# -------------------------------------------------------------------- web
if [[ "$NO_WEB" == "0" ]]; then
  step "Configuring Nginx"
  run tee "/etc/nginx/sites-available/${SERVICE_NAME}" >/dev/null <<EOF
server {
    listen 80;
    listen [::]:80;
    server_name ${DOMAIN};

    client_max_body_size 25m;

    root ${APP_DIR}/frontend/dist;
    index index.html;

    add_header X-Content-Type-Options nosniff always;
    add_header X-Frame-Options SAMEORIGIN always;
    add_header Referrer-Policy strict-origin-when-cross-origin always;

    location /api/ {
        proxy_pass http://${API_HOST}:${API_PORT}/api/;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_read_timeout 120s;
    }

    location / {
        try_files \$uri \$uri/ /index.html;
    }
}
EOF
  run ln -sf "/etc/nginx/sites-available/${SERVICE_NAME}" "/etc/nginx/sites-enabled/${SERVICE_NAME}"
  run rm -f /etc/nginx/sites-enabled/default
  run nginx -t
  run systemctl enable nginx >/dev/null 2>&1 || true
  run systemctl reload nginx
  ok "nginx configured"

  if [[ "$NO_SSL" == "1" ]]; then
    warn "--no-ssl given; serving plain HTTP only"
  else
    step "Requesting TLS certificate"
    run apt-get install -y -qq certbot python3-certbot-nginx
    if run certbot --nginx --non-interactive --agree-tos \
        -m "$LETSENCRYPT_EMAIL" --redirect -d "$DOMAIN"; then
      ok "HTTPS configured"
    else
      warn "certbot failed. The site works over HTTP; retry with:"
      warn "  certbot --nginx -d ${DOMAIN}"
    fi
  fi
fi

# ----------------------------------------------------------------- summary
DB_PASS_LINE=""
step "Done"
cat <<SUMMARY

────────────────────────────────────────────────────────────────
  Application : $([[ "$NO_WEB" == "1" ]] && echo "http://${API_HOST}:${API_PORT}" || echo "https://${DOMAIN}")
  Install dir : ${APP_DIR}
  Service     : systemctl status ${SERVICE_NAME}
  Logs        : journalctl -u ${SERVICE_NAME} -f
  Database    : ${DB_NAME} (role ${DB_USER})

  IMPORTANT
    Database password : ${DB_PASS}
    Save this now; it is only in ${ENV_FILE}.

  Change the default passwords immediately:
    admin@example.com   / Admin@12345
    counter@example.com / Counter@12345
────────────────────────────────────────────────────────────────
SUMMARY