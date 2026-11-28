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
| Delivery  | Docker Compose (API, web, Postgres), nginx and optional local mkcert TLS |

## Quick start

The Docker setup builds the images, starts PostgreSQL, creates the schema and
seeds the first accounts. Set unique values for each required secret, real
account emails and initial passwords in `.env`; do not use development
credentials in production.

```bash
cp .env.example .env
# Generate distinct random values and put them in the matching .env entries:
openssl rand -hex 32      # SECRET_KEY and POSTGRES_PASSWORD (run separately)
openssl rand -hex 24      # each initial password (run separately)
chmod 600 .env
./docker-setup.sh
```

`docker-setup.sh` is a local convenience: it starts the mkcert certificate
generator and serves <https://localhost:8443>. Import
`deploy/certs/rootCA.pem` into the local trust store to remove the browser
warning. HTTP is also available at <http://localhost:8080>. This locally trusted
certificate is not for public production use; see
[Production deployment](#production-deployment) for public TLS guidance.

Sign in with the administrator and counter credentials you set in `.env`.

Seed accounts are created only if they do not already exist. Changing these
environment values later does not change existing account passwords; update
those through the application's user-management screens.

### Managing the stack

```bash
./docker-setup.sh --check    # verify Docker and .env; changes nothing else
./docker-setup.sh --build    # build images without starting
./docker-setup.sh --logs     # follow logs
./docker-setup.sh --down     # stop, keeping the database
./docker-setup.sh --purge    # destructive: also deletes database/uploads/log volumes
```

### How the pieces fit

- **certgen** builds pinned mkcert in Docker and creates the local CA and TLS
  certificate on startup. The CA private key stays in a Docker volume.
- **web** (nginx) serves the built SPA over HTTP and proxies `/api/`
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
| `DEFAULT_ADMIN_EMAIL` | Initial administrator login email. |
| `DEFAULT_ADMIN_PASSWORD` | Strong initial password for the seeded administrator. |
| `DEFAULT_COUNTER_EMAIL` | Initial counter login email. |
| `DEFAULT_COUNTER_PASSWORD` | Strong initial password for the seeded counter account. |

Generate unique values with `openssl rand -hex 32` for the signing key and
`openssl rand -hex 24` for the database and each seed password. Production
startup rejects placeholder account emails, weak seed passwords, debug mode,
wildcard CORS and non-PostgreSQL databases.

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
| `ACCESS_TOKEN_EXPIRE_MINUTES`| `60`          | Session length                   |
| `LOG_LEVEL`                  | `INFO`        | Python log level                 |
| `WEB_CONCURRENCY`            | `2`           | Gunicorn workers per API container |
| `WEB_BIND_ADDRESS`           | `127.0.0.1`   | Keep loopback-only for production |
| `WEB_PORT`                   | `8080`        | Host port for the app            |
| `BACKEND_CORS_ORIGINS`       | `http://localhost:8080` | Must include the browser origin |
| `COMPOSE_PROJECT_NAME`       | `opsledger`   | Only change to run parallel instances |

> The default frontend and API are same-origin. Set `BACKEND_CORS_ORIGINS` only
> when the API is intentionally exposed on a separate origin.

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

Docker Compose is the supported production deployment method. The former
Ubuntu/systemd/Apache installation scripts have been removed; `setup.sh` remains
for local development.

### Configure and start

1. Install Docker Engine and the Docker Compose v2 plugin on the deployment host.
2. Create and secure the environment file:

   ```bash
   cp .env.example .env
   chmod 600 .env
   ```

   Set a unique `SECRET_KEY`, `POSTGRES_PASSWORD`, real administrator/counter
   emails and distinct seed passwords. Use random values, with at least 32
   characters for `SECRET_KEY`, 24 for `POSTGRES_PASSWORD` and 14 for each seed
   password.
   Do not use the development passwords or commit `.env`.
3. Validate the Compose configuration and start the services:

   ```bash
   docker compose config --quiet
   docker compose up -d --build
   docker compose ps
   ```

   The web port defaults to `127.0.0.1` only. Keep `WEB_BIND_ADDRESS` on
   loopback in production. The API and PostgreSQL are not published on host
   ports. Persistent database, upload and log data use named Docker volumes. Do
   not run `docker compose down --volumes` unless you intend to delete that data.
4. Put a TLS-terminating reverse proxy or managed load balancer in front of the
   web service. For a proxy on the same host, the default upstream is
   `http://127.0.0.1:8080`; preserve the original `Host`, `X-Forwarded-For` and
   `X-Forwarded-Proto` headers. The bundled nginx forwards the original HTTP or
   HTTPS scheme to the API. Configure publicly trusted certificates and their
   renewal at that proxy. If the API is deliberately exposed on a separate
   origin, set `BACKEND_CORS_ORIGINS` to the exact frontend origin.
5. Verify the deployment at the public HTTPS address and confirm backups can be
   restored before entering business data.

For subsequent application updates, take a database and upload backup first,
then run `docker compose pull db`, `docker compose build --pull` and
`docker compose up -d`. Check `docker compose ps` and
`docker compose logs --tail=100`. Keep the prior backup until the updated
application has been verified.

## Serving over HTTPS

The base Compose stack serves HTTP on a loopback-only port so a host reverse
proxy can terminate public TLS. The optional `docker-compose.tls.yml` overlay
uses mkcert for **local and trusted-device testing only**:

```bash
./docker-setup.sh
```

It generates a local CA and certificate in `deploy/certs/` and serves
`https://localhost:8443`. Install `deploy/certs/rootCA.pem` on each test device
that needs to trust the certificate. Keep the `mkcert_ca` Docker volume if you
want to retain that local CA. Do not use mkcert certificates for an internet-
facing deployment; use a publicly trusted certificate at the reverse proxy or
load balancer instead.

For local LAN testing only, set `WEB_BIND_ADDRESS=0.0.0.0` and add the LAN
hostname or IP to `TLS_DOMAIN` or `TLS_IP`. Restrict access with a firewall and
restore the loopback bind before production deployment.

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

Back up the database, the root `.env` file and the `api_uploads` Docker volume.
Store backups outside the repository, restrict access to them, encrypt off-host
copies and periodically test a restore. Losing `.env` loses the JWT signing key
and database credentials; rotating the signing key invalidates active tokens.

```bash
BACKUP_DIR="$HOME/opsledger-backups"
PROJECT_NAME="${COMPOSE_PROJECT_NAME:-$(sed -n 's/^COMPOSE_PROJECT_NAME=//p' .env | head -1)}"
PROJECT_NAME="${PROJECT_NAME:-opsledger}"
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
install -m 600 .env "$BACKUP_DIR/.env"

# Database
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB"' \
  | gzip > "$BACKUP_DIR/db-$(date +%F).sql.gz"

# Uploaded documents
docker run --rm \
  -v "${PROJECT_NAME}_api_uploads:/data:ro" \
  -v "$BACKUP_DIR:/backup" alpine:3.21 \
  tar -czf "/backup/uploads-$(date +%F).tar.gz" -C /data .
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
  Dockerfile           Multi-stage build: Vite, local mkcert certgen, nginx
  nginx.conf           Serves the SPA and proxies /api
  nginx-tls.conf       HTTPS server block with the security headers
  docker/mkcert-entrypoint.sh Generates TLS certificates in Docker
deploy/
  scripts/             Local setup and PostgreSQL backup helper
  certs/               Ignored local mkcert certificate artifacts
scripts/
  ssl-mkcert.sh        Local certificate helper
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
