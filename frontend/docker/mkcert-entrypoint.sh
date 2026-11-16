#!/bin/sh
set -eu

mkdir -p "$CAROOT" /certs

if [ ! -s /certs/cert.pem ] || [ ! -s /certs/key.pem ] || \
   [ ! -s /certs/rootCA.pem ] || [ ! -s "$CAROOT/rootCA-key.pem" ] || \
   [ "${TLS_REGENERATE:-0}" = "1" ]; then
  set -- localhost 127.0.0.1 ::1
  if [ -n "${TLS_DOMAIN:-}" ]; then
    set -- "$@" "$TLS_DOMAIN"
  fi
  if [ -n "${TLS_IP:-}" ]; then
    set -- "$@" "$TLS_IP"
  fi

  mkcert -cert-file /certs/cert.pem -key-file /certs/key.pem "$@"
  cp "$CAROOT/rootCA.pem" /certs/rootCA.pem
  chmod 644 /certs/cert.pem /certs/rootCA.pem
  chmod 600 /certs/key.pem
fi

printf 'TLS certificate: /certs/cert.pem\n'
printf 'Trust this CA on client devices: /certs/rootCA.pem\n'
