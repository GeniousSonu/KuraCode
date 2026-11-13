#!/bin/bash
set -e

# Configure KuraCode APT source repository for seamless package updates
KEYRING="/usr/share/keyrings/kuracode.gpg"
SOURCES_LIST="/etc/apt/sources.list.d/kuracode.list"

if [ -f "/opt/KuraCode/resources/kuracode.gpg" ]; then
  install -m 0644 /opt/KuraCode/resources/kuracode.gpg "$KEYRING" 2>/dev/null || true
fi

if [ ! -f "$SOURCES_LIST" ]; then
  echo "deb [signed-by=$KEYRING] https://packages.genioussonu.me/apt stable main" > "$SOURCES_LIST" 2>/dev/null || true
  chmod 0644 "$SOURCES_LIST" 2>/dev/null || true
fi
