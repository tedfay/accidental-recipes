/**
 * Conformance tests, step 2g2 follow-up: the /ingredients index links each category
 * heading to its Term page.
 * Written by Claude chat before implementation; Claude Code does not edit this file.
 *
 * Decisions (decision log): 228 (Term pages are linked from the category on each
 * ingredient page and from the headings on /ingredients), 252 (PR #20 fixed before the
 * window so the /ingredients headings link), 222 and 237 (a search result's references
 * carry each Term's name and url), 224 (internal links are paths), 220 (never a link
 * built from a missing value).
 *
 * Interface: app/ingredients/page.tsx, a default export (async server component, no
 * props). Reads through lib/mcp-client.ts only: searchContent({ type: 'Entity',
 * limit: 200 }).
 */
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ENTITY_DEFAULTS, entityRecord, FIG_ID, FRUIT_ID, GARLIC_ID, HOST, iri, LEMONGRASS_ID, OLIVE_ID } from '@/test-support/cutover-fixtures';

const searchContent = vi.fn();
vi.mock('@/lib/mcp-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/mcp-client')>()),
  searchContent: (...a: unknown[]) => searchContent(...a),
}));

const page = await import('@/app/ingredients/page');
const IngredientsPage = page.default as () => Promise<ReactElement>;
const render = async () => renderToStaticMarkup(await IngredientsPage());

const ALLIUM_ID = '88888888-8888-4888-8888-888888888888';
const SPICE_ID = '99999999-9999-4999-8999-999999999999';
const fruitRef = { type: 'Term', name: 'Fruit', url: `${HOST}/terms/fruit` };
const alliumRef = { type: 'Term', name: 'Allium', url: `${HOST}/terms/allium` };
// A Term summary with no url: the heading must not become a link (decision 220).
const spiceRef = { type: 'Term', name: 'Spice' };

function result(id: string, name: string, url: string, termId: string | null, ref: Record<string, unknown> | null) {
  return {
    record: entityRecord({
      id,
      '@id': iri(id),
      name,
      url,
      canonical: url,
      facets: termId ? { ingredientCategory: [iri(termId)] } : {},
    }),
    siteDefaults: ENTITY_DEFAULTS,
    references: termId && ref ? { [iri(termId)]: ref } : {},
  };
}

/** The <h2> elements of the rendered page, each with its inner HTML. */
function headings(html: string): string[] {
  return [...html.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/g)].map((m) => m[1]);
}

beforeEach(() => {
  searchContent.mockReset().mockResolvedValue([
    result(FIG_ID, 'figs', `${HOST}/ingredients/Q2746643`, FRUIT_ID, fruitRef),
    result(GARLIC_ID, 'garlic', `${HOST}/ingredients/Q21546392`, ALLIUM_ID, alliumRef),
    result(OLIVE_ID, 'cloves', `${HOST}/ingredients/Q15622897`, SPICE_ID, spiceRef),
    result(LEMONGRASS_ID, 'lemongrass', `${HOST}/ingredients/lemongrass`, null, null),
  ]);
});

describe('/ingredients category headings (decisions 228, 252)', () => {
  it('reads the Entities through search_content, as before', async () => {
    await render();
    expect(searchContent).toHaveBeenCalledWith({ type: 'Entity', limit: 200 });
  });

  it('each category heading links to its Term page, by path', async () => {
    const hs = headings(await render());
    const fruit = hs.find((h) => h.includes('Fruit'));
    const allium = hs.find((h) => h.includes('Allium'));
    expect(fruit).toBeDefined();
    expect(allium).toBeDefined();
    expect(fruit).toMatch(/<a\b[^>]*href="\/terms\/fruit"[^>]*>\s*Fruit\s*<\/a>/);
    expect(allium).toMatch(/<a\b[^>]*href="\/terms\/allium"[^>]*>\s*Allium\s*<\/a>/);
  });

  it('a Term link uses the url from references, never one built from the name', async () => {
    searchContent.mockResolvedValue([
      result(FIG_ID, 'figs', `${HOST}/ingredients/Q2746643`, FRUIT_ID, { type: 'Term', name: 'Fruit', url: `${HOST}/terms/fruit-and-nuts` }),
    ]);
    const html = await render();
    expect(html).toContain('href="/terms/fruit-and-nuts"');
    expect(html).not.toContain('href="/terms/fruit"');
  });

  it('a Term with no url keeps a plain heading: no link, no /terms/ address built from its name', async () => {
    const html = await render();
    const spice = headings(html).find((h) => h.includes('Spice'));
    expect(spice).toBeDefined();
    expect(spice).not.toMatch(/<a\b/);
    expect(html).not.toContain('/terms/spice');
    expect(html).not.toMatch(/\/terms\/(undefined|null)/);
  });

  it('Entities with no category stay under a plain "Other" heading with no Term link', async () => {
    const other = headings(await render()).find((h) => h.includes('Other'));
    expect(other).toBeDefined();
    expect(other).not.toMatch(/<a\b/);
  });

  it('no link on the page is absolute to the site host (decision 224)', async () => {
    expect(await render()).not.toContain(`href="${HOST}/`);
  });

  it('headings keep their id and each section stays labelled by it', async () => {
    const html = await render();
    for (const m of html.matchAll(/<section\b[^>]*aria-labelledby="([^"]+)"/g)) {
      expect(html).toMatch(new RegExp(`<h2\\b[^>]*id="${m[1]}"`));
    }
    expect([...html.matchAll(/<section\b[^>]*aria-labelledby=/g)].length).toBeGreaterThanOrEqual(4);
  });

  it('ingredient entries still link to their own pages', async () => {
    const html = await render();
    expect(html).toContain('href="/ingredients/Q2746643"');
    expect(html).toContain('href="/ingredients/Q21546392"');
    expect(html).toContain('href="/ingredients/lemongrass"');
  });
});
