#!/usr/bin/env bash
# Gate: ingredient panel grouping and Return key (decisions 299, 300, 303) and the search
# placeholder (decision 301). Revised for decision 303 at review.
# Written by Claude chat; Claude Code runs it and pastes the whole output. Do not edit.
#   bash scripts/gate-ingredient-return.sh        (after npm ci)
set -u
fail=0
bad() { echo "FAIL: $1"; fail=1; }
ok() { echo "ok: $1"; }
BASE=f0efe0a
BASE_FULL="$(git rev-parse "$BASE" 2>/dev/null)"

echo "== 1. Starts from main @ $BASE"
git merge-base --is-ancestor "$BASE" HEAD 2>/dev/null && ok "HEAD descends from $BASE_FULL" || bad "HEAD does not descend from $BASE"

echo "== 2. Changed files are exactly the expected ones"
expected="CLAUDE.md
components/IngredientFilterPanel.conformance.test.tsx
components/IngredientFilterPanel.tsx
components/SearchInput.conformance.test.tsx
components/SearchInput.tsx
lib/ingredient-filter.conformance.test.ts
lib/ingredient-filter.ts
scripts/gate-ingredient-return.sh"
actual="$(git diff --name-only "$BASE"...HEAD | sort)"
[ "$actual" = "$expected" ] && ok "8 files" || { bad "changed files differ"; diff <(echo "$expected") <(echo "$actual"); }
[ -z "$(git status --porcelain --untracked-files=no)" ] && ok "working tree clean" || bad "uncommitted changes"

echo "== 3. Claude chat's files unchanged (SHA-256)"
check_sha() { local got; got="$(sha256sum "$2" | cut -d' ' -f1)"; [ "$got" = "$1" ] && ok "$2" || bad "$2: $got"; }
check_sha fc1a9feda366d63454836700b27580ed5541ad040f6751d368137bdae63ab168 lib/ingredient-filter.conformance.test.ts
check_sha 3932779e1ac800dba5bccd6cf67a66436237462aca5e6c35e8d7f248e7092587 components/IngredientFilterPanel.conformance.test.tsx
check_sha 63b284b4fe09d895271c52b3e31f2c1dd2247c5c821cd9642f15326385381f7a components/SearchInput.conformance.test.tsx

echo "== 4. CLAUDE.md carries the briefed text"
grep -qF 'The ingredient box narrows the list to ingredients whose name or alternate name contains the text. Return selects the ingredient whose name or alternate name is typed exactly, or the only one whose name or alternate name contains the text; otherwise a message says how many match or that none does (`lib/ingredient-filter.ts`, decisions 300 and 303). Category names match the order list in that file ignoring case, spaces and underscores, and a category not on the list follows the listed ones (decision 299).' CLAUDE.md && ok "browse by ingredient paragraph (decision 303 text)" || bad "browse by ingredient paragraph missing"
grep -qF 'The ingredient box narrows the list as you type.' CLAUDE.md && bad "decision 300 paragraph still present" || ok "decision 300 paragraph replaced"
[ "$(git diff "$BASE"...HEAD -- CLAUDE.md | grep -cE '^-[^-]')" -eq 0 ] && ok "CLAUDE.md: lines added only" || bad "CLAUDE.md: lines removed or changed"

echo "== 5. Typecheck and build"
npx tsc --noEmit -p . >/tmp/gate-ir-tsc.log 2>&1 && ok "typecheck" || { bad "typecheck"; tail -20 /tmp/gate-ir-tsc.log; }
# Built in Netlify mode with placeholder values, so no credential or database is needed
# and the result is the same in any environment. Pages are dynamic; the sitemap logs that
# the placeholder host is unreachable, which is its designed failure path.
NETLIFY=true MCP_SERVER_URL=https://mcp.invalid MCP_API_KEY_READ=gate-placeholder \
  NEXT_TELEMETRY_DISABLED=1 npx next build >/tmp/gate-ir-build.log 2>&1 && ok "next build" || { bad "next build"; tail -30 /tmp/gate-ir-build.log; }

echo "== 6. New tests"
for f in 'lib/ingredient-filter.conformance.test.ts:27' 'components/IngredientFilterPanel.conformance.test.tsx:7' 'components/SearchInput.conformance.test.tsx:3'; do
  file="${f%:*}"; n="${f##*:}"
  npx vitest run "$file" >/tmp/gate-ir-one.log 2>&1
  line="$(grep -E '^\s+Tests ' /tmp/gate-ir-one.log | tail -1 | sed 's/^ *//')"
  [ "$line" = "Tests  $n passed ($n)" ] && ok "$file: $line" || { bad "$file: '$line', expected $n passed"; grep -E '×|FAIL' /tmp/gate-ir-one.log | head; }
done

echo "== 7. Full suite: 268 passed"
npx vitest run >/tmp/gate-ir-all.log 2>&1
grep -E '^\s+Test Files ' /tmp/gate-ir-all.log | tail -1 | sed 's/^ *//'
line="$(grep -E '^\s+Tests ' /tmp/gate-ir-all.log | tail -1 | sed 's/^ *//')"; echo "$line"
[ "$line" = "Tests  268 passed (268)" ] && ok "268 of 268" || { bad "expected 'Tests  268 passed (268)'"; grep -E '×|FAIL' /tmp/gate-ir-all.log | head -20; }

echo
[ "$fail" -eq 0 ] && echo "GATE PASS" || { echo "GATE FAIL"; exit 1; }
