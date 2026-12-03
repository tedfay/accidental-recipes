/**
 * Conformance tests, step 2g2 review (2FI-789): the home page lists every live recipe.
 * Written by Claude chat at review of PR #20 head a52d2f6, which asked for 56 recipes on
 * the server and in the browser's search; production has 58 live recipes, so two would
 * drop off the home grid. The 2g2 brief (Step 5.4) says limit 200. Claude Code does not
 * edit this file.
 *
 * Also: client code turns a record url into a link path with pagePath from
 * lib/record-page.ts, not a copy of it (decision 224: same origin check, query and hash
 * kept). lib/record-page.ts imports only lib/site-config.ts, which reads NEXT_PUBLIC_*
 * values and is safe in the browser.
 *
 * Interface: app/page.tsx's default export (async) calls searchContent({ type: 'Recipe',
 * limit: 200 }), searchContent({ type: 'Entity', limit: 200 }) and countLinks('Entity', 'Recipe').
 *
 * 2FI-834 (Claude chat, 2026-12-03), decision 356: the ingredient counts count recipes only,
 * so each count equals what the ingredient filter (type Recipe) returns.
 * components/HomePageClient.tsx sends search_content with type 'Recipe' and limit 200.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const searchContent = vi.fn();
const countLinks = vi.fn();
vi.mock('@/lib/mcp-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/mcp-client')>()),
  searchContent: (...a: unknown[]) => searchContent(...a),
  countLinks: (...a: unknown[]) => countLinks(...a),
}));

const HomePage = (await import('@/app/page')).default as () => Promise<unknown>;
const ROOT = join(__dirname, '..');

beforeEach(() => {
  searchContent.mockReset().mockResolvedValue([]);
  countLinks.mockReset().mockResolvedValue({});
});

describe('home page', () => {
  it('asks for up to 200 recipes and 200 Entities, and the Entity link counts from recipes only', async () => {
    await HomePage();
    expect(searchContent).toHaveBeenCalledWith({ type: 'Recipe', limit: 200 });
    expect(searchContent).toHaveBeenCalledWith({ type: 'Entity', limit: 200 });
    expect(countLinks).toHaveBeenCalledTimes(1);
    expect(countLinks).toHaveBeenCalledWith('Entity', 'Recipe');
  });

  it("the browser's search asks for type Recipe, limit 200", () => {
    const src = readFileSync(join(ROOT, 'components', 'HomePageClient.tsx'), 'utf8');
    expect(src).toMatch(/type:\s*'Recipe'/);
    expect(src).toMatch(/limit:\s*200\b/);
    expect(src).not.toMatch(/limit:\s*(?!200\b)\d+/);
  });
});

describe('one url-to-path function (decision 224)', () => {
  function sourceFiles(dir: string): string[] {
    const out: string[] = [];
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) out.push(...sourceFiles(full));
      else if (/\.(tsx?|jsx?)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(full);
    }
    return out;
  }
  const PATTERN = /new URL\([^)]*\)\.pathname/;

  it('control: the pattern finds the copy it is meant to find', () => {
    expect(PATTERN.test('try { return new URL(url).pathname; } catch { return url; }')).toBe(true);
  });

  it('only lib/record-page.ts reads a pathname off a URL', () => {
    const files = ['app', 'components', 'lib'].flatMap((d) => sourceFiles(join(ROOT, d)));
    const offenders = files
      .map((f) => relative(ROOT, f).split(sep).join('/'))
      .filter((f) => f !== 'lib/record-page.ts')
      .filter((f) => PATTERN.test(readFileSync(join(ROOT, f), 'utf8')));
    expect(offenders).toEqual([]);
  });

  it('lib/record-page.ts imports nothing but lib/site-config.ts (safe for client components)', () => {
    const src = readFileSync(join(ROOT, 'lib', 'record-page.ts'), 'utf8');
    const imports = [...src.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((m) => m[1]);
    expect(imports.every((i) => /(^|\/)site-config$/.test(i!))).toBe(true);
  });
});
