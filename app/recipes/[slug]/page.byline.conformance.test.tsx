/**
 * Conformance tests, the author page: the byline on recipe pages.
 * Written by Claude chat before implementation; Claude Code does not edit this file.
 *
 * Decision 277 E (Ted, 2026-12-01, Biga decision log): each recipe page shows a byline,
 * "By {name}", linked to the author's page, taken from the recipe's references (the summary
 * of the record its author credit points to); no link when the summary has no url (decision
 * 220). Decision 222: pages take names and links from references and never look records up.
 *
 * Interface: app/recipes/[slug]/page.tsx renders, after the hero placeholder (which holds the
 * H1) and before the headnote, one <p> whose text is "By " and each author's name, for each
 * credit with role "author" whose `who` is in references with a name; names joined with
 * " and " when there are two. The name is a link (path only, from pagePath, class
 * link-secondary) when its summary has a url, plain text when it has none. No credit, or no
 * author in references, means no byline element at all. Markup inside the <p> is free.
 */
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HOST, iri, JSONLD, RECIPE_DEFAULTS, recipeRecord, recipeReferences } from '@/test-support/cutover-fixtures';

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

const TED_ID = 'b8ac84c4-3da7-4a41-ad50-64b48082e9b2';
const ANN_ID = '99999999-9999-4999-8999-999999999999';
const TED = { type: 'Person', name: 'Ted Fay', url: `${HOST}/about/ted-fay` };

function answer(credits: unknown, extraRefs: Record<string, unknown>) {
  return {
    record: recipeRecord({ credits }),
    siteDefaults: RECIPE_DEFAULTS,
    references: { ...recipeReferences(), ...extraRefs },
  };
}


/** The byline <p>: the first <p> whose text starts with "By ". */
function byline(html: string): { text: string; inner: string } | undefined {
  for (const m of html.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)) {
    const text = m[1]!.replace(/<[^>]+>/g, '');
    if (text.startsWith('By ')) return { text, inner: m[1]! };
  }
  return undefined;
}

beforeEach(() => {
  getJsonLd.mockReset().mockResolvedValue(JSONLD);
  getContent.mockReset().mockResolvedValue(answer([{ role: 'author', who: iri(TED_ID) }], { [iri(TED_ID)]: TED }));
});

describe('recipe byline (decision 277 E)', () => {
  it('"By Ted Fay", the name linked to the author page by path', async () => {
    const html = await render();
    const b = byline(html);
    expect(b?.text).toBe('By Ted Fay');
    expect(b!.inner).toMatch(/<a [^>]*href="\/about\/ted-fay"[^>]*>Ted Fay<\/a>/);
    expect(b!.inner).toMatch(/<a [^>]*class="link-secondary"/);
    expect(html).not.toContain(`href="${HOST}/about/`);
  });

  it('sits after the H1 and before the headnote', async () => {
    const html = await render();
    const h1 = html.indexOf('</h1>');
    const by = html.indexOf(byline(html)!.inner);
    const headnote = html.indexOf('Sweet figs and');
    expect(h1).toBeGreaterThan(-1);
    expect(by).toBeGreaterThan(h1);
    expect(headnote).toBeGreaterThan(by);
  });

  it('a summary with no url: the name as plain text, no link (decision 220)', async () => {
    getContent.mockResolvedValue(answer([{ role: 'author', who: iri(TED_ID) }], { [iri(TED_ID)]: { type: 'Person', name: 'Ted Fay' } }));
    const html = await render();
    const b = byline(html);
    expect(b?.text).toBe('By Ted Fay');
    expect(b!.inner).not.toContain('<a');
  });

  it('two authors: joined with " and "', async () => {
    getContent.mockResolvedValue(answer(
      [{ role: 'author', who: iri(TED_ID) }, { role: 'author', who: iri(ANN_ID) }],
      { [iri(TED_ID)]: TED, [iri(ANN_ID)]: { type: 'Person', name: 'Ann Fay', url: `${HOST}/about/ann-fay` } },
    ));
    const b = byline(await render());
    expect(b?.text).toBe('By Ted Fay and Ann Fay');
    expect(b!.inner).toMatch(/href="\/about\/ted-fay"[^>]*>Ted Fay</);
    expect(b!.inner).toMatch(/href="\/about\/ann-fay"[^>]*>Ann Fay</);
  });

  it('no byline: no credits; a credit not in references (a draft or an outside address); a non-author role', async () => {
    for (const [credits, refs] of [
      [undefined, {}],
      [[{ role: 'author', who: 'https://www.2findmarketing.com/about/ted-fay' }], {}],
      [[{ role: 'author', who: iri(TED_ID) }], {}],
      [[{ role: 'photographer', who: iri(TED_ID) }], { [iri(TED_ID)]: TED }],
    ] as const) {
      getContent.mockResolvedValue(answer(credits, refs as Record<string, unknown>));
      expect(byline(await render()), JSON.stringify(credits)).toBeUndefined();
    }
  });
});
