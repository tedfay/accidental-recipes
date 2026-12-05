#!/usr/bin/env bash
# Gate: the Enrichment details panel treats an absent enrichment as null (decision 387; ticket 2FI-841).
# Written by Claude chat; Claude Code runs it and pastes the whole output. Do not edit.
#   bash scripts/gate-enrichment-absent.sh        (after npm ci)
set -u
fail=0
bad() { echo "FAIL: $1"; fail=1; }
ok() { echo "ok: $1"; }
BASE=e8972be

echo "== 1. Starts from main @ $BASE"
git merge-base --is-ancestor "$BASE" HEAD 2>/dev/null && ok "HEAD descends from $BASE" || bad "HEAD does not descend from $BASE"

echo "== 2. Changed files are exactly the expected ones"
expected="app/recipes/[slug]/page.enrichment.conformance.test.tsx
app/recipes/[slug]/page.tsx
components/SignalZone.enrichment.conformance.test.tsx
components/SignalZone.tsx
scripts/gate-enrichment-absent.sh"
actual="$(git diff --name-only "$BASE"...HEAD | sort)"
[ "$actual" = "$expected" ] && ok "5 files" || { bad "changed files differ"; diff <(echo "$expected") <(echo "$actual"); }
[ -z "$(git status --porcelain --untracked-files=no)" ] && ok "working tree clean" || bad "uncommitted changes"

echo "== 3. Claude chat's files unchanged (SHA-256)"
check_sha() { local got; got="$(sha256sum "$2" | cut -d' ' -f1)"; [ "$got" = "$1" ] && ok "$2" || bad "$2: $got"; }
check_sha f9685018c99554d3461e9cc0f227ebb7ca40d8f74d118da7925727c63de75a81 'app/recipes/[slug]/page.enrichment.conformance.test.tsx'
check_sha 3835818e69e56a5d56eb6ed0275e323ac7bd2e2a7bf28c65aaf695d1bf109566 components/SignalZone.enrichment.conformance.test.tsx

echo "== 4. The two source edits are one line each"
for f in 'app/recipes/[slug]/page.tsx' components/SignalZone.tsx; do
  n="$(git diff --numstat "$BASE"...HEAD -- "$f" | awk '{print $1"+"$2}')"
  [ "$n" = "1+1" ] && ok "$f: 1 line changed" || bad "$f: changed lines $n, expected 1+1"
done

echo "== 5. Typecheck and build"
npx tsc --noEmit -p . >/tmp/gate-ea-tsc.log 2>&1 && ok "typecheck" || { bad "typecheck"; tail -20 /tmp/gate-ea-tsc.log; }
NETLIFY=true MCP_SERVER_URL=https://mcp.invalid MCP_API_KEY_READ=gate-placeholder \
  NEXT_TELEMETRY_DISABLED=1 npx next build >/tmp/gate-ea-build.log 2>&1 && ok "next build" || { bad "next build"; tail -30 /tmp/gate-ea-build.log; }

echo "== 6. New test files"
for f in 'components/SignalZone.enrichment.conformance.test.tsx:3' 'app/recipes/[slug]/page.enrichment.conformance.test.tsx:3'; do
  file="${f%:*}"; n="${f##*:}"
  npx vitest run "$file" >/tmp/gate-ea-one.log 2>&1
  line="$(grep -E '^\s+Tests ' /tmp/gate-ea-one.log | tail -1 | sed 's/^ *//')"
  [ "$line" = "Tests  $n passed ($n)" ] && ok "$file: $line" || { bad "$file: '$line', expected $n passed"; grep -E '×|FAIL' /tmp/gate-ea-one.log | head; }
done

echo "== 7. Full suite: 298 passed"
npx vitest run >/tmp/gate-ea-all.log 2>&1
grep -E '^\s+Test Files ' /tmp/gate-ea-all.log | tail -1 | sed 's/^ *//'
line="$(grep -E '^\s+Tests ' /tmp/gate-ea-all.log | tail -1 | sed 's/^ *//')"; echo "$line"
[ "$line" = "Tests  298 passed (298)" ] && ok "298 of 298" || { bad "expected 'Tests  298 passed (298)'"; grep -E '×|FAIL' /tmp/gate-ea-all.log | head -20; }

echo
[ "$fail" -eq 0 ] && echo "GATE PASS" || { echo "GATE FAIL"; exit 1; }
