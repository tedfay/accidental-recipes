/**
 * Conformance tests, step 2g2 (2FI-789): the ingredient (Entity) page on the generic tools.
 * Written by Claude chat before implementation; Claude Code does not edit this file.
 *
 * Decisions (2FI-626): 198 (ingredient pages keep their address until step 3; the 3
 * Entities without a Wikidata ID live at /ingredients/{slug}, so the route segment is not
 * always a Q-number), 199 (found by url), 207 (the recipes using it: search_content with
 * linksTo its id), 222 (its category from references), 224 (paths), 225 (no text, so no
 * description, and the layout's is not inherited), 226 (title is the name, without the
 * alias list the old page showed: garlic page check on 2FI-780), 227 (JSON-LD from
 * get_jsonld), 228 (the category links to its Term page), 230 (404 vs McpError).
 * 2FI-789 done-when: robots uses record.noindex, falling back to siteDefaults.noindex;
 * migration 0002 leaves noindex unset on Entities, so siteDefaults decides on the live site.
 *
 * Interface: app/ingredients/[wikidataId]/page.tsx keeps its folder, default export and
 * generateMetadata; params { wikidataId } holds whatever the last path segment is.
 * It reads through lib/mcp-client.ts only: getContent, getJsonLd, searchContent (with
 * { type: 'Recipe', linksTo: [record.id], limit: 200 }).
 */
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ENTITY_DEFAULTS, FRUIT_ID, GARLIC_ID, HOST, iri, recipeRecord, RECIPE_DEFAULTS, entityRecord,
} from '@/test-support/cutover-fixtures';

const getContent = vi.fn();
const getJsonLd = vi.fn();
const searchContent = vi.fn();
vi.mock('@/lib/mcp-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/mcp-client')>()),
  getContent: (...a: unknown[]) => getContent(...a),
  getJsonLd: (...a: unknown[]) => getJsonLd(...a),
  searchContent: (...a: unknown[]) => searchContent(...a),
}));

const { McpNotFoundError, McpToolError } = await import('@/lib/mcp-client');
const page = await import('@/app/ingredients/[wikidataId]/page');
type P = { params: Promise<{ wikidataId: string }> };
const IngredientPage = page.default as (p: P) => Promise<ReactElement>;
const generateMetadata = page.generateMetadata as (p: P) => Promise<Record<string, any>>;
const params = (wikidataId = 'Q23400'): P => ({ params: Promise.resolve({ wikidataId }) });

const FRUIT = { [iri(FRUIT_ID)]: { type: 'Term', name: 'Fruit', url: `${HOST}/terms/fruit` } };
const garlicAnswer = (record = entityRecord(), siteDefaults: Record<string, unknown> = ENTITY_DEFAULTS) => ({
  record, siteDefaults, references: FRUIT,
});
const JSONLD = { '@context': 'https://schema.org', '@type': 'Thing', name: 'garlic' };

beforeEach(() => {
  getContent.mockReset().mockResolvedValue(garlicAnswer());
  getJsonLd.mockReset().mockResolvedValue(JSONLD);
  searchContent.mockReset().mockResolvedValue([
    { record: recipeRecord({ name: 'Garlic Soup', slug: 'garlic-soup', url: `${HOST}/recipes/garlic-soup` }), siteDefaults: RECIPE_DEFAULTS },
    { record: recipeRecord({ name: 'Aioli', slug: 'aioli', url: `${HOST}/recipes/aioli` }), siteDefaults: RECIPE_DEFAULTS },
  ]);
});

const render = async (seg = 'Q23400') => renderToStaticMarkup(await IngredientPage(params(seg)));

describe('finding the record', () => {
  it('by its own address, Q-number or slug', async () => {
    await render('Q23400');
    expect(getContent).toHaveBeenCalledWith({ url: `${HOST}/ingredients/Q23400` });
    getContent.mockClear();
    await generateMetadata(params('lemongrass'));
    expect(getContent).toHaveBeenCalledWith({ url: `${HOST}/ingredients/lemongrass` });
  });

  it('not found is a 404; another error renders McpError', async () => {
    getContent.mockRejectedValue(new McpNotFoundError('not found'));
    expect(String((await render().catch((x: any) => x))?.digest)).toContain('404');
    getContent.mockRejectedValue(new McpToolError('boom'));
    expect(await render()).toContain('Unable to load data from the content server.');
  });
});

describe('robots (2FI-789 done-when)', () => {
  it('no noindex on the record: siteDefaults.noindex gives noindex, follow', async () => {
    expect(entityRecord()).not.toHaveProperty('noindex');
    expect((await generateMetadata(params())).robots).toEqual({ index: false, follow: true });
  });

  it('the record\'s own noindex: false wins over siteDefaults', async () => {
    getContent.mockResolvedValue(garlicAnswer(entityRecord({ noindex: false }), { inLanguage: 'en-US' }));
    expect((await generateMetadata(params())).robots).toBeUndefined();
  });
});

describe('metadata', () => {
  it('title is the name only; canonical absolute; no description and none inherited', async () => {
    getContent.mockResolvedValue(garlicAnswer(entityRecord({ alternateName: ['garlic plant', 'allium sativum'] })));
    const m = await generateMetadata(params());
    expect(m.title).toBe('garlic');
    expect(m.alternates?.canonical).toBe(`${HOST}/ingredients/Q23400`);
    expect(m).toHaveProperty('description', null);
  });
});

describe('the page', () => {
  it('recipes using it come from search_content linksTo its id, linked by path', async () => {
    const html = await render();
    expect(searchContent).toHaveBeenCalledWith({ type: 'Recipe', linksTo: [GARLIC_ID], limit: 200 });
    expect(html).toContain('href="/recipes/garlic-soup"');
    expect(html).toContain('href="/recipes/aioli"');
    expect(html).toContain('Garlic Soup');
    expect(html).not.toContain(`href="${HOST}/`);
  });

  it('the category is named from references and links to its Term page (decision 228)', async () => {
    const html = await render();
    expect(html).toMatch(/<a [^>]*href="\/terms\/fruit"[^>]*>[^<]*Fruit/);
  });

  it('the Wikidata ID is shown and the H1 is the name', async () => {
    const html = await render();
    expect(html).toContain('Q23400');
    expect(html).toMatch(/<h1[^>]*>[^<]*garlic/);
  });

  it('JSON-LD from get_jsonld, through <JsonLd>', async () => {
    const html = await render();
    expect(getJsonLd).toHaveBeenCalledWith({ url: `${HOST}/ingredients/Q23400` });
    expect(html).toContain('<script type="application/ld+json">');
    expect(html).toContain('"@type":"Thing"');
  });

  it('nothing raw: no identity addresses, no null or undefined', async () => {
    const html = await render();
    expect(html).not.toContain('/id/');
    expect(html).not.toMatch(/>(null|undefined)</);
    expect(html).not.toMatch(/href="[^"]*(null|undefined)"/);
  });
});
