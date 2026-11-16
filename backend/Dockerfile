# syntax=docker/dockerfile:1

FROM python:3.13-slim AS base

# Keep Python lean and predictable inside containers.
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

# curl is only needed for the container HEALTHCHECK.
RUN apt-get update \
 && apt-get install -y --no-install-recommends curl \
 && rm -rf /var/lib/apt/lists/*

# Install dependencies first so code changes do not bust this layer.
COPY requirements.txt ./
RUN pip install --upgrade pip \
 && pip install -r requirements.txt

# Application code.
COPY app ./app
COPY migrations ./migrations
COPY alembic.ini ./
COPY bootstrap_db.py docker-entrypoint.sh ./

# Run as an unprivileged user. /app/data holds uploads and logs, which are
# mounted as volumes at runtime, so it must be writable by this user.
RUN useradd --create-home --uid 10001 appuser \
 && chmod +x docker-entrypoint.sh \
 && mkdir -p /app/data/uploads /app/data/logs \
 && chown -R appuser:appuser /app

ENV HOST=0.0.0.0 \
    PORT=8000 \
    UPLOAD_ROOT=/app/data/uploads/documents \
    LOG_DIR=/app/data/logs

USER appuser

EXPOSE 8000

HEALTHCHECK --interval=10s --timeout=5s --start-period=25s --retries=5 \
  CMD curl -fsS "http://127.0.0.1:${PORT}/api/health" || exit 1

ENTRYPOINT ["./docker-entrypoint.sh"]

# bootstrap_db.py runs once via the entrypoint before any worker starts, so
# concurrent workers never race on CREATE TYPE.
CMD ["sh", "-c", "exec gunicorn app.main:app \
  --worker-class uvicorn.workers.UvicornWorker \
  --workers ${WEB_CONCURRENCY:-2} \
  --bind 0.0.0.0:${PORT} \
  --timeout 120 \
  --access-logfile - \
  --error-logfile -"]