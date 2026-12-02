/**
 * Conformance tests, the recipe search placeholder and Unicode escapes in JSX attributes.
 * Written by Claude chat before implementation; Claude Code does not edit this file.
 *
 * Bug (Linear, "Search placeholder shows a literal escape code instead of an ellipsis",
 * https://linear.app/2-find/issue/2FI-817): components/SearchInput.tsx wrote the ellipsis
 * as a Unicode escape inside a plain JSX attribute string, where escapes are not
 * processed, so the page showed a backslash, a u and four digits.
 * Decision 301 (Ted, 2026-12-02): the fix and a repo-wide test go in this PR; the
 * root-cause write-up stays on that ticket.
 *
 * Interface: components/SearchInput.tsx renders placeholder "Search recipes" followed by the
 * ellipsis character (U+2026). No .tsx or .jsx file under app/, components/ or lib/ (tests
 * excluded) has a double-quoted attribute string holding a backslash-u escape.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

const SearchInput = (await import('@/components/SearchInput')).default;
const ROOT = join(__dirname, '..');
const ELLIPSIS = String.fromCharCode(0x2026);
// A double-quoted attribute value containing backslash, u, four hex digits.
const ESCAPE_IN_ATTRIBUTE = /=\s*"[^"\n]*\\u[0-9a-fA-F]{4}[^"\n]*"/;

function jsxFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (name !== 'node_modules') out.push(...jsxFiles(full));
    } else if (/\.(tsx|jsx)$/.test(name) && !/\.test\.(tsx|jsx)$/.test(name)) {
      out.push(full);
    }
  }
  return out;
}

describe('search placeholder', () => {
  it('reads "Search recipes" and an ellipsis character', () => {
    const html = renderToStaticMarkup(createElement(SearchInput, { value: '', onChange: () => {} }));
    expect(html).toContain(`placeholder="Search recipes${ELLIPSIS}"`);
    expect(html).not.toMatch(/\\u2026/);
  });
});

describe('no Unicode escapes in plain JSX attribute strings', () => {
  it('no file under app, components or lib has one', () => {
    const hits = ['app', 'components', 'lib']
      .flatMap((d) => jsxFiles(join(ROOT, d)))
      .flatMap((f) =>
        readFileSync(f, 'utf8')
          .split('\n')
          .map((line, i) => (ESCAPE_IN_ATTRIBUTE.test(line) ? `${relative(ROOT, f)}:${i + 1}` : null))
          .filter((x): x is string => x !== null),
      );
    expect(hits).toEqual([]);
  });

  it('control: the pattern finds the old line and passes the fixes', () => {
    expect(ESCAPE_IN_ATTRIBUTE.test('      placeholder="Search recipes\\u2026"')).toBe(true);
    expect(ESCAPE_IN_ATTRIBUTE.test(`      placeholder="Search recipes${ELLIPSIS}"`)).toBe(false);
    expect(ESCAPE_IN_ATTRIBUTE.test("      placeholder={'Search recipes\\u2026'}")).toBe(false);
    expect(ESCAPE_IN_ATTRIBUTE.test('      aria-label="Search recipes"')).toBe(false);
  });
});
