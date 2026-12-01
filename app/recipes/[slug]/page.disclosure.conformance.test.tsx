/**
 * Conformance tests, step 2g2 review (2FI-789): the recipe page keeps the accessible
 * progressive disclosure on ingredient lines and the step component with its image slot.
 * Written by Claude chat at review of PR #20 head a52d2f6, which replaced both with inline
 * markup; the 2g2 brief (Step 5.3) and the frontend CLAUDE.md ("Progressive disclosure",
 * "Structured data zone") require them. Claude Code does not edit this file.
 *
 * Decisions (2FI-626): 222 (names and links from references), 223 (a line shows its stored
 * text), 220 (no link without a url).
 *
 * Interface:
 *   - A line whose item is in references renders its text as the trigger of a disclosure:
 *     a <summary> (inside <details>) with aria-controls naming the id of a panel that has
 *     role="region" and an aria-label. The panel holds the summary's name, its category
 *     names, its Wikidata ID, and, when the summary has a url, one link to its path.
 *   - A line whose item is not in references, or with no item, has no <details>, no
 *     aria-controls and no link.
 *   - Steps render through components/StepList.tsx (one <li> per step, in order), which
 *     keeps an optional per-step image slot (an imageSrc prop) for later.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { JSONLD, RECIPE_DEFAULTS, recipeRecord, recipeReferences } from '@/test-support/cutover-fixtures';

const getContent = vi.fn();
const getJsonLd = vi.fn();
vi.mock('@/lib/mcp-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/mcp-client')>()),
  getContent: (...a: unknown[]) => getContent(...a),
  getJsonLd: (...a: unknown[]) => getJsonLd(...a),
}));

const page = await import('@/app/recipes/[slug]/page');
const RecipePage = page.default as (p: { params: Promise<{ slug: string }> }) => Promise<ReactElement>;
const render = async () => renderToStaticMarkup(await RecipePage({ params: Promise.resolve({ slug: 'fig-salad' }) }));

beforeEach(() => {
  getContent.mockReset().mockResolvedValue({ record: recipeRecord(), siteDefaults: RECIPE_DEFAULTS, references: recipeReferences() });
  getJsonLd.mockReset().mockResolvedValue(JSONLD);
});

/** The <li> of the ingredient list whose text contains `text`. */
function lineOf(html: string, text: string): string {
  const items = html.match(/<li\b[^>]*>[\s\S]*?<\/li>/g) ?? [];
  const hit = items.filter((li) => li.includes(text));
  expect(hit.length, `one <li> holding "${text}"`).toBe(1);
  return hit[0]!;
}

describe('ingredient line disclosure', () => {
  it('a referenced line with a page: summary with aria-controls naming a role="region" panel with an aria-label', async () => {
    const html = await render();
    const li = lineOf(html, '6 ripe figs, halved');
    expect(li).toMatch(/<details\b/);
    const summary = li.match(/<summary\b[^>]*>/)?.[0] ?? '';
    const controls = summary.match(/aria-controls="([^"]+)"/)?.[1];
    expect(controls, 'summary has aria-controls').toBeTruthy();
    const panel = li.match(new RegExp(`<[a-z]+\\b[^>]*id="${controls!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*>`))?.[0] ?? '';
    expect(panel).toContain('role="region"');
    expect(panel).toMatch(/aria-label="[^"]+"/);
  });

  it('the trigger shows the stored text; the panel shows name, category, Wikidata ID and one link to the path', async () => {
    const html = await render();
    const li = lineOf(html, '6 ripe figs, halved');
    expect(li.match(/<summary\b[^>]*>[\s\S]*?<\/summary>/)?.[0]).toContain('6 ripe figs, halved');
    const panel = li.slice(li.indexOf('role="region"'));
    expect(panel).toContain('figs');
    expect(panel).toContain('Fruit');
    expect(panel).toContain('Q2746643');
    expect(panel.match(/href="\/ingredients\/Q2746643"/g)?.length).toBe(1);
  });

  it('a referenced line with no url: the disclosure, and no link', async () => {
    const li = lineOf(await render(), 'a stalk of lemongrass');
    expect(li).toMatch(/aria-controls="/);
    expect(li).toContain('lemongrass');
    expect(li).not.toMatch(/<a\b/);
  });

  it('an unreferenced line and a line with no item: plain text, no disclosure, no link', async () => {
    const html = await render();
    for (const text of ['a handful of olives', 'cold water']) {
      const li = lineOf(html, text);
      expect(li).not.toMatch(/<details\b|aria-controls=|<a\b/);
    }
  });
});

describe('steps', () => {
  it('one <li> per step, in order', async () => {
    const html = await render();
    const ol = html.match(/<ol\b[^>]*>[\s\S]*?<\/ol>/g)?.find((o) => o.includes('Halve the figs.')) ?? '';
    const lis = ol.match(/<li\b[^>]*>[\s\S]*?<\/li>/g) ?? [];
    expect(lis.length).toBe(2);
    expect(lis[0]).toContain('Halve the figs.');
    expect(lis[1]).toContain('Serve cold.');
  });

  it('the page renders steps through components/StepList.tsx, which keeps an imageSrc slot', () => {
    const root = join(__dirname, '..', '..', '..');
    const pageSrc = readFileSync(join(root, 'app', 'recipes', '[slug]', 'page.tsx'), 'utf8');
    expect(pageSrc).toMatch(/import\s+StepList\s+from\s+['"]@\/components\/StepList['"]/);
    expect(pageSrc).toMatch(/<StepList\b/);
    expect(readFileSync(join(root, 'components', 'StepList.tsx'), 'utf8')).toMatch(/imageSrc/);
  });
});
