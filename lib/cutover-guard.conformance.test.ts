/**
 * Conformance tests, step 2g2 (2FI-789): source and config guards for the frontend cutover.
 * Written by Claude chat before implementation; Claude Code does not edit this file.
 *
 *   - 2FI-773 done-when: no old recipe tool name is used. Scans app/, components/, lib/
 *     (test files excluded) for each old tool name as a quoted string, and for the old
 *     search_content argument names include_ids / exclude_ids (decision 207).
 *   - 2FI-773 §4: no file builds a /recipes/ or /ingredients/ address from a slug or a
 *     Wikidata ID: no template literal containing `/recipes/${` or `/ingredients/${`.
 *   - Decision 221: the 66 ingredient redirects are in netlify.toml, pasted unchanged: the
 *     block from its first line through 7,413 bytes hashes to the value on 2FI-789 (the
 *     comment there says 7,401: that is its length in characters; four box-drawing
 *     characters, an ellipsis and an arrow take 3 bytes each in UTF-8); it
 *     comes after the Blogger redirects; no rule's `from` is /ingredients/Q6598. Since PR #23
 *     (the window, 2026-12-01) the maintenance rules are gone; this file checked that the block
 *     came after them while they were live (corrected 2026-12-01 by Claude chat).
 * Each scan has a control that it finds what it is meant to find.
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..');
const SCANNED = ['app', 'components', 'lib'];

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...sourceFiles(full));
    else if (/\.(tsx?|jsx?|mjs|cjs)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(full);
  }
  return out;
}
const files = SCANNED.flatMap((d) => sourceFiles(join(ROOT, d)));
const rel = (f: string) => relative(ROOT, f).split(sep).join('/');
const read = (f: string) => readFileSync(f, 'utf8');

const OLD_TOOLS = [
  'get_recipe', 'search_recipes', 'get_seo_metadata', 'get_ingredient', 'list_ingredients',
  'get_recipes_by_ingredient', 'get_ingredient_frequencies', 'create_recipe', 'update_recipe',
  'publish_recipe', 'update_recipe_image',
];
const quoted = (name: string) => new RegExp(`['"\`]${name}['"\`]`);

describe('source guard', () => {
  it('control: scans the files it means to, and the patterns match what they should', () => {
    const names = files.map(rel);
    expect(names).toContain('lib/mcp-client.ts');
    expect(names).toContain('app/recipes/[slug]/page.tsx');
    expect(names).toContain('components/RecipeCard.tsx');
    expect(quoted('get_recipe').test("callMcpTool('get_recipe', {})")).toBe(true);
    expect(quoted('get_recipe').test("callMcpTool('get_recipes_by_ingredient', {})")).toBe(false);
    expect(/\/recipes\/\$\{/.test('href={`/recipes/${recipe.slug}`}')).toBe(true);
  });

  it.each(OLD_TOOLS)('no source file names the old tool %s', (tool) => {
    expect(files.filter((f) => quoted(tool).test(read(f))).map(rel)).toEqual([]);
  });

  it('no include_ids / exclude_ids (decision 207: linksTo / notLinksTo)', () => {
    expect(files.filter((f) => /\b(include_ids|exclude_ids)\b/.test(read(f))).map(rel)).toEqual([]);
  });

  it('no address built from a slug or Wikidata ID: no `/recipes/${` or `/ingredients/${`', () => {
    expect(files.filter((f) => /\/(recipes|ingredients)\/\$\{/.test(read(f))).map(rel)).toEqual([]);
  });
});

describe('decision 221: the ingredient redirect block in netlify.toml', () => {
  const toml = read(join(ROOT, 'netlify.toml'));
  const HEADER = '# ── Ingredient URLs changed by the Wikidata ID corrections (decision 221) ──';
  const start = toml.indexOf(HEADER);
  const bytes = Buffer.from(toml, 'utf8');
  const startByte = Buffer.byteLength(toml.slice(0, start), 'utf8');

  it('the block is there once', () => {
    expect(start).toBeGreaterThanOrEqual(0);
    expect(toml.indexOf(HEADER, start + 1)).toBe(-1);
  });

  it('pasted unchanged: 7,413 bytes from its first line hash to the value on 2FI-789', () => {
    const block = bytes.subarray(startByte, startByte + 7413);
    expect(createHash('sha256').update(block).digest('hex')).toBe('a0c89591ec8e4124e9f7c2be4f96ec114d52596f3c134bec12e488e52fa19776');
    expect(block.toString('utf8').match(/^\[\[redirects\]\]$/gm)?.length).toBe(66);
  });

  it('after the Blogger redirects; the maintenance rules are gone (PR #23)', () => {
    const blogger = toml.indexOf('from = "/2022/11/sourdough-turnovers-cherry-or-anything.html"');
    expect(blogger).toBeGreaterThanOrEqual(0);
    expect(blogger).toBeLessThan(start);
    expect(toml).not.toContain('ar_maintenance_bypass');
    expect(toml).not.toContain('maintenance.html');
  });

  it('/ingredients/Q6598 is not redirected (it stays a live page)', () => {
    expect(toml).not.toMatch(/from\s*=\s*"\/ingredients\/Q6598"/);
  });
});
