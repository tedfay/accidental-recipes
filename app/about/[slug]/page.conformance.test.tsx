/**
 * Conformance tests, the author page: Person pages at /about/{slug}.
 * Written by Claude chat before implementation; Claude Code does not edit this file.
 *
 * Decisions (Ted, 2026-12-01, Biga decision log):
 *   277 B  the page shows the H1 name, the bio (narrative.body), the sameAs links, the recipe
 *          list and JSON-LD from get_jsonld through <JsonLd>; no other Person field yet
 *   277 C  the recipe list is searchContent({ type: 'Recipe', linksTo: [id], limit: 200 }),
 *          shown like the ingredient page's list, in server order, heading "Recipes by {name}"
 *   277 D  indexable: no robots tag unless the record or siteDefaults say noindex; canonical
 *          the record's own
 *   278    narrative.body through components/MarkdownBody (its own test file)
 *   and as every record page: 224 (paths), 225 (meta description: narrative.description
 *   first), 226 (title), 230 (404 vs McpError).
 *
 * Interface: app/about/[slug]/page.tsx, a default export (async server component taking
 * { params: Promise<{ slug }> }) and generateMetadata, as app/terms/[slug]/page.tsx. Reads
 * through lib/mcp-client.ts only: getContent({ url }), getJsonLd({ url }),
 * searchContent({ type: 'Recipe', linksTo: [id], limit: 200 }).
 * The sameAs links sit under an h2 "Other profiles", each a link whose text is the address.
 * The recipe list sits under an h2 "Recipes by {name}". A field the record does not have
 * leaves its section out (no empty headings).
 */
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HOST, iri, recipeRecord, RECIPE_DEFAULTS } from '@/test-support/cutover-fixtures';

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
const page = await import('@/app/about/[slug]/page');
type P = { params: Promise<{ slug: string }> };
const AuthorPage = page.default as (p: P) => Promise<ReactElement>;
const generateMetadata = page.generateMetadata as (p: P) => Promise<Record<string, any>>;
const params = (slug = 'ted-fay'): P => ({ params: Promise.resolve({ slug }) });
const render = async () => renderToStaticMarkup(await AuthorPage(params()));

const PERSON_ID = 'b8ac84c4-3da7-4a41-ad50-64b48082e9b2';
const PAGE = `${HOST}/about/ted-fay`;
const DESCRIPTION = 'Ted Fay is a digital marketer by trade, a randonneur aka long distance cyclist, gardener and cook.';
const BODY = 'Ted Fay is a cook.\n\nHe rides with [Chicago Rando](https://chicagorando.org/).';
const JSONLD = { '@context': 'https://schema.org', '@graph': [{ '@type': 'ProfilePage', url: PAGE }, { '@type': 'Person', name: 'Ted Fay' }] };

function personRecord(over: Record<string, unknown> = {}) {
  return {
    id: PERSON_ID,
    '@id': iri(PERSON_ID),
    type: 'Person',
    context: 'first-party',
    name: 'Ted Fay',
    givenName: 'Ted',
    familyName: 'Fay',
    slug: 'ted-fay',
    url: PAGE,
    canonical: PAGE,
    sameAs: ['https://www.2findmarketing.com/about/ted-fay'],
    narrative: { description: DESCRIPTION, body: BODY },
    status: 'live',
    version: 2,
    schemaTypes: [{ type: 'Person', primary: true }],
    ...over,
  };
}

beforeEach(() => {
  getContent.mockReset().mockResolvedValue({ record: personRecord(), siteDefaults: { inLanguage: 'en-US' }, references: {} });
  getJsonLd.mockReset().mockResolvedValue(JSONLD);
  searchContent.mockReset().mockResolvedValue([
    { record: recipeRecord({ id: 'r1', name: 'Fig Salad', url: `${HOST}/recipes/fig-salad` }), siteDefaults: RECIPE_DEFAULTS, references: {} },
    { record: recipeRecord({ id: 'r2', name: 'Meat Sauce', url: `${HOST}/recipes/meat-sauce` }), siteDefaults: RECIPE_DEFAULTS, references: {} },
  ]);
});

