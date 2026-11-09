#!/usr/bin/env bash
set -euo pipefail
DIR="docs/agent/evidence/netfail"
mkdir -p "$DIR"

echo "=== DNS AUDIT ===" > "$DIR/dns_audit.txt"
for host in api.genioussonu.me auth.genioussonu.me app.genioussonu.me genioussonu.me iirewsgozaaznncczqba.supabase.co accounts.google.com; do
  echo "--- dig $host ---" >> "$DIR/dns_audit.txt"
  dig +all "$host" >> "$DIR/dns_audit.txt" 2>&1 || true
done

echo "=== CURL AUDIT ===" > "$DIR/curl_audit.txt"
for url in "https://api.genioussonu.me/healthz" \
           "https://api.genioussonu.me/api/auth/device/code" \
           "https://auth.genioussonu.me/auth/v1/health" \
           "https://app.genioussonu.me" \
           "https://iirewsgozaaznncczqba.supabase.co/auth/v1/health"; do
  echo "--- curl $url ---" >> "$DIR/curl_audit.txt"
  curl -Iv --connect-timeout 5 "$url" >> "$DIR/curl_audit.txt" 2>&1 || echo "CURL_FAILED: $?" >> "$DIR/curl_audit.txt"
done
