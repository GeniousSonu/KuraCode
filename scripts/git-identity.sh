#!/usr/bin/env bash
# Pins this clone to the GeniousSonu GitHub account, for both commits and pushes.
#
#   bash scripts/git-identity.sh           set it up on this machine (repo-local config only)
#   bash scripts/git-identity.sh --check   verify; .husky/pre-push runs this before every push
#
# A machine can be signed in to several GitHub accounts, and `gh`'s own credential
# helper always answers with whichever one is active. The helper written here asks for
# GeniousSonu's token by name, so switching accounts for another project can't change
# who pushes this one.
set -euo pipefail

LOGIN="GeniousSonu"
NAME="SK SAHINUR ISLAM"
EMAIL="67267702+GeniousSonu@users.noreply.github.com"
SCOPE="credential.https://github.com"

if [ "${1:-}" != "--check" ]; then
  git config --local user.name "$NAME"
  git config --local user.email "$EMAIL"
  git config --local "$SCOPE.username" "$LOGIN"
  # The empty first entry drops helpers inherited from the global config.
  git config --local --replace-all "$SCOPE.helper" ""
  git config --local --add "$SCOPE.helper" \
    '!f() { [ "$1" = get ] || exit 0; t=$(gh auth token --hostname github.com --user '"$LOGIN"') || exit 1; printf "username='"$LOGIN"'\npassword=%s\n" "$t"; }; f'
fi

fail() {
  echo "✗ $1" >&2
  echo "  Pushes to GeniousSonu/KuraCode must come from the $LOGIN account." >&2
  echo "  Fix: bash scripts/git-identity.sh   (needs 'gh auth login' as $LOGIN once per machine)" >&2
  exit 1
}

actual_email=$(git config user.email || true)
[ "$actual_email" = "$EMAIL" ] || fail "Commits here are authored as '$actual_email'."

# Whose credentials would git actually use? Never print the token.
actual_login=$(printf 'protocol=https\nhost=github.com\n\n' | GIT_TERMINAL_PROMPT=0 git credential fill 2>/dev/null | sed -n 's/^username=//p')
[ "$actual_login" = "$LOGIN" ] || fail "Git would push as '${actual_login:-nobody}'."

echo "✔ Commits and pushes use $LOGIN"
