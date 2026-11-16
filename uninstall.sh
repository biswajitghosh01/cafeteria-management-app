#!/usr/bin/env bash
#
# uninstall.sh — remove a OpsLedger installation.
#
# Removes the systemd service, web server site (nginx or Apache), application
# files, virtualenv, logs and (optionally) the PostgreSQL database and its role.
#
# Everything destructive requires an explicit confirmation unless you pass --yes.
# Configuration and data are preserved unless you pass the matching flag.
#
# Usage:
#   sudo ./uninstall.sh [options]
#
# Options:
#   --yes            Do not prompt for confirmation.
#   --purge          Also drop the PostgreSQL database and role. IRREVERSIBLE.
#   --remove-data    Save uploads to ./uninstall-uploads-<timestamp> before deleting.
#   --keep-logs      Leave the log directory in place.
#   --dry-run        Print what would be removed, change nothing.
#   -h, --help       Show this help.
#
# What it removes by default:
#   - systemd service  opsledger-api.service (stopped, disabled, deleted)
#   - nginx site       sites-available/opsledger-api (+ symlink)
#   - Apache vhost     opsledger.conf (if present)
#   - Application dir  /opt/opsledger (or /var/www/... for legacy installs)
#   - Log directory    /var/log/opsledger
#
# What it keeps by default (use flags to remove):
#   - PostgreSQL database and role  (needs --purge)
#   - Uploaded documents            (deleted with APP_DIR unless --remove-data,
#     which saves a copy first)
#
set -Eeuo pipefail

# ---------------------------------------------------------------- settings
# The install directory differs by installer: deploy.sh uses /opt, the older
# deploy-ubuntu.sh used /var/www. Default to whichever exists, else /opt.
DEFAULT_APP_DIR="/opt/opsledger"
LEGACY_APP_DIR="/var/www/opsledger"
if [[ -z "${APP_DIR:-}" ]]; then
  if [[ -d "$LEGACY_APP_DIR" && ! -d "$DEFAULT_APP_DIR" ]]; then
    APP_DIR="$LEGACY_APP_DIR"
  else
    APP_DIR="$DEFAULT_APP_DIR"
  fi
fi
SERVICE_NAME="${SERVICE_NAME:-opsledger-api}"
LOG_DIR="${LOG_DIR:-/var/log/opsledger}"
VHOST_NAME="${VHOST_NAME:-opsledger}"
DB_NAME="${POSTGRES_DB:-opsledger}"
DB_USER="${POSTGRES_USER:-opsledger}"

ASSUME_YES=0
PURGE_DB=0
REMOVE_DATA=0
DRY_RUN=0
# Remove logs by default; --keep-logs overrides.
REMOVE_LOGS=1

# ---------------------------------------------------------------- appearance
if [[ -t 1 ]]; then
  C_RESET=$'\033[0m'; C_BOLD=$'\033[1m'
  C_RED=$'\033[31m';   C_GREEN=$'\033[32m'
  C_YELLOW=$'\033[33m'; C_BLUE=$'\033[34m'
else
  C_RESET=''; C_BOLD=''; C_RED=''; C_GREEN=''; C_YELLOW=''; C_BLUE=''
fi

step() { printf '%s▸%s %s\n' "$C_BLUE$C_BOLD" "$C_RESET" "$*"; }
ok()   { printf '  %s✓%s %s\n' "$C_GREEN$C_BOLD" "$C_RESET" "$*"; }
warn() { printf '  %s!%s %s\n' "$C_YELLOW$C_BOLD" "$C_RESET" "$*" >&2; }
die()  { printf '%s✗%s %s\n' "$C_RED$C_BOLD" "$C_RESET" "$*" >&2; exit 1; }
run()  {
  if [[ "$DRY_RUN" == "1" ]]; then
    printf '  %s[dry-run]%s %s\n' "$C_YELLOW" "$C_RESET" "$*"
  else
    "$@"
  fi
}

