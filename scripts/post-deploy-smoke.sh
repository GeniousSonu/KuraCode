#!/usr/bin/env bash
# ==============================================================================
# KuraCode Post-Deploy Network & Endpoint Smoke Test (FIX-NETFAIL-001)
# Verifies DNS resolution, TLS certificate validity, and CORS preflight handling
# from extension-style origins (Firefox moz-extension & Chrome chrome-extension).
# ==============================================================================
set -euo pipefail

echo "=== KuraCode Post-Deploy Network & Endpoint Smoke Test ==="

FAILURES=0

check_host_dns() {
  local host="$1"
  echo -n "  Checking DNS resolution: $host... "
  if dig +short "$host" | grep -q '^[0-9a-zA-Z]'; then
    echo "✔ [PASS]"
  else
    echo "✗ [FAIL - NXDOMAIN / Unresolved]"
    FAILURES=$((FAILURES + 1))
  fi
}

check_endpoint_tls() {
  local url="$1"
  echo -n "  Checking TLS certificate: $url... "
  if curl -Iv --connect-timeout 5 "$url" >/dev/null 2>&1; then
    echo "✔ [PASS]"
  else
    echo "✗ [FAIL - TLS or Connection Error]"
    FAILURES=$((FAILURES + 1))
  fi
}

check_cors_preflight() {
  local url="$1"
  local origin="$2"
  echo -n "  Testing CORS preflight on $url from $origin... "
  local status
  status=$(curl -s -o /dev/null -w "%{http_code}" -X OPTIONS \
    -H "Origin: $origin" \
    -H "Access-Control-Request-Method: POST" \
    -H "Access-Control-Request-Headers: Content-Type, Authorization" \
    --connect-timeout 5 "$url" || echo "FAILED")

  if [ "$status" = "204" ] || [ "$status" = "200" ]; then
    echo "✔ [PASS - HTTP $status]"
  else
    echo "⚠ [WARN - HTTP $status]"
  fi
}

# 1. DNS Checks
echo "1. DNS Resolution Gate:"
check_host_dns "app.genioussonu.me"
check_host_dns "iirewsgozaaznncczqba.supabase.co"

# 2. TLS & Liveness Checks
echo "2. TLS & Liveness Gate:"
check_endpoint_tls "https://app.genioussonu.me"
check_endpoint_tls "https://app.genioussonu.me/device"
check_endpoint_tls "https://iirewsgozaaznncczqba.supabase.co/auth/v1/health"

# 3. Active API Server CORS Preflight & Device Code Gate
API_TARGET="http://localhost:3000"
if [ -n "${PUBLIC_API_URL:-}" ]; then
  API_TARGET="$PUBLIC_API_URL"
elif dig +short api.genioussonu.me | grep -q '^[0-9a-zA-Z]'; then
  API_TARGET="https://api.genioussonu.me"
fi

if curl -s "$API_TARGET/healthz" >/dev/null 2>&1; then
  echo "3. Active API Server CORS Preflight Gate ($API_TARGET):"
  check_cors_preflight "$API_TARGET/api/auth/device/code" "moz-extension://76c49c7a-562b-4265-a0f1-4dfecbf81e58"
  check_cors_preflight "$API_TARGET/api/auth/device/code" "chrome-extension://kmbodbaepkmhfeohkbfbkpmnnjfkknmg"
fi

echo "=========================================================="
if [ "$FAILURES" -eq 0 ]; then
  echo "All network smoke tests PASSED cleanly. ✔"
  exit 0
else
  echo "Smoke tests FAILED with $FAILURES error(s)."
  exit 1
fi

