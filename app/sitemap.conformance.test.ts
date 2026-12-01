/**
 * Conformance tests, step 2g2 (2FI-789): app/sitemap.ts on the generic tools. Written by
 * Claude chat before implementation; Claude Code does not edit this file.
 *
 * 2FI-773 §4 (the places that build /recipes/{slug} use each record's url); decision 228
 * (Term pages are not in the sitemap); ingredient pages stay out (noindex). The sitemap
 * lists indexable, self-canonical pages only, as today.
 *
 * Interface: the default export reads searchContent({ type: 'Recipe', limit: 200 }) and,
 * since decision 277 D (Ted, 2026-12-01), searchContent({ type: 'Person', limit: 200 }).
 * Entries: siteConfig.url, siteConfig.url + '/ingredients', then each recipe's record.url
 * (absolute), then each Person's record.url. A record is left out when it has no url, when
 * robotsFor(record, siteDefaults) says noindex, or when its canonical is not its own url.
 * lastModified: dateModified, else datePublished; the two fixed pages take the latest of
 * the recipes' dates. A failed search leaves out only that search's records.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HOST, iri, recipeRecord, RECIPE_DEFAULTS } from '@/test-support/cutover-fixtures';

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

const PERSON_ID = 'b8ac84c4-3da7-4a41-ad50-64b48082e9b2';
const person = (over: Record<string, unknown> = {}) => ({
  record: {
    id: PERSON_ID, '@id': iri(PERSON_ID), type: 'Person', context: 'first-party', name: 'Ted Fay',
    slug: 'ted-fay', url: `${HOST}/about/ted-fay`, canonical: `${HOST}/about/ted-fay`, status: 'live', version: 2,
    datePublished: '2026-12-01T15:26:00Z', dateModified: '2026-12-02T09:00:00Z', ...over,
  },
  siteDefaults: { inLanguage: 'en-US' },
});
const RECIPES = [
  r('fig-salad', { dateModified: '2026-11-30T12:00:00Z' }),
  r('old-bread', { dateModified: undefined, datePublished: '2009-05-22T19:03:00Z' }),
  r('hidden', { noindex: true }),
  r('reprint', { canonical: 'https://example.org/original-recipe' }),
];
let PEOPLE: unknown[] = [];

beforeEach(() => {
  PEOPLE = [person()];
  searchContent.mockReset().mockImplementation(async (args: { type?: string }) => {
    if (args.type === 'Recipe') return RECIPES;
    if (args.type === 'Person') return PEOPLE;
    throw new Error(`unexpected search ${JSON.stringify(args)}`);
  });
});

describe('sitemap', () => {
  it('asks for live recipes and, decision 277 D, live Person records, by type', async () => {
    await sitemap();
    expect(searchContent).toHaveBeenCalledTimes(2);
    expect(searchContent).toHaveBeenCalledWith({ type: 'Recipe', limit: 200 });
    expect(searchContent).toHaveBeenCalledWith({ type: 'Person', limit: 200 });
  });

  it('lists the fixed pages, each indexable, self-canonical recipe, then each such Person page, by url', async () => {
    const urls = (await sitemap()).map((e) => e.url);
    expect(urls).toEqual([HOST, `${HOST}/ingredients`, `${HOST}/recipes/fig-salad`, `${HOST}/recipes/old-bread`, `${HOST}/about/ted-fay`]);
  });

  it('decision 277 D: a Person page takes its dateModified; the fixed pages keep the latest recipe date', async () => {
    const byUrl = new Map((await sitemap()).map((e) => [e.url, e.lastModified?.toISOString()]));
    expect(byUrl.get(`${HOST}/about/ted-fay`)).toBe('2026-12-02T09:00:00.000Z');
    expect(byUrl.get(HOST)).toBe('2026-11-30T12:00:00.000Z');
  });

  it('a Person with no url, a noindex Person, or one canonical elsewhere is left out', async () => {
    PEOPLE = [
      person({ slug: undefined, url: undefined, canonical: undefined }),
      person({ id: 'p2', url: `${HOST}/about/ann`, canonical: `${HOST}/about/ann`, noindex: true }),
      person({ id: 'p3', url: `${HOST}/about/bo`, canonical: 'https://example.org/bo' }),
    ];
    const urls = (await sitemap()).map((e) => e.url);
    expect(urls.some((u) => u.includes('/about/'))).toBe(false);
  });

  it('a failed Person search leaves the recipes; a failed recipe search leaves the Person page', async () => {
    searchContent.mockImplementation(async (args: { type?: string }) => {
      if (args.type === 'Person') throw new Error('down');
      return RECIPES;
    });
    expect((await sitemap()).map((e) => e.url)).toEqual([HOST, `${HOST}/ingredients`, `${HOST}/recipes/fig-salad`, `${HOST}/recipes/old-bread`]);
    searchContent.mockImplementation(async (args: { type?: string }) => {
      if (args.type === 'Recipe') throw new Error('down');
      return PEOPLE;
    });
    expect((await sitemap()).map((e) => e.url)).toEqual([HOST, `${HOST}/ingredients`, `${HOST}/about/ted-fay`]);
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

  it('both searches failing leaves the two fixed pages', async () => {
    searchContent.mockRejectedValue(new Error('down'));
    expect((await sitemap()).map((e) => e.url)).toEqual([HOST, `${HOST}/ingredients`]);
  });
});
