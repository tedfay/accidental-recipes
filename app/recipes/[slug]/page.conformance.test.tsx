/**
 * Conformance tests, step 2g2 (2FI-789): the recipe page on the generic tools. Written by
 * Claude chat before implementation; Claude Code does not edit this file.
 *
 * Decisions (2FI-626): 199 (page routes find their record by url), 203 and 227 (JSON-LD from
 * get_jsonld, through <JsonLd>), 214 and 225 (meta description; none when the record has no
 * text: the layout's site-wide description must not show), 220 (an ingredient line whose
 * record has no url renders as plain text, never as a link; no /ingredients/null), 222
 * (ingredient names and links come from get_content's references), 223 (a line shows its
 * stored text), 224 (links are paths; the canonical stays absolute), 226 (title), 230
 * (not found is a 404; any other error renders McpError), robots per 114 and 2FI-789.
 *
 * Interface: app/recipes/[slug]/page.tsx keeps its default export (an async server
 * component taking { params: Promise<{ slug }> }) and generateMetadata. It reads through
 * lib/mcp-client.ts only (getContent, getJsonLd). generateMetadata returns description:
 * null when there is no description, so Next.js does not inherit the layout's.
 */
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  FIG_ID, HOST, iri, JSONLD, LEMONGRASS_ID, OLIVE_ID, RECIPE_DEFAULTS, recipeRecord, recipeReferences,
} from '@/test-support/cutover-fixtures';

const getContent = vi.fn();
const getJsonLd = vi.fn();
vi.mock('@/lib/mcp-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/mcp-client')>()),
  getContent: (...a: unknown[]) => getContent(...a),
  getJsonLd: (...a: unknown[]) => getJsonLd(...a),
}));

const { McpNotFoundError, McpToolError } = await import('@/lib/mcp-client');
const page = await import('@/app/recipes/[slug]/page');
const RecipePage = page.default as (p: { params: Promise<{ slug: string }> }) => Promise<ReactElement>;
const generateMetadata = page.generateMetadata as (p: { params: Promise<{ slug: string }> }) => Promise<Record<string, any>>;

const params = (slug = 'fig-salad') => ({ params: Promise.resolve({ slug }) });

function answer(record = recipeRecord(), references = recipeReferences(), siteDefaults: Record<string, unknown> = RECIPE_DEFAULTS) {
  return { record, siteDefaults, references };
}

async function render(slug = 'fig-salad') {
  return renderToStaticMarkup(await RecipePage(params(slug)));
}

beforeEach(() => {
  getContent.mockReset();
  getJsonLd.mockReset();
  getContent.mockResolvedValue(answer());
  getJsonLd.mockResolvedValue(JSONLD);
});

describe('finding the record (decision 199)', () => {
  it('asks get_content for the page\'s own address', async () => {
    await render();
    expect(getContent).toHaveBeenCalledWith({ url: `${HOST}/recipes/fig-salad` });
    await generateMetadata(params());
    for (const call of getContent.mock.calls) expect(call[0]).toEqual({ url: `${HOST}/recipes/fig-salad` });
  });

  it('not found: the page calls notFound() (a 404)', async () => {
    getContent.mockRejectedValue(new McpNotFoundError('not found'));
    const e = await render().catch((x: any) => x);
    expect(String(e?.digest)).toContain('404');
  });

  it('any other error is not a 404: the page renders McpError', async () => {
    getContent.mockRejectedValue(new McpToolError('database unavailable'));
    const html = await render();
    expect(html).toContain('role="alert"');
    expect(html).toContain('Unable to load data from the content server.');
  });
});

describe('metadata', () => {
  it('title is name (no seoTitle); canonical is the record\'s, absolute', async () => {
    const m = await generateMetadata(params());
    expect(m.title).toBe('Fig Salad');
    expect(m.alternates?.canonical).toBe(`${HOST}/recipes/fig-salad`);
  });

  it('seoTitle wins over name', async () => {
    getContent.mockResolvedValue(answer(recipeRecord({ seoTitle: 'Fig and Salt Salad, Fast' })));
    expect((await generateMetadata(params())).title).toBe('Fig and Salt Salad, Fast');
  });

  it('description from the headnote, Markdown stripped', async () => {
    expect((await generateMetadata(params())).description).toBe('Sweet figs and sharp salt.');
  });

  it('decision 214: no headnote, no description, and the layout\'s description is not inherited (null)', async () => {
    getContent.mockResolvedValue(answer(recipeRecord({ narrative: undefined })));
    const m = await generateMetadata(params());
    expect(m).toHaveProperty('description', null);
  });

  it('robots: indexable recipe has no robots entry; record.noindex true gives noindex, follow', async () => {
    expect((await generateMetadata(params())).robots).toBeUndefined();
    getContent.mockResolvedValue(answer(recipeRecord({ noindex: true })));
    expect((await generateMetadata(params())).robots).toEqual({ index: false, follow: true });
  });
});

describe('the page', () => {
  it('H1 is the name; JSON-LD is get_jsonld\'s, through <JsonLd> (escaped)', async () => {
    const html = await render();
    expect(html).toMatch(/<h1[^>]*>[^<]*Fig Salad/);
    expect(getJsonLd).toHaveBeenCalledWith({ url: `${HOST}/recipes/fig-salad` });
    const scripts = html.match(/<script type="application\/ld\+json">([^<]*)<\/script>/g) ?? [];
    expect(scripts.length).toBe(1);
    const body = scripts[0]!.replace(/^<script type="application\/ld\+json">/, '').replace(/<\/script>$/, '');
    expect(JSON.parse(body)).toEqual(JSONLD);
  });

  it('decision 223: every line shows its stored text', async () => {
    const html = await render();
    for (const t of ['6 ripe figs, halved', 'a stalk of lemongrass', 'a handful of olives', 'cold water']) expect(html).toContain(t);
  });

  it('decisions 222, 224: a referenced ingredient with a url links to its path, with its name and category', async () => {
    const html = await render();
    expect(html).toContain('href="/ingredients/Q2746643"');
    expect(html).toContain('figs');
    expect(html).toContain('Fruit');
    expect(html).not.toContain(`href="${HOST}/ingredients/`);
  });

  it('decision 220: no link to /ingredients/null or /ingredients/undefined, and none for lines without a page', async () => {
    const html = await render();
    expect(html).not.toMatch(/href="[^"]*\/(null|undefined)"/);
    const ingredientLinks = html.match(/href="\/ingredients\/[^"]*"/g) ?? [];
    expect(ingredientLinks).toEqual(['href="/ingredients/Q2746643"']);
  });

  it('the steps render as typed steps', async () => {
    const html = await render();
    expect(html).toContain('Halve the figs.');
    expect(html).toContain('Serve cold.');
  });

  it('references are the only source of names: the line whose target is not in references shows no name of its own', async () => {
    const html = await render();
    expect(html).toContain('a handful of olives');
    expect(html).not.toContain(iri(OLIVE_ID));
    expect(html).not.toContain(iri(LEMONGRASS_ID));
    expect(html).not.toContain(iri(FIG_ID));
  });
});
