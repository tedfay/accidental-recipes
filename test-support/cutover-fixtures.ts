/**
 * Fixtures for the step 2g2 conformance tests (2FI-789): answers shaped as biga-mcp PR #27
 * returns them (generic tools, head abcf311) plus decision 222's references (commit 5551928
 * on the same branch). Values follow migration 0002: identity addresses
 * https://accidentalrecipes.com/id/{uuid}, recipe urls /recipes/{slug}, ingredient urls
 * /ingredients/{wikidataId} (decision 198), Term urls /terms/{slug}.
 *
 * Written by Claude chat before implementation. Claude Code does not edit this file.
 */

export const HOST = 'https://accidentalrecipes.com';
export const iri = (uuid: string) => `${HOST}/id/${uuid}`;

export const RECIPE_ID = '11111111-1111-4111-8111-111111111111';
export const FIG_ID = '22222222-2222-4222-8222-222222222222';
export const LEMONGRASS_ID = '33333333-3333-4333-8333-333333333333';
export const OLIVE_ID = '44444444-4444-4444-8444-444444444444';
export const FRUIT_ID = '55555555-5555-4555-8555-555555555555';
export const GARLIC_ID = '66666666-6666-4666-8666-666666666666';
export const OTHER_RECIPE_ID = '77777777-7777-4777-8777-777777777777';

export type Json = Record<string, any>;

/** A migrated recipe: headnote in narrative.body, lines with and without an item. */
export function recipeRecord(over: Json = {}): Json {
  return {
    id: RECIPE_ID,
    '@id': iri(RECIPE_ID),
    type: 'Recipe',
    context: 'first-party',
    slug: 'fig-salad',
    url: `${HOST}/recipes/fig-salad`,
    canonical: `${HOST}/recipes/fig-salad`,
    name: 'Fig Salad',
    narrative: { body: 'Sweet figs and *sharp* salt.' },
    status: 'live',
    version: 1,
    datePublished: '2022-07-01T12:00:00Z',
    dateModified: '2026-11-30T12:00:00Z',
    schemaTypes: [{ type: 'Recipe', primary: true }],
    components: [
      { id: 'c1', text: '6 ripe figs, halved', item: iri(FIG_ID), qualifiers: ['halved'] },
      { id: 'c2', text: 'a stalk of lemongrass', item: iri(LEMONGRASS_ID) },
      { id: 'c3', text: 'a handful of olives', item: iri(OLIVE_ID) },
      { id: 'c4', text: 'cold water' },
    ],
    procedure: [{ steps: [{ text: 'Halve the figs.' }, { text: 'Serve cold.' }] }],
    ...over,
  };
}

/**
 * get_content's references for recipeRecord (decision 222): figs is a live Entity with a
 * page and a category; lemongrass is in references with no url (decision 220); olives is
 * not in references at all (a draft, hidden from the read key).
 */
export function recipeReferences(): Json {
  return {
    [iri(FIG_ID)]: {
      type: 'Entity',
      name: 'figs',
      url: `${HOST}/ingredients/Q2746643`,
      wikidataId: 'Q2746643',
      facets: { ingredientCategory: [{ '@id': iri(FRUIT_ID), name: 'Fruit', url: `${HOST}/terms/fruit` }] },
    },
    [iri(LEMONGRASS_ID)]: { type: 'Entity', name: 'lemongrass' },
  };
}

export function entityRecord(over: Json = {}): Json {
  return {
    id: GARLIC_ID,
    '@id': iri(GARLIC_ID),
    type: 'Entity',
    context: 'third-party',
    slug: 'garlic',
    urlOverride: `${HOST}/ingredients/Q23400`,
    url: `${HOST}/ingredients/Q23400`,
    canonical: `${HOST}/ingredients/Q23400`,
    name: 'garlic',
    wikidataId: 'Q23400',
    sameAs: ['https://en.wikipedia.org/wiki/Garlic'],
    facets: { ingredientCategory: [iri(FRUIT_ID)] },
    status: 'live',
    version: 1,
    schemaTypes: [{ type: 'Thing', primary: true }],
    ...over,
  };
}

export function termRecord(over: Json = {}): Json {
  return {
    id: FRUIT_ID,
    '@id': iri(FRUIT_ID),
    type: 'Term',
    context: 'first-party',
    slug: 'fruit',
    url: `${HOST}/terms/fruit`,
    canonical: `${HOST}/terms/fruit`,
    name: 'Fruit',
    inDefinedTermSet: 'ingredientCategory',
    status: 'live',
    version: 1,
    schemaTypes: [{ type: 'DefinedTerm', primary: true }],
    ...over,
  };
}

/** siteDefaults as biga-mcp computes them for sites/accidental-recipes.json (decisions 114, 215). */
export const ENTITY_DEFAULTS = { noindex: true, inLanguage: 'en-US' };
export const TERM_DEFAULTS = { noindex: true, inLanguage: 'en-US' };
export const RECIPE_DEFAULTS = { inLanguage: 'en-US' };

export const JSONLD = { '@context': 'https://schema.org', '@type': 'Recipe', name: 'Fig Salad </script>' };
