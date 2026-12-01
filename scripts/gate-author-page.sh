#!/usr/bin/env bash
# Gate: the author page (decisions 277, 278) and the cutover-guard correction.
# Written by Claude chat; Claude Code runs it and pastes the whole output. Do not edit.
#   bash scripts/gate-author-page.sh        (after npm ci)
set -u
fail=0
bad() { echo "FAIL: $1"; fail=1; }
ok() { echo "ok: $1"; }
BASE=7947991
BASE_FULL="$(git rev-parse "$BASE" 2>/dev/null)"

echo "== 1. Starts from main @ $BASE"
git merge-base --is-ancestor "$BASE" HEAD 2>/dev/null && ok "HEAD descends from $BASE_FULL" || bad "HEAD does not descend from $BASE"

echo "== 2. Changed files are exactly the expected ones"
expected="CLAUDE.md
app/about/[slug]/page.conformance.test.tsx
app/about/[slug]/page.tsx
app/recipes/[slug]/page.byline.conformance.test.tsx
app/recipes/[slug]/page.tsx
app/sitemap.conformance.test.ts
app/sitemap.ts
components/MarkdownBody.conformance.test.tsx
components/MarkdownBody.tsx
lib/cutover-guard.conformance.test.ts
package-lock.json
package.json
scripts/gate-author-page.sh"
actual="$(git diff --name-only "$BASE"...HEAD | sort)"
[ "$actual" = "$expected" ] && ok "13 files" || { bad "changed files differ"; diff <(echo "$expected") <(echo "$actual"); }
[ -z "$(git status --porcelain --untracked-files=no)" ] && ok "working tree clean" || bad "uncommitted changes"

echo "== 3. Claude chat's files unchanged (SHA-256)"
check_sha() { local got; got="$(sha256sum "$2" | cut -d' ' -f1)"; [ "$got" = "$1" ] && ok "$2" || bad "$2: $got"; }
check_sha 3f952efba8c162d7b475a966eaa6f9baefb8eefa442b2123a4710f53bc374c38 'app/about/[slug]/page.conformance.test.tsx'
check_sha c5e00ceb1b6894c1b8d35e374bfb27427bbefd07e8cf206954b967f32024668f 'app/recipes/[slug]/page.byline.conformance.test.tsx'
check_sha dadae9278382f723c51d723ace4f580d1acf3d42ee73d9e98c4634f922f3f76f app/sitemap.conformance.test.ts
check_sha 2314e8bd0839deeab747cbf2b13dbde39ff1202f810fe888b7bacbec8e182ee3 components/MarkdownBody.conformance.test.tsx
check_sha 9ddb2c40d21a571c2acbbc95d804660e6391cd11681301e86f94817e715fcc77 lib/cutover-guard.conformance.test.ts

echo "== 4. Dependency: react-markdown ^10.1.0, nothing else added"
node -e "const p=require('./package.json'); if (p.dependencies['react-markdown']!=='^10.1.0') process.exit(1)" && ok "react-markdown ^10.1.0 in dependencies" || bad "react-markdown is not ^10.1.0 in dependencies"
added="$(git diff "$BASE"...HEAD -- package.json | grep -E '^\+\s+"' | grep -v '"react-markdown": "^10.1.0"' | grep -v '"react-dom": "^19.1.0",' | wc -l)"
[ "$added" -eq 0 ] && ok "no other package.json line added" || { bad "other package.json lines added"; git diff "$BASE"...HEAD -- package.json; }
grep -rqE "rehype-raw|dangerouslySetInnerHTML|skipHtml=\{false\}" components/MarkdownBody.tsx && bad "MarkdownBody lets raw HTML through" || ok "no raw-HTML plugin in MarkdownBody"

echo "== 5. CLAUDE.md carries the briefed text"
grep -qF '### Author page — `/about/[slug]` (decisions 277, 278)' CLAUDE.md && ok "author page section" || bad "author page section heading missing"
grep -qF -- '- Uses `searchContent({ type: '"'"'Person'"'"', limit: 200 })` too: each indexable, self-canonical Person page (decision 277 D)' CLAUDE.md && ok "sitemap Person line" || bad "sitemap Person line missing"
grep -qF -- '- MCP failures are logged via `console.error`; a failed search leaves out only its own records' CLAUDE.md && ok "sitemap failure line" || bad "sitemap failure line missing"
grep -qF -- 'degrade to static entries only' CLAUDE.md && bad "old sitemap failure line still present" || ok "old sitemap failure line gone"

echo "== 6. Typecheck and build"
npx tsc --noEmit -p . >/tmp/gate-ap-tsc.log 2>&1 && ok "typecheck" || { bad "typecheck"; tail -20 /tmp/gate-ap-tsc.log; }
NEXT_TELEMETRY_DISABLED=1 npx next build >/tmp/gate-ap-build.log 2>&1 && ok "next build" || { bad "next build"; tail -30 /tmp/gate-ap-build.log; }
grep -q '/about/\[slug\]' /tmp/gate-ap-build.log && ok "route /about/[slug] built" || bad "route /about/[slug] not in the build output"

echo "== 7. New and changed tests"
for f in 'app/about/[slug]/page.conformance.test.tsx:11' 'app/recipes/[slug]/page.byline.conformance.test.tsx:5' 'app/sitemap.conformance.test.ts:8' 'components/MarkdownBody.conformance.test.tsx:6' 'lib/cutover-guard.conformance.test.ts:18'; do
  file="${f%:*}"; n="${f##*:}"
  npx vitest run "$file" >/tmp/gate-ap-one.log 2>&1
  line="$(grep -E '^\s+Tests ' /tmp/gate-ap-one.log | tail -1 | sed 's/^ *//')"
  [ "$line" = "Tests  $n passed ($n)" ] && ok "$file: $line" || { bad "$file: '$line', expected $n passed"; grep -E '×|FAIL' /tmp/gate-ap-one.log | head; }
done

echo "== 8. Full suite: 219 passed"
npx vitest run >/tmp/gate-ap-all.log 2>&1
grep -E '^\s+Test Files ' /tmp/gate-ap-all.log | tail -1 | sed 's/^ *//'
line="$(grep -E '^\s+Tests ' /tmp/gate-ap-all.log | tail -1 | sed 's/^ *//')"; echo "$line"
[ "$line" = "Tests  219 passed (219)" ] && ok "219 of 219" || { bad "expected 'Tests  219 passed (219)'"; grep -E '×|FAIL' /tmp/gate-ap-all.log | head -20; }

echo
[ "$fail" -eq 0 ] && echo "GATE PASS" || { echo "GATE FAIL"; exit 1; }
