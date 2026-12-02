#!/usr/bin/env bash
# Gate: the applied-filters row (decisions 304, 305; ticket 2FI-824).
# Written by Claude chat; Claude Code runs it and pastes the whole output. Do not edit.
#   bash scripts/gate-applied-filters.sh        (after npm ci)
set -u
fail=0
bad() { echo "FAIL: $1"; fail=1; }
ok() { echo "ok: $1"; }
BASE=0495c31
BASE_FULL="$(git rev-parse "$BASE" 2>/dev/null)"

echo "== 1. Starts from main @ $BASE"
git merge-base --is-ancestor "$BASE" HEAD 2>/dev/null && ok "HEAD descends from $BASE_FULL" || bad "HEAD does not descend from $BASE"

echo "== 2. Changed files are exactly the expected ones"
expected="CLAUDE.md
components/AppliedFilters.conformance.test.tsx
components/AppliedFilters.tsx
components/HomePageClient.tsx
components/IngredientFilterPanel.tsx
components/SearchInput.tsx
lib/applied-filters.conformance.test.ts
lib/applied-filters.ts
scripts/gate-applied-filters.sh"
actual="$(git diff --name-only "$BASE"...HEAD | sort)"
[ "$actual" = "$expected" ] && ok "9 files" || { bad "changed files differ"; diff <(echo "$expected") <(echo "$actual"); }
[ -z "$(git status --porcelain --untracked-files=no)" ] && ok "working tree clean" || bad "uncommitted changes"

echo "== 3. Claude chat's files unchanged (SHA-256)"
check_sha() { local got; got="$(sha256sum "$2" | cut -d' ' -f1)"; [ "$got" = "$1" ] && ok "$2" || bad "$2: $got"; }
check_sha 553aadb364ff5d91d8e1ab14d7588f2879b8b2b5ca3551075be67ef6a4777e0f lib/applied-filters.conformance.test.ts
check_sha 63957a584661ee8ebfe1f87ed551b66b9204b31532bcff86f07e8afddb9f6018 components/AppliedFilters.conformance.test.tsx

echo "== 4. CLAUDE.md carries the briefed text"
grep -qF 'Applied filters show in one row under the recipe search box, on mobile and desktop, whenever a filter is applied: each filter is a button with its type and value that removes it, followed by "Clear all", which removes every filter and keeps the recipe search text (`components/AppliedFilters.tsx`, `lib/applied-filters.ts`, decisions 304 and 305). After a removal, focus moves to the next filter, else the previous one, else the recipe search box.' CLAUDE.md && ok "applied-filters paragraph" || bad "applied-filters paragraph missing"
[ "$(git diff "$BASE"...HEAD -- CLAUDE.md | grep -cE '^-[^-]')" -eq 0 ] && ok "CLAUDE.md: lines added only" || bad "CLAUDE.md: lines removed or changed"

echo "== 5. Typecheck and build"
npx tsc --noEmit -p . >/tmp/gate-af-tsc.log 2>&1 && ok "typecheck" || { bad "typecheck"; tail -20 /tmp/gate-af-tsc.log; }
# Built in Netlify mode with placeholder values, so no credential or database is needed
# and the result is the same in any environment. Pages are dynamic; the sitemap logs that
# the placeholder host is unreachable, which is its designed failure path.
NETLIFY=true MCP_SERVER_URL=https://mcp.invalid MCP_API_KEY_READ=gate-placeholder \
  NEXT_TELEMETRY_DISABLED=1 npx next build >/tmp/gate-af-build.log 2>&1 && ok "next build" || { bad "next build"; tail -30 /tmp/gate-af-build.log; }

echo "== 6. New tests"
for f in 'lib/applied-filters.conformance.test.ts:8' 'components/AppliedFilters.conformance.test.tsx:13'; do
  file="${f%:*}"; n="${f##*:}"
  npx vitest run "$file" >/tmp/gate-af-one.log 2>&1
  line="$(grep -E '^\s+Tests ' /tmp/gate-af-one.log | tail -1 | sed 's/^ *//')"
  [ "$line" = "Tests  $n passed ($n)" ] && ok "$file: $line" || { bad "$file: '$line', expected $n passed"; grep -E '×|FAIL' /tmp/gate-af-one.log | head; }
done

echo "== 7. Full suite: 289 passed"
npx vitest run >/tmp/gate-af-all.log 2>&1
grep -E '^\s+Test Files ' /tmp/gate-af-all.log | tail -1 | sed 's/^ *//'
line="$(grep -E '^\s+Tests ' /tmp/gate-af-all.log | tail -1 | sed 's/^ *//')"; echo "$line"
[ "$line" = "Tests  289 passed (289)" ] && ok "289 of 289" || { bad "expected 'Tests  289 passed (289)'"; grep -E '×|FAIL' /tmp/gate-af-all.log | head -20; }

echo
[ "$fail" -eq 0 ] && echo "GATE PASS" || { echo "GATE FAIL"; exit 1; }
