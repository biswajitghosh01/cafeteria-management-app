#!/usr/bin/env bash
#
# ssl-mkcert.sh — issue a locally trusted TLS certificate with mkcert.
#
# mkcert creates a private CA, installs it into the system and browser trust
# stores, then signs a certificate for any hostname you like — including LAN
# names and bare IPs that Let's Encrypt cannot issue for. Browsers show a normal
# padlock with no warning on any machine where the CA is installed.
#
# Full instructions: SSL-SETUP.md
#
# Usage:
#   ./scripts/ssl-mkcert.sh --domain counter.local              # certs only
#   ./scripts/ssl-mkcert.sh --domain counter.local --docker     # + compose wiring
#   ./scripts/ssl-mkcert.sh --domain counter.local --nginx      # + nginx site
#   ./scripts/ssl-mkcert.sh --domain counter.local --print-only # print, change nothing
#   ./scripts/ssl-mkcert.sh --ca-only                          # just install the CA
#   -h, --help                                                 # show this help
#
# Options:
#   --domain <name>     Hostname for the certificate. Repeatable.
#                       Defaults to: counter.local localhost 127.0.0.1 ::1
#   --ip <addr>         Extra IP address for the SAN list. Repeatable.
#   --days <n>          Validity in days (default: 3650).
#   --out <dir>         Output directory (default: deploy/certs).
#   --docker            Write an HTTPS nginx config for the Docker stack.
#   --nginx             Write an Nginx site config for a bare-metal install.
#   --print-only        Print the certificate paths; touch no config.
#   --ca-only           Install the mkcert CA and exit.
#   --no-install-ca     Do not run `mkcert -install`.
#
set -Eeuo pipefail

cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."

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

usage() { sed -n '3,28p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 0; }

# ---------------------------------------------------------------- arguments
DOMAINS=()
IPS=()
DAYS=3650
OUT_DIR="deploy/certs"
MODE=""
INSTALL_CA=1
CA_ONLY=0
PRINT_ONLY=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --domain)     DOMAINS+=("${2:?--domain needs a value}"); shift 2 ;;
    --ip)         IPS+=("${2:?--ip needs a value}"); shift 2 ;;
    --days)       DAYS="${2:?--days needs a value}"; shift 2 ;;
    --out)        OUT_DIR="${2:?--out needs a value}"; shift 2 ;;
    --docker)     MODE="docker"; shift ;;
    --nginx)      MODE="nginx"; shift ;;
    --print-only) PRINT_ONLY=1; shift ;;
    --ca-only)    CA_ONLY=1; shift ;;
    --no-install-ca) INSTALL_CA=0; shift ;;
    -h|--help)    usage ;;
    *)            die "unknown option: $1 (try --help)" ;;
  esac
done

