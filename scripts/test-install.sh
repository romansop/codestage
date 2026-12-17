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
rc=0
out="$(node dist/cli.js check examples/demo.mdx 2>&1)" || rc=$?
echo "$out"
if [[ "$out" == *"not implemented yet"* ]]; then
  echo "(check is not implemented in this version; skipped)"
elif [ "$rc" -ne 0 ]; then
  echo "FAIL: check reported errors" >&2
  exit 1
fi

echo "== terminal (optional, node-pty)"
node -e "import('node-pty').then(() => console.log('terminal: available'), (e) => console.log('terminal: not available: ' + String(e.message).split('\\n')[0]))"

echo "PASS: installation from a fresh clone works"