describe('author page (decision 277)', () => {
  it('finds its record by its own address', async () => {
    await render();
    expect(getContent).toHaveBeenCalledWith({ url: PAGE });
  });

  it('metadata: title is the name, description is narrative.description, canonical absolute, no robots (indexable)', async () => {
    const m = await generateMetadata(params());
    expect(m.title).toBe('Ted Fay');
    expect(m.description).toBe(DESCRIPTION);
    expect(m.alternates?.canonical).toBe(PAGE);
    expect(m).not.toHaveProperty('robots');
  });

  it('noindex on the record still gives noindex, follow (as every record page)', async () => {
    getContent.mockResolvedValue({ record: personRecord({ noindex: true }), siteDefaults: {}, references: {} });
    const m = await generateMetadata(params());
    expect(m.robots).toEqual({ index: false, follow: true });
  });

  it('H1 is the name', async () => {
    expect(await render()).toMatch(/<h1[^>]*>[^<]*Ted Fay[^<]*<\/h1>/);
  });

  it('decision 278: the bio renders as Markdown, its link a real link', async () => {
    const html = await render();
    expect(html).toContain('Ted Fay is a cook.');
    expect(html).toMatch(/<a [^>]*href="https:\/\/chicagorando\.org\/"[^>]*>Chicago Rando<\/a>/);
    expect(html).not.toContain('](https://');
  });

  it('the sameAs addresses are links under "Other profiles"', async () => {
    const html = await render();
    expect(html).toMatch(/<h2[^>]*>Other profiles<\/h2>/);
    expect(html).toMatch(/<a [^>]*href="https:\/\/www\.2findmarketing\.com\/about\/ted-fay"[^>]*>https:\/\/www\.2findmarketing\.com\/about\/ted-fay<\/a>/);
  });

  it('decision 277 C: the recipes that link to the Person, by path, in server order, under "Recipes by Ted Fay"', async () => {
    const html = await render();
    expect(searchContent).toHaveBeenCalledWith({ type: 'Recipe', linksTo: [PERSON_ID], limit: 200 });
    expect(html).toMatch(/<h2[^>]*>Recipes by Ted Fay<\/h2>/);
    const fig = html.indexOf('href="/recipes/fig-salad"');
    const sauce = html.indexOf('href="/recipes/meat-sauce"');
    expect(fig).toBeGreaterThan(-1);
    expect(sauce).toBeGreaterThan(fig);
    expect(html).not.toContain(`href="${HOST}/`);
  });

  it('JSON-LD from get_jsonld, through <JsonLd>', async () => {
    const html = await render();
    expect(getJsonLd).toHaveBeenCalledWith({ url: PAGE });
    expect(html).toContain('"@type":"ProfilePage"');
  });

  it('decision 277 B: no other Person field is rendered', async () => {
    getContent.mockResolvedValue({ record: personRecord({ jobTitle: 'Principal Consultant', knowsAbout: ['SEO'] }), siteDefaults: {}, references: {} });
    const html = await render();
    expect(html).not.toContain('Principal Consultant');
    expect(html).not.toContain('>SEO<');
  });

  it('a record with no bio, no sameAs and no recipes shows no empty sections', async () => {
    getContent.mockResolvedValue({ record: personRecord({ narrative: undefined, sameAs: undefined }), siteDefaults: {}, references: {} });
    searchContent.mockResolvedValue([]);
    const html = await render();
    expect(html).toMatch(/<h1[^>]*>[^<]*Ted Fay/);
    expect(html).not.toContain('Other profiles');
    expect(html).not.toContain('Recipes by');
  });

  it('not found is a 404; another error renders McpError', async () => {
    getContent.mockRejectedValue(new McpNotFoundError('not found'));
    expect(String((await render().catch((x: any) => x))?.digest)).toContain('404');
    getContent.mockRejectedValue(new McpToolError('boom'));
    expect(await render()).toContain('Unable to load data from the content server.');
  });
});
