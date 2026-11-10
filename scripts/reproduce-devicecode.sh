#!/usr/bin/env bash
set -e
OUT_DIR="docs/agent/evidence/devicecode"
mkdir -p "$OUT_DIR"

echo "=== DNS AUDIT ===" > "$OUT_DIR/dns_audit.txt"
for host in app.genioussonu.me api.genioussonu.me; do
  echo "--- dig $host ---" >> "$OUT_DIR/dns_audit.txt"
  dig +all "$host" >> "$OUT_DIR/dns_audit.txt" 2>&1 || true
done

echo "=== CURL AUDIT ===" > "$OUT_DIR/curl_audit.txt"
ORIGINS=(
  "moz-extension://00000000-0000-4000-8000-000000000000"
  "chrome-extension://abcdefghijklmnopabcdefghijklmnop"
)

TARGETS=(
  "https://app.genioussonu.me/api/auth/device/code"
  "https://api.genioussonu.me/api/auth/device/code"
)

for target in "${TARGETS[@]}"; do
  for orig in "${ORIGINS[@]}"; do
    echo "==========================================" >> "$OUT_DIR/curl_audit.txt"
    echo "TARGET: $target" >> "$OUT_DIR/curl_audit.txt"
    echo "ORIGIN: $orig" >> "$OUT_DIR/curl_audit.txt"
    echo "--- OPTIONS Preflight ---" >> "$OUT_DIR/curl_audit.txt"
    curl -iv -X OPTIONS "$target" \
      -H "Origin: $orig" \
      -H "Access-Control-Request-Method: POST" \
      -H "Access-Control-Request-Headers: content-type" \
      --max-time 5 >> "$OUT_DIR/curl_audit.txt" 2>&1 || true

    echo "--- POST Body ---" >> "$OUT_DIR/curl_audit.txt"
    curl -iv -X POST "$target" \
      -H "Origin: $orig" \
      -H "Content-Type: application/json" \
      -d '{"codeChallenge":"test_challenge","clientName":"AuditClient"}' \
      --max-time 5 >> "$OUT_DIR/curl_audit.txt" 2>&1 || true
  done
done

echo "Done reproducing devicecode connectivity."
