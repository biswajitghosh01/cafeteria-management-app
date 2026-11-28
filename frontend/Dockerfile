# syntax=docker/dockerfile:1

# ---- build stage -----------------------------------------------------------
FROM node:22-alpine AS build

WORKDIR /app

# Install dependencies against the lockfile for reproducible builds.
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .

# Branding is compiled into the bundle, so these must be build args, not
# runtime environment variables. Defaults match branding.config.ts.
ARG VITE_COMPANY_ID=as-enterprises
ARG VITE_COMPANY_NAME="AS Enterprises"
ARG VITE_TITLE_MODIFIER="Operations Console"
ARG VITE_PRIMARY_COLOR=#0f2d52
ARG VITE_ACCENT_COLOR=#c9a227
ARG VITE_GSTIN=
ARG VITE_PAN=
ARG VITE_ADDRESS=
ARG VITE_CONTACT_EMAIL=
ARG VITE_CONTACT_PHONE=

ENV VITE_COMPANY_ID=$VITE_COMPANY_ID \
    VITE_COMPANY_NAME=$VITE_COMPANY_NAME \
    VITE_TITLE_MODIFIER=$VITE_TITLE_MODIFIER \
    VITE_PRIMARY_COLOR=$VITE_PRIMARY_COLOR \
    VITE_ACCENT_COLOR=$VITE_ACCENT_COLOR \
    VITE_GSTIN=$VITE_GSTIN \
    VITE_PAN=$VITE_PAN \
    VITE_ADDRESS=$VITE_ADDRESS \
    VITE_CONTACT_EMAIL=$VITE_CONTACT_EMAIL \
    VITE_CONTACT_PHONE=$VITE_CONTACT_PHONE

RUN npm run build

# ---- build mkcert for local TLS --------------------------------------------
FROM golang:1.24-alpine AS mkcert-build

RUN CGO_ENABLED=0 go install filippo.io/mkcert@v1.4.4

# ---- local TLS certificate generator ---------------------------------------
FROM alpine:3.21 AS certgen

COPY --from=mkcert-build /go/bin/mkcert /usr/local/bin/mkcert
COPY docker/mkcert-entrypoint.sh /usr/local/bin/mkcert-entrypoint
RUN chmod +x /usr/local/bin/mkcert-entrypoint

ENV CAROOT=/var/lib/mkcert
ENTRYPOINT ["/usr/local/bin/mkcert-entrypoint"]

# ---- runtime stage ---------------------------------------------------------
FROM nginx:stable-alpine AS runtime

# The API base URL is baked into the bundle as "/api"; nginx routes it to the
# backend container, so no CORS is needed in the default single-origin setup.
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=10s --timeout=5s --start-period=5s --retries=5 \
  CMD wget -q -O /dev/null http://127.0.0.1/ || exit 1