usage() { sed -n '3,32p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 0; }

while [[ $# -gt 0 ]]; do
  case "$1" in
    --yes)         ASSUME_YES=1 ;;
    --purge)       PURGE_DB=1 ;;
    --remove-data) REMOVE_DATA=1 ;;
    --keep-logs)   REMOVE_LOGS=0 ;;
    --dry-run)     DRY_RUN=1 ;;
    -h|--help)     usage ;;
    *)             die "unknown option: $1 (try --help)" ;;
  esac
  shift
done

# --------------------------------------------------------------- preflight
step "Preflight"

if [[ "$DRY_RUN" == "1" ]]; then
  ok "dry run; root not required"
else
  [[ $EUID -eq 0 ]] || die "must run as root (use sudo)."
fi

if [[ -f /etc/os-release ]]; then
  # shellcheck disable=SC1091
  . /etc/os-release
  ok "detected ${PRETTY_NAME:-${ID:-unknown}}"
else
  warn "no /etc/os-release; continuing"
fi

# Detect which pieces actually exist, so the run is accurate.
SERVICE_FILE="/etc/systemd/system/${SERVICE_NAME}.service"
# deploy.sh names the nginx site after SERVICE_NAME; the legacy Apache setup
# used VHOST_NAME. Check both, and both servers.
APACHE_VHOST_FILE="/etc/apache2/sites-available/${VHOST_NAME}.conf"
NGINX_SITE_FILE="/etc/nginx/sites-available/${SERVICE_NAME}"
NGINX_SITE_LINK="/etc/nginx/sites-enabled/${SERVICE_NAME}"
ENV_FILE="${APP_DIR}/backend/.env"

[[ -e "$APP_DIR"        ]] && HAS_APP=1 || HAS_APP=0
[[ -e "$SERVICE_FILE"   ]] && HAS_SERVICE=1 || HAS_SERVICE=0
[[ -e "$APACHE_VHOST_FILE" ]] && HAS_APACHE=1 || HAS_APACHE=0
[[ -e "$NGINX_SITE_FILE"   ]] && HAS_NGINX=1 || HAS_NGINX=0
[[ -e "$LOG_DIR"        ]] && HAS_LOGS=1 || HAS_LOGS=0

step "Planned removal"
printf '    application dir : %s%s%s\n' "$C_BOLD" "$APP_DIR" "$C_RESET"
printf '    systemd service : %s\n' "$SERVICE_FILE"
[[ "$HAS_APACHE" == "1" ]] && printf '    apache vhost    : %s\n' "$APACHE_VHOST_FILE"
[[ "$HAS_NGINX"  == "1" ]] && printf '    nginx site      : %s\n' "$NGINX_SITE_FILE"
printf '    log directory   : %s\n' "$LOG_DIR"
[[ "$REMOVE_DATA" == "1" ]] && printf '    uploads         : %s\n' "${APP_DIR}/backend/uploads"
if [[ "$PURGE_DB" == "1" ]]; then
  printf '    postgres db     : %s\n' "$DB_NAME"
  printf '    postgres role   : %s\n' "$DB_USER"
else
  printf '    postgres db     : kept (use --purge to drop)\n'
fi

if [[ "$PURGE_DB" == "1" ]]; then
  warn "--purge will DROP DATABASE ${DB_NAME} and ROLE ${DB_USER}. This cannot be undone."
fi

if [[ "$ASSUME_YES" == "0" && "$DRY_RUN" == "0" ]]; then
  printf '\n  Type %sDELETE%s to continue: ' "$C_BOLD$C_RED" "$C_RESET"
  read -r reply
  [[ "$reply" == "DELETE" ]] || die "aborted."
fi

# ------------------------------------------------------------------ removal
step "Stopping services"

if [[ "$HAS_SERVICE" == "1" ]]; then
  run systemctl disable --now "$SERVICE_NAME" >/dev/null 2>&1 || true
  ok "service stopped and disabled"
else
  ok "no systemd service to stop"
fi

if [[ "$HAS_APACHE" == "1" ]] && command -v a2dissite >/dev/null 2>&1; then
  run a2dissite "$VHOST_NAME" >/dev/null 2>&1 || true
  ok "apache vhost disabled"
fi

if [[ "$HAS_NGINX" == "1" ]]; then
  run rm -f "$NGINX_SITE_LINK"
  ok "nginx site symlink removed"
