#!/usr/bin/env bash
# Gate: docs/secrets.md and .env.example record the retired Supabase secret key (2FI-792, decision 281).
# Written by Claude chat; Claude Code runs it and pastes the whole output. Do not edit.
#   bash scripts/gate-retire-secret-key.sh        (after npm ci)
set -u
fail=0
bad() { echo "FAIL: $1"; fail=1; }
ok() { echo "ok: $1"; }
BASE=102e3560638d597028171e07cd6ab4532354374c

echo "== 1. Starts from main @ $BASE"
git merge-base --is-ancestor "$BASE" HEAD 2>/dev/null && ok "HEAD descends from $BASE" || bad "HEAD does not descend from $BASE"

echo "== 2. Changed files are exactly the expected ones"
expected="M	.env.example
M	docs/secrets.md
A	lib/secrets-doc.conformance.test.ts
A	scripts/gate-retire-secret-key.sh"
actual="$(git diff --name-status "$BASE"...HEAD | sort)"
[ "$actual" = "$(echo "$expected" | sort)" ] && ok "4 files: 2 modified, 2 added" || { bad "changed files differ"; diff <(echo "$expected" | sort) <(echo "$actual"); }
[ -z "$(git status --porcelain --untracked-files=no)" ] && ok "working tree clean" || bad "uncommitted changes"

echo "== 3. Claude chat's test unchanged (SHA-256)"
got="$(sha256sum lib/secrets-doc.conformance.test.ts | cut -d' ' -f1)"
[ "$got" = "cf4e61be8c38ebdc24c464e475762e6ba784b7644eea88ab5439f8b2522ec58f" ] && ok "lib/secrets-doc.conformance.test.ts" || bad "lib/secrets-doc.conformance.test.ts: $got"

echo "== 4. .env.example: two comment lines replaced, nothing else"
d="$(git diff "$BASE"...HEAD -- .env.example | grep -E '^[-+][^-+]')"
exp='-# Public-safe value. NEVER put SUPABASE_SERVICE_ROLE_KEY in the frontend —
-# that key is server-only and lives in Biga-MCP/.env (local) + Railway env (prod).
+# Public-safe value. No Supabase secret key exists anywhere since 2026-12-01
+# (see docs/secrets.md); never add one to the frontend.'
[ "$d" = "$exp" ] && ok "2 lines out, 2 in" || { bad ".env.example diff differs"; echo "$d"; }

echo "== 5. docs/secrets.md: 21 lines removed, 13 added"
stat="$(git diff --numstat "$BASE"...HEAD -- docs/secrets.md | cut -f1,2)"
[ "$stat" = "$(printf '13\t21')" ] && ok "13 added, 21 removed" || bad "numstat is '$stat', expected '13<TAB>21'"

echo "== 6. Typecheck"
npx tsc --noEmit -p . >/tmp/gate-rsk-tsc.log 2>&1 && ok "typecheck" || { bad "typecheck"; tail -20 /tmp/gate-rsk-tsc.log; }

echo "== 7. New test file: 12 passed"
npx vitest run lib/secrets-doc.conformance.test.ts >/tmp/gate-rsk-one.log 2>&1
line="$(grep -E '^\s+Tests ' /tmp/gate-rsk-one.log | tail -1 | sed 's/^ *//')"; echo "$line"
[ "$line" = "Tests  12 passed (12)" ] && ok "12 of 12" || { bad "expected 'Tests  12 passed (12)'"; grep -E '×|FAIL' /tmp/gate-rsk-one.log | head; }

echo "== 8. Full suite: 231 passed"
npx vitest run >/tmp/gate-rsk-all.log 2>&1
grep -E '^\s+Test Files ' /tmp/gate-rsk-all.log | tail -1 | sed 's/^ *//'
line="$(grep -E '^\s+Tests ' /tmp/gate-rsk-all.log | tail -1 | sed 's/^ *//')"; echo "$line"
[ "$line" = "Tests  231 passed (231)" ] && ok "231 of 231" || { bad "expected 'Tests  231 passed (231)'"; grep -E '×|FAIL' /tmp/gate-rsk-all.log | head -20; }

echo
[ "$fail" -eq 0 ] && echo "GATE PASS" || { echo "GATE FAIL"; exit 1; }
