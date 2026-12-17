#!/usr/bin/env bash
# Installation test (P0-T10, A-19): clone the repository into an empty folder,
# run npm install (which builds), then run the installed command.
# Usage: scripts/test-install.sh [repository path or URL]
# The test uses the committed state: commit your changes first.
set -euo pipefail

src="${1:-$(git rev-parse --show-toplevel)}"
work="$(mktemp -d "${TMPDIR:-/tmp}/codestage-install.XXXXXX")"
trap 'rm -rf "$work"' EXIT

echo "== clone $src"
git clone --quiet "$src" "$work/codestage"
cd "$work/codestage"

echo "== npm install (builds through the prepare script)"
npm install --no-audit --no-fund --loglevel=error

echo "== codestage --version"
version_out="$(node dist/cli.js --version)"
echo "$version_out"
commit="$(git rev-parse --short=12 HEAD)"
if [[ "$version_out" != *"$commit"* ]]; then
  echo "FAIL: --version does not print the commit $commit" >&2
  exit 1
fi

echo "== codestage --help"
node dist/cli.js --help >/dev/null

echo "== codestage check examples/demo.mdx"
node dist/cli.js check examples/demo.mdx

echo "== codestage init, check, and present mode in an empty folder"
empty="$work/first-demo"
mkdir -p "$empty"
(
  cd "$empty"
  node "$work/codestage/dist/cli.js" init demo.mdx
  grep -qx '.codestage/' .gitignore || { echo "FAIL: init did not add .codestage/ to .gitignore" >&2; exit 1; }
  node "$work/codestage/dist/cli.js" check demo.mdx
  log="$empty/present.log"
  node "$work/codestage/dist/cli.js" demo.mdx --no-open >"$log" 2>&1 &
  pid=$!
  url=""
  for _ in $(seq 1 100); do
    url="$(grep -oE 'http://127\.0\.0\.1:[0-9]+/\?t=[0-9a-f]{32}' "$log" | head -1 || true)"
    [ -n "$url" ] && break
    sleep 0.1
  done
  if [ -z "$url" ]; then
    kill "$pid" 2>/dev/null || true
    echo "FAIL: present mode printed no address:" >&2
    cat "$log" >&2
    exit 1
  fi
  page="$(curl -s -c "$empty/cookies" -L "$url")"
  kill "$pid"
  wait "$pid" 2>/dev/null || true
  if [[ "$page" != *'<div id="root">'* ]]; then
    echo "FAIL: present mode did not serve the page" >&2
    exit 1
  fi
  echo "present mode: served the page at ${url%%\?*}"
)

echo "== terminal (optional, node-pty)"
node -e "import('node-pty').then(() => console.log('terminal: available'), (e) => console.log('terminal: not available: ' + String(e.message).split('\\n')[0]))"

echo "PASS: installation from a fresh clone works"