if [[ ${#DOMAINS[@]} -eq 0 ]]; then
  DOMAINS=(counter.local localhost)
fi

# ---------------------------------------------------------------- preflight
step "Preflight"

command -v mkcert >/dev/null 2>&1 || die "mkcert is not installed. See SSL-SETUP.md, section 'Option B'."
ok "mkcert $(mkcert -version 2>/dev/null | head -1)"

if [[ "$INSTALL_CA" == "1" ]]; then
  if mkcert -CAROOT >/dev/null 2>&1; then
    ok "local CA present at $(mkcert -CAROOT)"
  else
    warn "No local CA yet; running 'mkcert -install'"
  fi
fi

# ---------------------------------------------------------------- install CA
if [[ "$INSTALL_CA" == "1" ]]; then
  step "Installing the local certificate authority"
  mkcert -install
  ok "CA installed into the system and browser trust stores"
  warn "Copy $(mkcert -CAROOT)/rootCA.pem to every other device and install it there too."
fi

if [[ "$CA_ONLY" == "1" ]]; then
  printf '\n%sCA installation complete.%s\n' "$C_BOLD" "$C_RESET"
  printf 'Root CA: %s\n' "$(mkcert -CAROOT)/rootCA.pem"
  exit 0
fi

# ---------------------------------------------------------------- issue cert
CERT_FILE="${OUT_DIR}/cert.pem"
KEY_FILE="${OUT_DIR}/key.pem"

step "Issuing a certificate"
printf '  domains : %s\n' "${DOMAINS[*]}"
[[ ${#IPS[@]} -gt 0 ]] && printf '  ips     : %s\n' "${IPS[*]}"
printf '  validity: %s days\n' "$DAYS"

mkdir -p "$OUT_DIR"

# mkcert 1.4.4+ supports -days; older builds silently ignore it, so warn rather
# than fail if the installed version is older.
MKCERT_ARGS=(-cert-file "$CERT_FILE" -key-file "$KEY_FILE")
if mkcert -help 2>&1 | grep -q -- '-days'; then
  MKCERT_ARGS+=(-days "$DAYS")
else
  warn "This mkcert build has no -days flag; using its default validity."
fi

MKCERT_ARGS+=("${DOMAINS[@]}")
if [[ ${#IPS[@]} -gt 0 ]]; then
  MKCERT_ARGS+=("${IPS[@]}")
fi

mkcert "${MKCERT_ARGS[@]}"

[[ -s "$CERT_FILE" && -s "$KEY_FILE" ]] || die "mkcert did not produce $CERT_FILE and $KEY_FILE"
chmod 600 "$KEY_FILE"
cp "$(mkcert -CAROOT)/rootCA.pem" "${OUT_DIR}/rootCA.pem"
chmod 644 "${OUT_DIR}/rootCA.pem"
ok "Certificate written to $CERT_FILE"
ok "Private key written to $KEY_FILE"
ok "Public CA certificate written to ${OUT_DIR}/rootCA.pem"

# ---------------------------------------------------------------- outputs
if [[ "$PRINT_ONLY" == "1" ]]; then
  printf '\n%sCertificate details%s\n' "$C_BOLD" "$C_RESET"
  openssl x509 -in "$CERT_FILE" -noout -subject -dates -ext subjectAltName 2>/dev/null || true
  exit 0
fi

case "$MODE" in
  docker)
    step "Writing Docker HTTPS nginx config"
    cat > frontend/nginx-tls.conf <<'NGINX'
# =============================================================================
# OpsLedger — HTTPS site for the Docker Compose stack
#
# Generated by scripts/ssl-mkcert.sh and mounted as an additional Nginx
# server block by docker-compose.tls.yml. HTTP remains available on port 80.
#
# Certificates are mounted read-only at /etc/nginx/certs/ inside the container.
# =============================================================================
server {
    listen 443 ssl;
    http2 on;
    server_name _;

    ssl_certificate     /etc/nginx/certs/cert.pem;
    ssl_certificate_key /etc/nginx/certs/key.pem;
    ssl_protocols       TLSv1.2 TLSv1.3;
    ssl_ciphers         HIGH:!aNULL:!MD5;
    ssl_session_cache   shared:SSL:10m;
    ssl_session_timeout 1d;

    # NOTE: add_header is not inherited by a location block that declares its
    # own, so the security headers are repeated wherever they are needed.
    add_header Strict-Transport-Security "max-age=31536000" always;
    add_header X-Content-Type-Options nosniff always;
    add_header X-Frame-Options SAMEORIGIN always;
    add_header Referrer-Policy strict-origin-when-cross-origin always;

    root /usr/share/nginx/html;
    index index.html;

    # Documents are uploaded through the API.
    client_max_body_size 25m;

    gzip on;
    gzip_types text/plain text/css application/javascript application/json
               image/svg+xml application/wasm;
    gzip_min_length 1024;

    # Vite emits content-hashed filenames here, so they can be cached forever.
    location /assets/ {
        add_header X-Content-Type-Options nosniff always;
        add_header Cache-Control "public, max-age=31536000, immutable" always;
        try_files $uri =404;
    }

    # Proxy the API. The trailing slash on proxy_pass strips the /api/ prefix.
    location /api/ {
        proxy_pass http://api:8000/api/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        # Tell the API the original request was HTTPS, so any absolute URL it
        # generates (PDF exports, redirects) uses the correct scheme.
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 300s;
        proxy_send_timeout 300s;
        proxy_request_buffering off;
    }

    # SPA history fallback.
    location / {
        try_files $uri $uri/ /index.html;
    }
}
NGINX
    ok "Wrote frontend/nginx-tls.conf"

    printf '\n  %sNext steps%s\n' "$C_BOLD" "$C_RESET"
    cat <<'STEPS'
  1. Start the stack with the TLS override:

       docker compose -f docker-compose.yml -f docker-compose.tls.yml up -d

  2. Open https://localhost:${WEB_TLS_PORT:-8443}

  HTTP remains available on ${WEB_PORT:-8080}. Certificates and private keys
  stay on the host and are mounted read-only; they are not baked into an image.
STEPS
    ;;

  nginx)
    step "Writing an Nginx site config"
    SITE="deploy/nginx-opsledger-tls.conf"
    cat > "$SITE" <<NGINX
# =============================================================================
# OpsLedger — HTTPS site for a bare-metal Nginx install
#
# Generated by scripts/ssl-mkcert.sh for ${DOMAINS[*]}.
# Copy the certificates, then enable this site.
# =============================================================================
server {
    listen 80;
    server_name ${DOMAINS[*]};
    return 301 https://\$host\$request_uri;
}

server {
    listen 443 ssl;
    http2 on;
    server_name ${DOMAINS[*]};

    ssl_certificate     ${OUT_DIR}/cert.pem;
    ssl_certificate_key ${OUT_DIR}/key.pem;
    ssl_protocols       TLSv1.2 TLSv1.3;
    ssl_session_cache   shared:SSL:10m;
    ssl_session_timeout 1d;

    add_header Strict-Transport-Security "max-age=31536000" always;
    add_header X-Content-Type-Options nosniff always;
    add_header X-Frame-Options SAMEORIGIN always;
    add_header Referrer-Policy strict-origin-when-cross-origin always;

    root /opt/opsledger/frontend/dist;
    index index.html;
    client_max_body_size 25m;

    location /assets/ {
        add_header Cache-Control "public, max-age=31536000, immutable" always;
        try_files \$uri =404;
    }

    location /api/ {
        proxy_pass http://127.0.0.1:8000/api/;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_read_timeout 300s;
        proxy_send_timeout 300s;
        proxy_request_buffering off;
    }

    location / { try_files \$uri \$uri/ /index.html; }
}
NGINX
    ok "Wrote $SITE"

    printf '\n  %sNext steps%s\n' "$C_BOLD" "$C_RESET"
    cat <<'STEPS'
  1. Install the site config:

       sudo cp deploy/nginx-opsledger-tls.conf \\
              /etc/nginx/sites-available/opsledger-tls
       sudo ln -s /etc/nginx/sites-available/opsledger-tls \\
                  /etc/nginx/sites-enabled/

  2. Test and reload:

       sudo nginx -t && sudo systemctl reload nginx

  3. Open https://<one of your domains>
STEPS
    ;;

  *)
    printf '\n  %sCertificate files%s\n' "$C_BOLD" "$C_RESET"
    printf '    cert : %s\n' "$CERT_FILE"
    printf '    key  : %s\n' "$KEY_FILE"
    printf '\n  See SSL-SETUP.md for how to wire these into Nginx or Docker.\n'
    ;;
esac

printf '\n%sRemember:%s deploy/certs/ is private. Never commit it.\n' "$C_BOLD" "$C_RESET"