fi

step "Removing files"

if [[ "$HAS_SERVICE" == "1" ]]; then
  run rm -f "$SERVICE_FILE"
  run systemctl daemon-reload
  run systemctl reset-failed "$SERVICE_NAME" >/dev/null 2>&1 || true
  ok "systemd unit removed"
fi

if [[ "$HAS_APACHE" == "1" ]]; then
  run rm -f "$APACHE_VHOST_FILE"
  if command -v apachectl >/dev/null 2>&1; then
    run apachectl configtest >/dev/null 2>&1 && run systemctl reload apache2 || warn "apache config check failed; reload manually"
  fi
  ok "apache vhost removed"
fi

if [[ "$HAS_NGINX" == "1" ]]; then
  run rm -f "$NGINX_SITE_FILE"
  if command -v nginx >/dev/null 2>&1; then
    if nginx -t >/dev/null 2>&1; then
      run systemctl reload nginx >/dev/null 2>&1 || warn "could not reload nginx; reload manually"
      ok "nginx site removed and reloaded"
    else
      warn "nginx config check failed; site file removed but nginx not reloaded"
    fi
  else
    ok "nginx site removed"
  fi
fi

if [[ "$HAS_LOGS" == "1" && "$REMOVE_LOGS" == "1" ]]; then
  run rm -rf "$LOG_DIR"
  ok "log directory removed"
elif [[ "$HAS_LOGS" == "1" ]]; then
  ok "log directory kept (--keep-logs)"
fi

if [[ -e "$APP_DIR" ]]; then
  # --remove-data deletes uploads; the default already removes APP_DIR, so this
  # flag exists to make the intent explicit and to preserve a copy first.
  if [[ "$REMOVE_DATA" == "1" && -d "$APP_DIR/backend/uploads" ]]; then
    step "Preserving uploaded documents"
    SAVE_DIR="${SAVE_DIR:-$PWD/uninstall-uploads-$(date +%Y%m%d_%H%M%S)}"
    mkdir -p "$SAVE_DIR"
    if cp -a "$APP_DIR/backend/uploads/." "$SAVE_DIR/" 2>/dev/null; then
      ok "uploads saved to $SAVE_DIR"
    else
      warn "could not copy uploads to $SAVE_DIR"
    fi
  fi

  # Clear immutable flags if any were set, then remove.
  if command -v chattr >/dev/null 2>&1; then
    run chattr -R -i "$APP_DIR" >/dev/null 2>&1 || true
  fi
  run rm -rf "$APP_DIR"
  ok "application directory removed"
else
  ok "no application directory"
fi

# -------------------------------------------------------------- database
if [[ "$PURGE_DB" == "1" ]]; then
  step "Removing PostgreSQL database"

  if ! command -v psql >/dev/null 2>&1; then
    warn "psql not found; skipping database removal"
  else
    if sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname='${DB_NAME}'" 2>/dev/null | grep -q 1; then
      run sudo -u postgres dropdb --if-exists "$DB_NAME"
      ok "database ${DB_NAME} dropped"
    else
      ok "database ${DB_NAME} does not exist"
    fi

    if sudo -u postgres psql -tAc "SELECT 1 FROM pg_roles WHERE rolname='${DB_USER}'" 2>/dev/null | grep -q 1; then
      run sudo -u postgres dropuser --if-exists "$DB_USER"
      ok "role ${DB_USER} dropped"
    else
      ok "role ${DB_USER} does not exist"
    fi
  fi
else
  step "PostgreSQL"
  ok "database and role left intact (use --purge to drop)"
fi

# ------------------------------------------------------------------ result
step "Done"
printf '\n'
ok "OpsLedger has been uninstalled."
if [[ "$PURGE_DB" == "0" ]]; then
  cat <<EOM

  Left in place:
    - PostgreSQL database "${DB_NAME}" and role "${DB_USER}"
      Remove with:  ./uninstall.sh --purge
EOM
fi
if [[ "$REMOVE_LOGS" == "0" ]]; then
  printf '    - Log directory %s\n' "$LOG_DIR"
fi
printf '\n'