#!/usr/bin/env bash
# Gate: home page ingredient counts count recipes only (decision 356; ticket 2FI-834).
# Written by Claude chat; Claude Code runs it and pastes the whole output. Do not edit.
#   bash scripts/gate-home-counts.sh        (after npm ci)
set -u
fail=0
bad() { echo "FAIL: $1"; fail=1; }
ok() { echo "ok: $1"; }
BASE=50cb113b2abd4e222d8426f25c6e18200885a40a

echo "== 1. Starts from main @ $BASE"
git merge-base --is-ancestor "$BASE" HEAD 2>/dev/null && ok "HEAD descends from $BASE" || bad "HEAD does not descend from $BASE"

echo "== 2. Changed files are exactly the expected ones"
expected="CLAUDE.md
app/page.conformance.test.tsx
app/page.tsx
lib/mcp-client.conformance.test.ts
lib/mcp-client.ts
scripts/gate-home-counts.sh"
actual="$(git diff --name-only "$BASE"...HEAD | sort)"
[ "$actual" = "$expected" ] && ok "6 files" || { bad "changed files differ"; diff <(echo "$expected") <(echo "$actual"); }
[ -z "$(git status --porcelain --untracked-files=no)" ] && ok "working tree clean" || bad "uncommitted changes"

echo "== 3. Claude chat's files unchanged (SHA-256)"
check_sha() { local got; got="$(sha256sum "$2" | cut -d' ' -f1)"; [ "$got" = "$1" ] && ok "$2" || bad "$2: $got"; }
check_sha 69baff5561198eea3892fa4d97de9e3cb4c13407e13f7f062e8fbd44c03b8cde lib/mcp-client.conformance.test.ts
check_sha 7a24af3dcd9f13dc354da3c3f6ba68a119f7bd5a9fa8a82b6d316d20a281674b app/page.conformance.test.tsx

echo "== 4. CLAUDE.md names the new call"
grep -qF '`count_links({ type, sourceType? })`' CLAUDE.md && ok "tool line names sourceType" || bad "tool line missing \`count_links({ type, sourceType? })\`"
grep -qF "\`count_links({ type: 'Entity', sourceType: 'Recipe' })\`" CLAUDE.md && ok "home page line names sourceType Recipe" || bad "home page line missing"
grep -qF "\`count_links({ type: 'Entity' })\`" CLAUDE.md && bad "old home page call still in CLAUDE.md" || ok "old home page call gone"
grep -qF '`count_links({ type })`' CLAUDE.md && bad "old tool line still in CLAUDE.md" || ok "old tool line gone"

echo "== 5. Typecheck and build"
npx tsc --noEmit -p . >/tmp/gate-hc-tsc.log 2>&1 && ok "typecheck" || { bad "typecheck"; tail -20 /tmp/gate-hc-tsc.log; }
# Built in Netlify mode with placeholder values, so no credential or database is needed.
NETLIFY=true MCP_SERVER_URL=https://mcp.invalid MCP_API_KEY_READ=gate-placeholder \
  NEXT_TELEMETRY_DISABLED=1 npx next build >/tmp/gate-hc-build.log 2>&1 && ok "next build" || { bad "next build"; tail -30 /tmp/gate-hc-build.log; }

echo "== 6. Changed test files"
for f in 'lib/mcp-client.conformance.test.ts:21' 'app/page.conformance.test.tsx:5'; do
  file="${f%:*}"; n="${f##*:}"
  npx vitest run "$file" >/tmp/gate-hc-one.log 2>&1
  line="$(grep -E '^\s+Tests ' /tmp/gate-hc-one.log | tail -1 | sed 's/^ *//')"
  [ "$line" = "Tests  $n passed ($n)" ] && ok "$file: $line" || { bad "$file: '$line', expected $n passed"; grep -E '×|FAIL' /tmp/gate-hc-one.log | head; }
done

echo "== 7. Full suite: 292 passed"
npx vitest run >/tmp/gate-hc-all.log 2>&1
grep -E '^\s+Test Files ' /tmp/gate-hc-all.log | tail -1 | sed 's/^ *//'
line="$(grep -E '^\s+Tests ' /tmp/gate-hc-all.log | tail -1 | sed 's/^ *//')"; echo "$line"
[ "$line" = "Tests  292 passed (292)" ] && ok "292 of 292" || { bad "expected 'Tests  292 passed (292)'"; grep -E '×|FAIL' /tmp/gate-hc-all.log | head -20; }

echo
[ "$fail" -eq 0 ] && echo "GATE PASS" || { echo "GATE FAIL"; exit 1; }
