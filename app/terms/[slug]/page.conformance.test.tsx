/**
 * Conformance tests, step 2g2 (2FI-789): Term pages at /terms/{slug}, a new page type.
 * Written by Claude chat before implementation; Claude Code does not edit this file.
 *
 * Decisions (2FI-626): 202 (Term pages ship with the cutover: name plus the records in it),
 * 228 (the Entities in it via search_content linksTo the Term id; robots from siteDefaults,
 * noindex follow per 215; canonical record.canonical; meta description per 225, none today;
 * JSON-LD per 227; not in the sitemap; linked from ingredient pages and /ingredients),
 * 224 (paths), 226 (title), 230 (404 vs McpError).
 *
 * Interface: app/terms/[slug]/page.tsx, a default export (async server component taking
 * { params: Promise<{ slug }> }) and generateMetadata. Reads through lib/mcp-client.ts only:
 * getContent({ url }), getJsonLd({ url }), searchContent({ type: 'Entity', linksTo: [id],
 * limit: 200 }).
 */
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ENTITY_DEFAULTS, entityRecord, FRUIT_ID, HOST, TERM_DEFAULTS, termRecord } from '@/test-support/cutover-fixtures';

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
const page = await import('@/app/terms/[slug]/page');
type P = { params: Promise<{ slug: string }> };
const TermPage = page.default as (p: P) => Promise<ReactElement>;
const generateMetadata = page.generateMetadata as (p: P) => Promise<Record<string, any>>;
const params = (slug = 'fruit'): P => ({ params: Promise.resolve({ slug }) });
const render = async () => renderToStaticMarkup(await TermPage(params()));
const JSONLD = { '@context': 'https://schema.org', '@type': 'DefinedTerm', name: 'Fruit' };

beforeEach(() => {
  getContent.mockReset().mockResolvedValue({ record: termRecord(), siteDefaults: TERM_DEFAULTS, references: {} });
  getJsonLd.mockReset().mockResolvedValue(JSONLD);
  searchContent.mockReset().mockResolvedValue([
    { record: entityRecord({ name: 'figs', url: `${HOST}/ingredients/Q2746643` }), siteDefaults: ENTITY_DEFAULTS },
    { record: entityRecord({ name: 'lemongrass', wikidataId: undefined, url: `${HOST}/ingredients/lemongrass` }), siteDefaults: ENTITY_DEFAULTS },
  ]);
});

describe('Term page', () => {
  it('finds its record by its own address', async () => {
    await render();
    expect(getContent).toHaveBeenCalledWith({ url: `${HOST}/terms/fruit` });
  });

  it('metadata: title is the name, canonical absolute, robots noindex follow from siteDefaults, no description and none inherited', async () => {
    const m = await generateMetadata(params());
    expect(m.title).toBe('Fruit');
    expect(m.alternates?.canonical).toBe(`${HOST}/terms/fruit`);
    expect(m.robots).toEqual({ index: false, follow: true });
    expect(m).toHaveProperty('description', null);
  });

  it('shows its name as H1 and the Entities in it, linked by path', async () => {
    const html = await render();
    expect(searchContent).toHaveBeenCalledWith({ type: 'Entity', linksTo: [FRUIT_ID], limit: 200 });
    expect(html).toMatch(/<h1[^>]*>[^<]*Fruit/);
    expect(html).toContain('href="/ingredients/Q2746643"');
    expect(html).toContain('href="/ingredients/lemongrass"');
    expect(html).not.toContain(`href="${HOST}/`);
  });

  it('JSON-LD from get_jsonld, through <JsonLd>', async () => {
    const html = await render();
    expect(getJsonLd).toHaveBeenCalledWith({ url: `${HOST}/terms/fruit` });
    expect(html).toContain('"@type":"DefinedTerm"');
  });

  it('not found is a 404; another error renders McpError', async () => {
    getContent.mockRejectedValue(new McpNotFoundError('not found'));
    expect(String((await render().catch((x: any) => x))?.digest)).toContain('404');
    getContent.mockRejectedValue(new McpToolError('boom'));
    expect(await render()).toContain('Unable to load data from the content server.');
  });
});
