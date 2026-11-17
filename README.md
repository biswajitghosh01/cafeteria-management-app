<div align="center">

# Cafeteria Management Application

**Operations and finance in one console.**

Sales, purchases, payroll, a double-entry-style ledger, loans and
board-ready financial statements — for a small business that has outgrown
spreadsheets.

![Python](https://img.shields.io/badge/Python-3.12%2B-3776AB?logo=python&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=0f172a)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-2f66ad)

</div>

---

## Contents

- [Why this exists](#why-this-exists)
- [What's included](#whats-included)
- [Tech stack](#tech-stack)
- [Quick start](#quick-start)
- [Configuration](#configuration)
- [Customising the brand](#customising-the-brand)
- [Local development](#local-development)
- [Production deployment](#production-deployment)
- [Serving over HTTPS](#serving-over-https)
- [Data, security and backups](#data-security-and-backups)
- [Database and migrations](#database-and-migrations)
- [Project layout](#project-layout)
- [Scope and limitations](#scope-and-limitations)
- [Licence](#licence)
- [Acknowledgements](#acknowledgements)

---

## Why this exists

Most small businesses run on a tangle of spreadsheets: one for sales, one for
purchases, one for payroll, and a monthly scramble to produce a profit and loss
statement and a balance sheet that agree with each other.

OpsLedger replaces that tangle with a single system where every number is
recorded once and every report is derived from those records. Enter a sale, and
the revenue, GST, commission and receivable figures update themselves. Record a
loan repayment, and the interest lands in the profit and loss account while the
outstanding balance falls.

It is deliberately opinionated: one business, one set of books, a clear audit
trail, and no per-seat pricing games.

## What's included

### Financial statements that build themselves

- **Profit and loss** — revenue, purchases, gross profit, commission, compliance,
  other charges, fixed expenses, payroll and loan interest, with XLSX and PDF
  exports.
- **Balance sheet** — derived as of any date from ledger entries, open loans,
  net GST and cumulative retained earnings. Every line carries a note explaining
  where its figure came from.
- **Registers** — sales, purchases, expenses and salary registers as XLSX or PDF.

### A real ledger, not a list

- Assets, liabilities and equity held as individual entries rather than typed
  totals.
- Categories cover cash and bank, receivables, inventory, other current assets,
  property and equipment, payables, GST and owner capital.
- Entries can be archived instead of deleted, and archived entries drop out of
  every total without losing the history.

### Loans and repayments

- Track term loans, working capital, equipment and vehicle finance with lender,
  principal, rate, tenure and EMI.
- Repayments are split into principal and interest components. The outstanding
  balance is recomputed from the repayment history, and a loan closes itself once
  the principal is repaid.
- Interest flows into the profit and loss account as a finance cost.

### Payroll and people

- Employees, attendance, salary registers, statutory contributions (PF, ESI),
  advances, advance recovery and payslips.
- Payslips export as PDFs carrying the configured company name.

### Day to day

- Sales with TDS, GST and commission; purchases with input GST; fixed expenses.
- Document storage for supporting paperwork.
- Role-based access: administrators manage users, configuration and audit logs;
  counter operators see the operational screens.
- An audit log records who created, changed or deleted what.
- An admin console with health, application logs, server logs and user management.

### A workspace that looks like a product

- A single design system with a full colour scale derived from one brand colour.
- Keyboard-accessible throughout, with visible focus states and reduced-motion
  support.
- Responsive from a wide monitor down to a phone.
- Fully rebrandable: product name, company name, logo, favicon and colours are
  configuration, not code.

## Tech stack

| Layer     | Technology                                                     |
| --------- | -------------------------------------------------------------- |
| Frontend  | React 19, TypeScript, Vite, React Router, axios, lucide-react   |
| Backend   | FastAPI, SQLAlchemy 2 (async), Alembic, Pydantic v2, gunicorn   |
| Database  | PostgreSQL 16 (SQLite for zero-configuration development)       |
| Documents | ReportLab (PDF), openpyxl (XLSX)                                |
| Delivery  | Docker Compose (API, web, Postgres) with nginx and mkcert TLS    |

## Quick start

The container setup is the shortest path to a running instance. It builds the
images, starts PostgreSQL, creates the schema and seeds the first accounts.

```bash
cp .env.example .env      # then set SECRET_KEY and POSTGRES_PASSWORD
./docker-setup.sh
```

`docker-setup.sh` builds and starts the mkcert generator with the app, creating
TLS files in `deploy/certs/` automatically. Open <https://localhost:8443>.
Import `deploy/certs/rootCA.pem` into your device's trust store once to remove
the browser warning. Plain HTTP remains available at <http://localhost:8080>.
Set optional `TLS_DOMAIN` / `TLS_IP` values in `.env` before first startup to
include your LAN hostname or address in the certificate.

Sign in with the seeded administrator:

| Role          | Email               | Password      |
| ------------- | ------------------- | ------------- |
| Administrator | `admin@example.com` | `Admin@12345` |
| Counter       | `counter@example.com` | `Counter@12345` |

**Change both passwords immediately.** They are created only on the first start,
so changing them later has no effect on existing accounts — change them by
signing in.

### Managing the stack

```bash
./docker-setup.sh --check    # verify Docker and .env; changes nothing else
./docker-setup.sh --build    # build images without starting
./docker-setup.sh --logs     # follow logs
./docker-setup.sh --down     # stop, keeping the database
./docker-setup.sh --purge    # stop and delete containers and Docker volumes
```

### How the pieces fit

- **certgen** builds pinned mkcert in Docker and creates the local CA and TLS
  certificate on startup. The CA private key stays in a Docker volume.
- **web** (nginx) serves the built SPA over HTTP and HTTPS and proxies `/api/`
  to the API container, so the browser sees one origin and no CORS is needed.
- **api** runs gunicorn with uvicorn workers. `bootstrap_db.py` creates the
  schema once before any worker starts, avoiding a race between workers.
- **db** is PostgreSQL 16, with data in the `db_data` volume.
- Uploads and logs live in the `api_uploads` and `api_logs` volumes.

`GET /api/health` returns `{"status": "ok", ...}` once the API is ready.

## Configuration

Every setting is an environment variable. `.env.example` is the reference; copy
it to `.env` and edit.

### Required

| Variable            | Purpose                                    |
| ------------------- | ------------------------------------------ |
| `SECRET_KEY`        | Signs JWT access tokens. Rotate to log everyone out. |
| `POSTGRES_PASSWORD` | Password for the application's database role. |

Generate values with `openssl rand -hex 32` and `openssl rand -hex 24`.

### Product identity

| Variable             | Default                | Purpose                                  |
| -------------------- | ---------------------- | ---------------------------------------- |
| `APP_NAME`           | `OpsLedger API`        | API title in OpenAPI docs                |
| `COMPANY_NAME`       | `My Company`           | Printed on payslips and shown in the UI  |
| `VITE_PRODUCT_NAME`  | `OpsLedger`            | Product name in the interface and tab    |
| `VITE_COMPANY_NAME`  | `My Company`           | Trading name shown beside the product    |
| `VITE_COMPANY_ID`    | `default`              | Stable deployment id used in filenames   |
| `VITE_TITLE_MODIFIER`| `Operations & Finance` | Short descriptor under the product name  |

### Branding

| Variable                | Default                            | Purpose                     |
| ----------------------- | ---------------------------------- | --------------------------- |
| `VITE_PRIMARY_COLOR`    | `#4f46e5`                          | Drives the whole colour scale |
| `VITE_ACCENT_COLOR`     | `#f59e0b`                          | Decorative highlight        |
| `VITE_LOGO_URL`         | `/assets/logo.svg`                 | Sidebar and login logo      |
| `VITE_BRAND_IMAGE_URL`  | `/assets/logo.svg`                 | Login brand panel           |
| `VITE_FAVICON_URL`      | `/favicon.svg`                     | Browser tab icon            |

See [Customising the brand](#customising-the-brand) for the full walkthrough of
replacing the logo and matching the theme to it.

### Currency and locale

The app is currency-agnostic. These three variables drive every money amount,
number format and date in the UI, payslips and exports:

| Variable             | Default | Purpose                                   |
| -------------------- | ------- | ----------------------------------------- |
| `CURRENCY_CODE`      | `INR`   | ISO 4217 code (drives backend formatting) |
| `CURRENCY_SYMBOL`    | `₹`     | Symbol printed in PDFs and Excel exports  |
| `LOCALE`             | `en-IN` | BCP 47 tag for grouping and dates         |
| `VITE_CURRENCY_CODE` | `INR`   | ISO 4217 code used by the frontend        |
| `VITE_CURRENCY_LOCALE`| `en-IN`| BCP 47 locale used by the frontend        |

To retarget at another country, set these to that country's currency and locale
(for example `USD` / `$` / `en-US`) and rebuild the web image.

### Statutory rates and labels

Payroll deductions and sales tax are configuration, not code. The defaults
reproduce the Indian PF / ESI / GST / TDS regime; set a rate to `0` to disable
that component and rename labels to match another jurisdiction.

| Variable                    | Default  | Purpose                          |
| --------------------------- | -------- | -------------------------------- |
| `STAT_PF_EMPLOYEE_RATE`     | `0.12`   | Employee social contribution rate |
| `STAT_PF_EMPLOYER_RATE`     | `0.12`   | Employer social contribution rate |
| `STAT_PF_WAGE_CEILING`      | `15000`  | Wage ceiling for the contribution |
| `STAT_ESI_EMPLOYEE_RATE`    | `0.0075` | Employee insurance rate           |
| `STAT_ESI_EMPLOYER_RATE`    | `0.0325` | Employer insurance rate           |
| `STAT_ESI_GROSS_CEILING`    | `21000`  | Gross ceiling for insurance       |
| `STAT_WITHHOLDING_TAX_RATE` | `0.001`  | Withholding tax (e.g. TDS) rate   |
| `STAT_OUTPUT_TAX_RATE`      | `0.05`   | Output tax on sales (inclusive)   |
| `STAT_SERVICE_TAX_RATE`     | `0.18`   | Tax on services (inclusive)       |
| `LABEL_PF`                  | `PF`     | Payslip/report label for PF       |
| `LABEL_ESI`                 | `ESI`    | Payslip/report label for ESI      |
| `LABEL_WITHHOLDING_TAX`     | `TDS`    | Label for withholding tax         |
| `LABEL_OUTPUT_TAX`          | `GST`    | Label for output tax              |
| `LABEL_INCOME_TAX`          | `Income Tax` | Label for income tax          |

### Company details

`VITE_GSTIN`, `VITE_PAN`, `VITE_ADDRESS`, `VITE_CONTACT_EMAIL` and
`VITE_CONTACT_PHONE` are optional. Blank values are hidden rather than printed.

### Application

| Variable                     | Default       | Purpose                          |
| ---------------------------- | ------------- | -------------------------------- |
| `ENVIRONMENT`                | `production`  | `production` rejects placeholder databases |
| `DEBUG`                      | `false`       | FastAPI debug mode               |
| `ACCESS_TOKEN_EXPIRE_MINUTES`| `720`         | Session length                   |
| `LOG_LEVEL`                  | `INFO`        | Python log level                 |
| `WEB_CONCURRENCY`            | `2`           | Gunicorn workers per API container |
| `WEB_PORT`                   | `8080`        | Host port for the app            |
| `BACKEND_CORS_ORIGINS`       | `http://localhost:8080` | Must include the browser origin |
| `COMPOSE_PROJECT_NAME`       | `opsledger`   | Only change to run parallel instances |

> Changing `WEB_PORT` also requires updating `BACKEND_CORS_ORIGINS`, or browser
> requests will be rejected.

### Rebranding a running instance

Branding values are compiled into the frontend bundle, so a change needs an
image rebuild:

```bash
VITE_COMPANY_NAME="Acme Traders" \
VITE_PRODUCT_NAME="Acme Books" \
VITE_PRIMARY_COLOR="#0f5132" \
docker compose build web && docker compose up -d web
```

For the full logo and colour walkthrough, see
[Customising the brand](#customising-the-brand).

## Customising the brand

The app ships with a built-in OpsLedger logo (an indigo mark with an amber
data point, plus a wordmark). Everything in the interface is driven by
configuration, so a deployment can swap the logo and colours without editing
any component.

Everything below is configuration. No component needs editing.

### 1. Replace the logo

Three files control the logo. Drop your own artwork into
`frontend/public/assets/` and point the matching variables at it.

| File in `frontend/public/` | Variable               | Where it appears                                  |
| -------------------------- | ---------------------- | ------------------------------------------------- |
| `assets/logo.svg`          | `VITE_LOGO_URL`        | Sidebar header, sign-in card, login brand panel   |
| `assets/logo.svg`          | `VITE_BRAND_IMAGE_URL` | Reserved for a separate wide login artwork        |
| `favicon.svg`              | `VITE_FAVICON_URL`     | Browser tab icon                                  |

**Recommended artwork**

- **Format** — SVG where possible. It stays sharp at every size and is only a
  few kilobytes. PNG is fine; use a transparent background and export at 2× the
  display size (the sidebar logo renders at 38 px, the sign-in logo at about
  150 px wide).
- **Aspect ratio** — a wide wordmark around `4:1` works best in the sidebar and
  on the sign-in card. A square mark works best for the favicon.
- **Colour** — the sign-in panel places the logo on a white rounded card, so a
  dark logo reads well there. A light or white logo needs the card removed or a
  transparent variant supplied through `VITE_BRAND_IMAGE_URL`.

**Steps**

1. Copy your files into `frontend/public/assets/`, for example
   `frontend/public/assets/acme-logo.svg` and `frontend/public/favicon.svg`.
2. Set the variables in `.env`:

   ```bash
   VITE_LOGO_URL=/assets/acme-logo.svg
   VITE_BRAND_IMAGE_URL=/assets/acme-logo.svg
   VITE_FAVICON_URL=/favicon.svg
   ```

3. Rebuild and restart the web container:

   ```bash
   docker compose build web && docker compose up -d web
   ```

4. Hard-refresh the browser (the old logo and bundle are cached).

Paths are resolved relative to the site root, so a file in
`frontend/public/assets/` is served at `/assets/<filename>`. To load a logo from
another host, set an absolute URL instead.

### 2. Match the theme to the logo

The interface needs **one** colour from you: the primary. Everything else is
generated from it, so a theme that matches your logo is a one-line change.

`src/config/branding.config.ts` derives a full eleven-step scale from the
primary at runtime — the deep shade used for headings and the login gradient,
the mid tones used for buttons and active navigation, and the pale tints used
for badges, table row hovers and soft backgrounds. The accent colour is used
only for small decorative touches.

**Pick the colour from your logo.** Use any image editor, a browser colour
picker, or macOS Digital Color Meter. Choose the colour that reads as *the* brand
colour — usually the dominant fill, not a highlight or an outline.

**Or let the helper find it.** For an SVG logo, a zero-dependency script reads
the most common non-neutral fill and prints the lines to paste:

```bash
cd frontend
node scripts/theme.mjs public/assets/acme-logo.svg
```

```text
Logo:   acme-logo.svg
Primary: 0F5132

Add to .env:
VITE_PRIMARY_COLOR=0f5132
VITE_LOGO_URL=/assets/acme-logo.svg
VITE_BRAND_IMAGE_URL=/assets/acme-logo.svg
```

It ignores white, near-white and grey fills, so a logo with a white background
still resolves to the brand colour. For PNG or JPEG logos, pick the colour by
hand.

**Set the accent** to a colour that already appears in the logo — a metallic,
a secondary fill, or a tint of the primary. If the logo is single-colour, leave
the default; the accent is used sparingly enough that a neutral choice is fine.

```bash
VITE_PRIMARY_COLOR=0f5132
VITE_ACCENT_COLOR=d4a017
```

**Rebuild.**

```bash
docker compose build web && docker compose up -d web
```

Because the values are baked in at build time, a running container keeps its
original theme until the web image is rebuilt.

### 3. Check the result

A good theme keeps text readable on every surface. After rebuilding, check:

- The sidebar active item, primary buttons and tab underline all read clearly.
- Table row hover, badges and soft backgrounds are distinguishable from white.
- Body text still has strong contrast — the UI keeps text colours fixed to the
  slate neutral ramp, so only brand surfaces change.

If the primary is very light (for example a pale yellow), buttons will not have
enough contrast for white text. In that case either pick a deeper shade of the
same hue for `VITE_PRIMARY_COLOR`, or accept that the UI will fall back to the
default scale for text-bearing surfaces.

## Local development

### First-time setup

```bash
./setup.sh
```

This installs missing host tooling, creates `backend/.venv`, installs the Python
and frontend dependencies, generates `backend/.env` with a fresh `SECRET_KEY`, and
prints the commands to start both servers. Existing `.env` files and virtual
environments are preserved.

```bash
./setup.sh --check              # report what is missing; change nothing
./setup.sh --no-start           # prepare everything but do not launch servers
./setup.sh --backend-only       # skip frontend dependencies
./setup.sh --frontend-only      # skip backend setup
./setup.sh --postgres           # configure a local PostgreSQL database
```

### Run the two servers

```bash
# Terminal 1 — API
cd backend && source .venv/bin/activate
uvicorn app.main:app --reload --port 8000

# Terminal 2 — web
cd frontend && npm run dev
```

Open <http://localhost:5173>. API docs are at <http://localhost:8000/docs>.

### Python version

The pinned dependencies (`pydantic-core`, `asyncpg`) publish no wheels for Python
3.15, so `requirements.txt` installs on **Python 3.10 through 3.14**. On a machine
whose default `python3` is newer, `setup.sh` installs a supported interpreter via
Homebrew or the system package manager and uses it, rather than attempting a slow
source build.

```bash
./setup.sh --with-python
# or pick a version explicitly
PYTHON_BIN="$(brew --prefix python@3.13)/bin/python3.13" ./setup.sh
```

### Useful commands

```bash
cd frontend && npm run build      # production bundle
cd backend && alembic --version   # migrations tooling (see below)
```

## Production deployment

`./deploy.sh` provisions a fresh Ubuntu host: PostgreSQL, the Python virtualenv,
the built frontend, a systemd service and an Nginx site with an optional
Let's Encrypt certificate.

```bash
sudo ./deploy.sh --domain finance.example.com
sudo ./deploy.sh --domain 192.168.1.20 --no-ssl   # LAN or bare IP
sudo ./deploy.sh --no-web                         # API only on 127.0.0.1:8000
sudo ./deploy.sh --dry-run --domain finance.example.com
```

It installs to `/opt/opsledger` by default (override with `--app-dir`) and writes
the database password to `backend/.env`.

```bash
sudo ./uninstall.sh --dry-run   # show what would be removed
sudo ./uninstall.sh             # remove app, service and site; keep the database
sudo ./uninstall.sh --purge     # also drop the database and role
```

The database is preserved unless `--purge` is given. Uploads are deleted with the
application directory unless `--remove-data` is used, which saves a copy to
`./uninstall-uploads-<timestamp>` first.

### Updating an existing server

Prefer a reviewed Git pull followed by a rebuild:

```bash
cd /opt/opsledger
sudo -u www-data git pull --ff-only origin main

# only if backend dependencies changed
cd backend && .venv/bin/pip install -r requirements.txt

# only if frontend dependencies or code changed
cd ../frontend && npm ci --no-audit --no-fund && npm run build

cd .. && sudo systemctl restart opsledger-api
curl -fsS https://finance.example.com/api/health
```

Always take a database backup first:

```bash
sudo env POSTGRES_DB=opsledger bash deploy/scripts/backup.sh
```

Never run `git reset --hard` on a production server, and keep the pre-deployment
backup until the updated service has been verified.

## Serving over HTTPS

The app works fine over plain HTTP, but browsers are increasingly hostile to it:
clipboard, service workers, and any future geolocation or camera feature require
a **secure context**, and a login form that posts a password over `http://` is a
bad idea on anything other than a loopback address.

This section covers the three realistic ways to get there:

| Situation                                | Use                                    |
| ---------------------------------------- | -------------------------------------- |
| A real domain on a public server         | [Let's Encrypt](#option-a--lets-encrypt-real-domain) |
| LAN, a bare IP, or a staging box         | [mkcert](#option-b--mkcert-locally-trusted-certificates) |
| Quick local check only                   | [A self-signed cert](#option-c--self-signed-quick-and-dirty) |

The short version: **use Let's Encrypt when you can, and mkcert when you can't.**

### Option A — Let's Encrypt (real domain)

This is what `./deploy.sh` already does for you. If you passed `--domain
counter.example.com`, certbot obtained a certificate and Nginx was configured to
redirect HTTP to HTTPS. Nothing further is needed.

To renew manually, or to add a certificate to an existing host:

```bash
sudo apt-get install -y certbot python3-certbot-nginx
sudo certbot --nginx -d counter.example.com
sudo certbot renew --dry-run     # verify auto-renewal works
```

Certificates live in `/etc/letsencrypt/live/<domain>/` and auto-renew twice a day.
The Apache equivalent is `python3-certbot-apache`, already wired into
`deploy/scripts/deploy-ubuntu.sh`.

**Why not use this everywhere?** Let's Encrypt needs a public DNS record pointing
at the host and inbound port 80. A cafeteria running on `192.168.1.20` has
neither, and that is exactly the case mkcert solves.

### Option B — mkcert (locally trusted certificates)

mkcert creates a private certificate authority, installs it into the system and
browser trust stores, then issues certificates for any hostname you like —
including `localhost`, `127.0.0.1`, and made-up LAN names. Browsers show a normal
padlock with **no warning**, because the CA is trusted locally.

This is the right answer for a machine on the counter network, a demo laptop, or
a pre-production box where a real domain is not available.

#### 1. Install mkcert

```bash
# macOS
brew install mkcert
brew install nss          # only needed for Firefox

# Debian / Ubuntu
sudo apt-get install -y libnss3-tools
curl -JLO "https://dl.filippo.io/mkcert/latest?for=linux/amd64"
chmod +x mkcert-v*-linux-amd64
sudo mv mkcert-v*-linux-amd64 /usr/local/bin/mkcert

# Windows (PowerShell)
choco install mkcert
```

#### 2. Create and install the local CA

```bash
mkcert -install
```

This prints the CA root path (for example
`~/Library/Application Support/mkcert/rootCA.pem`) and adds it to the system and
Firefox trust stores. **Copy `rootCA.pem` to every device that will open the
app** and install it there too — that is what makes the certificate trusted on
the other machines, not just the one that generated it.

#### 3. Issue a certificate on the host

For a host-generated certificate (for example, for bare-metal Nginx), use:

```bash
# For the Docker Compose stack (recommended)
./scripts/ssl-mkcert.sh --domain counter.local --docker

# For a bare-metal Nginx install
./scripts/ssl-mkcert.sh --domain counter.local --nginx

# Just print the certificate, do not touch any config
./scripts/ssl-mkcert.sh --domain counter.local --print-only
```

It creates `deploy/certs/` containing `cert.pem`, `key.pem`, and the public
`rootCA.pem`. By default, certificates are valid for 10 years.

Doing it by hand instead:

```bash
mkdir -p deploy/certs
mkcert -cert-file deploy/certs/cert.pem \
       -key-file  deploy/certs/key.pem \
       counter.local localhost 127.0.0.1 ::1 192.168.1.20
```

#### 4a. Wire it into Docker Compose

The Docker Compose TLS override builds a certificate-generator stage from the
frontend Dockerfile. On its first start, it generates a certificate for
`localhost`, `127.0.0.1`, and `::1`; the web container waits for this to finish.
The setup script builds and starts this automatically:

```bash
./docker-setup.sh
```

You can also start it directly with Compose:

```bash
docker compose -f docker-compose.yml -f docker-compose.tls.yml up -d --build
```

The certificate and public CA are written to `deploy/certs/`; the CA private
key stays in a Docker-managed volume. To include a LAN hostname or IP, set
`TLS_DOMAIN` and/or `TLS_IP` in `.env` before first startup. Import
`deploy/certs/rootCA.pem` into the trust store on this machine and any client
devices, then open <https://localhost:8443> (or the value of `WEB_TLS_PORT`).
The original HTTP port remains available.

To regenerate the certificate after changing names, run
`TLS_REGENERATE=1 docker compose -f docker-compose.yml -f docker-compose.tls.yml run --rm certgen`,
then restart the web service. Keep the `mkcert_ca` volume: deleting it creates a
new CA, which must be trusted again on all client devices.

#### 4b. Wire it into a bare-metal Nginx install

`./deploy.sh` already writes a site config. Point it at the mkcert files:

```bash
sudo mkdir -p /etc/nginx/certs
sudo cp deploy/certs/cert.pem deploy/certs/key.pem /etc/nginx/certs/

sudo tee /etc/nginx/sites-available/opsledger-tls > /dev/null <<'NGINX'
server {
    listen 80;
    server_name counter.local;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    http2 on;
    server_name counter.local;

    ssl_certificate     /etc/nginx/certs/cert.pem;
    ssl_certificate_key /etc/nginx/certs/key.pem;
    ssl_protocols       TLSv1.2 TLSv1.3;

    add_header Strict-Transport-Security "max-age=31536000" always;

    root /opt/opsledger/frontend/dist;
    index index.html;

    location /api/ {
        proxy_pass http://127.0.0.1:8000/api/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 300s;
    }

    location / { try_files $uri $uri/ /index.html; }
}
NGINX

sudo ln -s /etc/nginx/sites-available/opsledger-tls /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

Note `X-Forwarded-Proto $scheme`: the API trusts it to build correct absolute
URLs, and the app's own links are same-origin, so no CORS change is required.

#### 5. Trust the CA on the other devices

Each counter tablet, phone, or office laptop needs the root CA once. For the
Docker setup, use `deploy/certs/rootCA.pem`; for host-generated certificates,
use the path printed by `mkcert -CAROOT`:

- **macOS** — double-click `rootCA.pem`, add it to the *login* or *System* keychain,
  then set it to **Always Trust** for SSL.
- **Windows** — `certutil -addstore -f Root rootCA.pem`
- **Linux** — `sudo cp rootCA.pem /usr/local/share/ca-certificates/mkcert.crt && sudo update-ca-certificates`
- **Firefox** — mkcert handles this automatically if `certutil` is installed; on
  another machine use *Settings → Privacy & Security → Certificates → Import*.
- **iOS / Android** — email the file to the device and install it as a
  configuration profile. On iOS also enable it under
  *Settings → General → About → Certificate Trust Settings*.

Without this step the site works but shows a warning on every other device, which
trains staff to click through warnings — worse than plain HTTP.

#### 6. Regenerating

mkcert certificates are files, not a running service. To rotate:

```bash
./scripts/ssl-mkcert.sh --domain counter.local --docker   # rewrites deploy/certs
docker compose restart web
```

mkcert certificates are valid for 10 years and 825 days respectively for the
browser limit; there is no renewal cron to forget about.

### Option C — Self-signed (quick and dirty)

Fine for a five-minute check. Every browser will warn, so it is not suitable for
anything staff use daily.

```bash
openssl req -x509 -newkey rsa:2048 -nodes -days 365 \
  -keyout deploy/certs/key.pem -out deploy/certs/cert.pem \
  -subj "/CN=counter.local" \
  -addext "subjectAltName=DNS:counter.local,IP:127.0.0.1"
```

Then wire the files in exactly as in Option B. The only difference is the
warning: users must click *Advanced → Proceed*.

### Choosing a port

The Docker stack publishes `WEB_PORT` (default 8080) for HTTP. Add a TLS port
in `.env`:

```bash
WEB_TLS_PORT=8443
```

and reference it in `BACKEND_CORS_ORIGINS` if the browser talks to the API on a
different origin:

```bash
BACKEND_CORS_ORIGINS=https://localhost:8443,http://localhost:8080
```

For a real deployment on 443, run the container with `NET_BIND_SERVICE` or map
`443:443`, and let the reverse proxy own the public ports.

### Verifying the setup

```bash
# Certificate chain and expiry
openssl s_client -connect localhost:8443 -servername counter.local </dev/null

# The app responds over TLS
curl -fsS https://localhost:8443/api/health

# HSTS is being sent
curl -sI https://localhost:8443 | grep -i strict-transport
```

If `curl` complains about the certificate, add `--cacert
deploy/certs/rootCA.pem` (or `--insecure` for a one-off check, never in a script
you keep).

### HTTPS troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| `ERR_CERT_AUTHORITY_INVALID` in Chrome | The mkcert root CA is not trusted on that machine | Install `rootCA.pem` and set it to Always Trust |
| Works on the host, warns on the tablet | Per-device trust store | Copy the CA to each device |
| `net::ERR_CERT_COMMON_NAME_INVALID` | Certificate issued for a different hostname | Re-run mkcert with the exact name users type, including `localhost` and the LAN IP |
| Redirect loop | Both HTTP and HTTPS blocks proxy `/api/` | Keep the proxy only in the TLS block |
| API builds `http://` URLs in exports | `X-Forwarded-Proto` not set | Add `proxy_set_header X-Forwarded-Proto $scheme;` |
| `413 Request Entity Too Large` on upload | TLS block missing `client_max_body_size` | Set it in the HTTPS `server` block, not just the HTTP one |

### HTTPS security notes

- Never commit `deploy/certs/` or any `*.pem` / `*.key`. `.gitignore` already
  covers this; verify before your first commit.
- mkcert's root CA is a real, trusted CA **on every machine where you run
  `mkcert -install`**. Treat `rootCA.pem`'s private key as a secret. Anyone with
  it can forge certificates for any site on those machines.
- For anything internet-facing with a real domain, prefer Let's Encrypt. A
  private CA has no revocation story and browsers cannot check it.
- Keep `Strict-Transport-Security` once you are sure HTTPS is stable; dropping it
  later means a downgrade window for existing visitors.

## Data, security and backups

- **Authentication** — JWT access tokens, hashed with bcrypt.
- **Authorisation** — an `admin` role for user and system management; a `counter`
  role for day-to-day operations. Admin-only screens are hidden from counter
  users in the UI and enforced by the API.
- **Audit trail** — every create, update and delete is recorded with the acting
  user, entity, timestamp and IP address.
- **Uploads** — documents are stored outside the source tree, in a Docker volume
  or a configured directory.
- **Secrets** — `.env` is git-ignored. Never commit it.

### Backups

Back up three things: the database, `backend/.env`, and the uploads directory.
Losing the database loses the books; losing `.env` loses the encryption key for
sessions and the database credentials.

```bash
# Database
sudo env POSTGRES_DB=opsledger bash deploy/scripts/backup.sh

# Docker stack
docker compose exec -T db pg_dump -U opsledger opsledger | gzip > backup.sql.gz
```

## Database and migrations

The API creates missing tables on startup using SQLAlchemy `create_all`. This is
sufficient for adding new tables, such as `ledger_entries`, `loans` and
`loan_repayments`.

It does **not** alter existing tables. Alembic is included for that: generate a
revision, review it, take a backup, apply it, and verify before restarting.

## Project layout

```text
backend/
  app/                 FastAPI application: models, schemas, routers, auth
  app/routers/         One module per domain (sales, ledger, loans, reports, ...)
  app/payslip.py       Payslip PDF generation
  migrations/          Alembic environment
  requirements.txt     Python dependencies
  Dockerfile           API image
  bootstrap_db.py      One-shot schema creation and seeding
  docker-entrypoint.sh Starts the API after bootstrapping
frontend/
  src/
    components/        Shared UI: layout, buttons, cards, tables, inputs
    config/            Branding configuration
    lib/               API client and formatting helpers
    pages/             One component per screen
    styles/globals.css The design system
  public/assets/       Logo and brand assets (logo.svg, mark.svg)
  scripts/theme.mjs    Derives the theme colour from an SVG logo
  Dockerfile           Multi-stage build: Vite build, mkcert, then nginx
  nginx.conf           Serves the SPA and proxies /api
  nginx-tls.conf       HTTPS server block with the security headers
  docker/mkcert-entrypoint.sh Generates TLS certificates in Docker
deploy/
  scripts/             Local setup, Ubuntu deployment, database backup
  systemd/             API service unit
  apache/              Apache virtual host
scripts/
  ssl-mkcert.sh        Issue a locally trusted certificate from the host
docker-compose.yml     Postgres + API + web
docker-compose.tls.yml mkcert generator, TLS config and certificate mounts
docker-setup.sh        Prepare .env, build and run the stack
```

## Scope and limitations

Stated plainly, so there are no surprises:

- **Single tenant.** One business per installation. There is no organisation
  switching or multi-company support.
- **Statutory model is India-shaped.** GST, TDS, PF and ESI are first-class
  concepts in the schema and the reports. Adapting to another jurisdiction means
  changing the models, the forms and the statements — the architecture supports
  it, but it is not a configuration flag.
- **No inventory valuation.** Purchases are treated as period costs. Cost of goods
  sold and stock valuation are out of scope.
- **The balance sheet is only as good as the ledger.** It is derived from what you
  enter. The app tells you when it does not balance and which side to correct, but
  it cannot invent missing entries.
- **Reports are a summary, not an audit opinion.** They reflect the records in the
  application and are not a substitute for review by a qualified accountant.
- **No built-in file sync or multi-branch consolidation.** Each installation is
  self-contained.

## Licence

Released under the MIT License. See [LICENSE.md](./LICENSE.md).

The MIT licence permits commercial use, modification and redistribution,
including resale, provided the copyright notice and permission notice are
included. If you intend to resell the software as-is without preserving those
notices, replace `LICENSE.md` with your own commercial licence before
distributing it.

## Acknowledgements

Built with FastAPI, SQLAlchemy, React, Vite, ReportLab and openpyxl. Bundled
fonts are DejaVu Sans (Bitstream Vera licence).
