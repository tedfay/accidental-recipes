/**
 * Conformance tests, step 2g2 (2FI-789): lib/record-page.ts, the page attributes every
 * record page (recipe, ingredient, Term) takes from a record. Written by Claude chat before
 * implementation; Claude Code does not edit this file.
 *
 * Decisions (2FI-626, Ted, 2026-11-30, step 2g2 sheet):
 *   224 [C] internal links are paths from each record's url; page routes find their record
 *           by the site host plus their own path; the canonical tag stays absolute
 *   225 [D] meta description: first present of metaDescription, narrative.description,
 *           narrative.summary, narrative.body, Markdown stripped; none means none
 *   226 [E] <title> is seoTitle, else name (the layout adds the site suffix); no slug fallback
 *   114, 215 and 2FI-789's done-when: robots uses record.noindex, falling back to
 *           siteDefaults.noindex; noindex renders as "noindex, follow"
 *
 * Interface (Claude chat's choices):
 *   recordUrlFor(path)   siteConfig.url + path (the address get_content is asked for)
 *   pagePath(url)        for a url on siteConfig.url's origin: its path (plus query and
 *                        hash, if any); any other url is returned unchanged
 *   pageTitle(record)    string | undefined
 *   metaDescription(record) string | undefined; Markdown stripped: link and image syntax
 *                        keep their text, emphasis and code markers and leading heading
 *                        markers go, runs of whitespace (newlines included) become one
 *                        space, the result is trimmed; an empty result counts as absent
 *   robotsFor(record, siteDefaults) { index: false, follow: true } when the record's
 *                        noindex (or, when the record has none, siteDefaults.noindex) is
 *                        true; undefined otherwise (no robots tag, the default)
 * Tests run with NEXT_PUBLIC_SITE_URL unset, so siteConfig.url is https://accidentalrecipes.com.
 */
import { describe, expect, it } from 'vitest';
import { metaDescription, pagePath, pageTitle, recordUrlFor, robotsFor } from '@/lib/record-page';

const HOST = 'https://accidentalrecipes.com';

describe('decision 224: addresses', () => {
  it('recordUrlFor puts the site host in front of a path', () => {
    expect(recordUrlFor('/recipes/fig-salad')).toBe(`${HOST}/recipes/fig-salad`);
    expect(recordUrlFor('/ingredients/Q23400')).toBe(`${HOST}/ingredients/Q23400`);
    expect(recordUrlFor('/terms/fruit')).toBe(`${HOST}/terms/fruit`);
  });

  it('pagePath turns a url on the site into its path', () => {
    expect(pagePath(`${HOST}/recipes/fig-salad`)).toBe('/recipes/fig-salad');
    expect(pagePath(`${HOST}/ingredients/Q23400`)).toBe('/ingredients/Q23400');
    expect(pagePath(`${HOST}/terms/fruit?x=1#top`)).toBe('/terms/fruit?x=1#top');
  });

  it('pagePath leaves any other url unchanged', () => {
    expect(pagePath('https://en.wikipedia.org/wiki/Garlic')).toBe('https://en.wikipedia.org/wiki/Garlic');
    expect(pagePath('https://www.accidentalrecipes.com/recipes/x')).toBe('https://www.accidentalrecipes.com/recipes/x');
    expect(pagePath('https://accidentalrecipes.com.example.org/recipes/x')).toBe('https://accidentalrecipes.com.example.org/recipes/x');
  });

  it('round trip: recordUrlFor(pagePath(url)) is the url', () => {
    const url = `${HOST}/ingredients/lemongrass`;
    expect(recordUrlFor(pagePath(url))).toBe(url);
  });
});

describe('decision 226: page title', () => {
  it('seoTitle first', () => {
    expect(pageTitle({ seoTitle: 'Best Fig Salad', name: 'Fig Salad' })).toBe('Best Fig Salad');
  });
  it('then name', () => {
    expect(pageTitle({ name: 'Fig Salad' })).toBe('Fig Salad');
  });
  it('no slug fallback: no seoTitle and no name gives undefined', () => {
    expect(pageTitle({ slug: 'fig-salad' })).toBeUndefined();
  });
  it('the alternate names are not part of the title (garlic page check, 2FI-780)', () => {
    expect(pageTitle({ name: 'garlic', alternateName: ['garlic plant', 'allium sativum'] })).toBe('garlic');
  });
});

describe('decision 225: meta description', () => {
  it('the order: metaDescription, narrative.description, narrative.summary, narrative.body', () => {
    const narrative = { description: 'D', summary: 'S', body: 'B' };
    expect(metaDescription({ metaDescription: 'M', narrative })).toBe('M');
    expect(metaDescription({ narrative })).toBe('D');
    expect(metaDescription({ narrative: { summary: 'S', body: 'B' } })).toBe('S');
    expect(metaDescription({ narrative: { body: 'B' } })).toBe('B');
  });

  it('none of them gives undefined', () => {
    expect(metaDescription({ name: 'Toast' })).toBeUndefined();
    expect(metaDescription({ narrative: {} })).toBeUndefined();
  });

  it('a migrated headnote (narrative.body) of plain text comes through unchanged', () => {
    const body = "My mother's corned beef, the way she made it every March. Serves 6.";
    expect(metaDescription({ narrative: { body } })).toBe(body);
  });

  it('Markdown stripped: links and images keep their text, markers go, whitespace collapses', () => {
    const body = '# Figs\n\nSweet **figs** and *sharp* salt, from [the market](https://example.org "x").\n\n![A bowl](/a.jpg) `raw`  _now_.';
    expect(metaDescription({ narrative: { body } })).toBe('Figs Sweet figs and sharp salt, from the market. A bowl raw now.');
  });

  it('a field that strips to nothing counts as absent and the next one is used', () => {
    expect(metaDescription({ metaDescription: '  ', narrative: { body: 'B' } })).toBe('B');
  });
});

describe('robots (decisions 114, 215; 2FI-789 done-when)', () => {
  const NOINDEX = { index: false, follow: true };
  it('record.noindex true gives noindex, follow', () => {
    expect(robotsFor({ noindex: true }, {})).toEqual(NOINDEX);
  });
  it('no record.noindex: siteDefaults.noindex decides (migrated Entities carry none)', () => {
    expect(robotsFor({}, { noindex: true, inLanguage: 'en-US' })).toEqual(NOINDEX);
  });
  it('the record wins over siteDefaults when it has its own value', () => {
    expect(robotsFor({ noindex: false }, { noindex: true })).toBeUndefined();
  });
  it('neither: no robots tag', () => {
    expect(robotsFor({}, { inLanguage: 'en-US' })).toBeUndefined();
    expect(robotsFor({}, {})).toBeUndefined();
  });
});
