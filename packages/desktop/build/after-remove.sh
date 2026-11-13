#!/bin/bash
if [ "$1" = "purge" ]; then
  rm -f /etc/apt/sources.list.d/kuracode.list 2>/dev/null || true
  rm -f /usr/share/keyrings/kuracode.gpg 2>/dev/null || true
fi
