/**
 * Conformance tests, step 2g2 (2FI-789): app/sitemap.ts on the generic tools. Written by
 * Claude chat before implementation; Claude Code does not edit this file.
 *
 * 2FI-773 §4 (the places that build /recipes/{slug} use each record's url); decision 228
 * (Term pages are not in the sitemap); ingredient pages stay out (noindex). The sitemap
 * lists indexable, self-canonical pages only, as today.
 *
 * Interface: the default export reads searchContent({ type: 'Recipe', limit: 200 }) only.
 * Entries: siteConfig.url, siteConfig.url + '/ingredients', then each recipe's record.url
 * (absolute). A recipe is left out when robotsFor(record, siteDefaults) says noindex or
 * when its canonical is not its own url. lastModified: dateModified, else datePublished;
 * the two fixed pages take the latest of those. A search failure leaves the two fixed pages.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HOST, recipeRecord, RECIPE_DEFAULTS } from '@/test-support/cutover-fixtures';

const searchContent = vi.fn();
vi.mock('@/lib/mcp-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/mcp-client')>()),
  searchContent: (...a: unknown[]) => searchContent(...a),
}));

const sitemap = (await import('@/app/sitemap')).default as () => Promise<{ url: string; lastModified?: Date }[]>;

const r = (slug: string, over: Record<string, unknown> = {}) => ({
  record: recipeRecord({ slug, url: `${HOST}/recipes/${slug}`, canonical: `${HOST}/recipes/${slug}`, ...over }),
  siteDefaults: RECIPE_DEFAULTS,
});

beforeEach(() => {
  searchContent.mockReset().mockResolvedValue([
    r('fig-salad', { dateModified: '2026-11-30T12:00:00Z' }),
    r('old-bread', { dateModified: undefined, datePublished: '2009-05-22T19:03:00Z' }),
    r('hidden', { noindex: true }),
    r('reprint', { canonical: 'https://example.org/original-recipe' }),
  ]);
});

describe('sitemap', () => {
  it('asks for live recipes only, by type', async () => {
    await sitemap();
    expect(searchContent).toHaveBeenCalledTimes(1);
    expect(searchContent).toHaveBeenCalledWith({ type: 'Recipe', limit: 200 });
  });

  it('lists the fixed pages and each indexable, self-canonical recipe by its url', async () => {
    const urls = (await sitemap()).map((e) => e.url);
    expect(urls).toEqual([HOST, `${HOST}/ingredients`, `${HOST}/recipes/fig-salad`, `${HOST}/recipes/old-bread`]);
  });

  it('no Term or ingredient pages', async () => {
    for (const e of await sitemap()) {
      expect(e.url).not.toContain('/terms/');
      expect(e.url).not.toContain('/ingredients/');
    }
  });

  it('lastModified: dateModified, else datePublished; fixed pages take the latest', async () => {
    const byUrl = new Map((await sitemap()).map((e) => [e.url, e.lastModified?.toISOString()]));
    expect(byUrl.get(`${HOST}/recipes/fig-salad`)).toBe('2026-11-30T12:00:00.000Z');
    expect(byUrl.get(`${HOST}/recipes/old-bread`)).toBe('2009-05-22T19:03:00.000Z');
    expect(byUrl.get(HOST)).toBe('2026-11-30T12:00:00.000Z');
  });

  it('a search failure leaves the two fixed pages', async () => {
    searchContent.mockRejectedValue(new Error('down'));
    expect((await sitemap()).map((e) => e.url)).toEqual([HOST, `${HOST}/ingredients`]);
  });
});
