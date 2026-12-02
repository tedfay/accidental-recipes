/**
 * Conformance tests, the home page ingredient panel: grouping by category and the Return key.
 * Written by Claude chat before implementation; Claude Code does not edit this file.
 *
 * Found 2026-12-02 (diagnosis comment on the ingredient Return-key ticket): the panel kept
 * only categories named in its own lowercase list ('vegetable', 'flavor_base'), and since
 * decision 176 the category Term names are sentence case ('Vegetable', 'Flavor base'), so
 * the panel showed "No matching ingredients." for every input.
 *
 * Decision 299 (Ted, 2026-12-02): category names are matched to the order list ignoring
 * case, spaces and underscores; the list sets order only, and a category not on it is
 * shown after the listed ones instead of dropped.
 * Decision 300 (Ted, 2026-12-02): Return in the ingredient box. An ingredient whose name or
 * alternate name matches the typed text exactly (ignoring case) is selected; otherwise, if
 * exactly one ingredient partly matches, it is selected; if several partly match, a message
 * says how many and asks to pick one; if none match, a message says so.
 *
 * Interface: lib/ingredient-filter.ts, safe in the browser (imports types only), exports
 *   CATEGORY_ORDER: readonly string[]   (the panel's order list, moved here unchanged)
 *   groupIngredients(ingredients, frequencyMap, selected, filterText)
 *     => { key: string; items: IngredientSummary[] }[]
 *   resolveIngredientEnter(text, ingredients, frequencyMap, selected)
 *     => { select: string | null; message: string | null }
 * Rules both functions share:
 *   - An ingredient is available when its frequencyMap count is above 0, or it is selected.
 *     Unavailable ingredients are never grouped and never matched.
 *   - A group's key is its category name lowercased with spaces and underscores removed;
 *     a null category counts as 'other'.
 * groupIngredients:
 *   - Keeps available ingredients whose name contains the trimmed filter text, ignoring case
 *     (an empty filter keeps all available ingredients).
 *   - Groups whose key matches a CATEGORY_ORDER entry (normalized the same way) come first,
 *     in list order; the rest follow, sorted by key.
 *   - Items within a group are sorted by count, highest first; equal counts keep input order.
 * resolveIngredientEnter:
 *   - Text is trimmed. Empty text: { select: null, message: null }.
 *   - Exact matches: available ingredients whose name or any alternate name equals the text,
 *     ignoring case. One exact match: it is the match. Several: message, as below.
 *   - Otherwise partial matches: available ingredients whose name contains the text, ignoring
 *     case (the same rule the list uses). One: it is the match. Several or none: message.
 *   - A match not yet selected: { select: id, message: null }. A match already selected:
 *     { select: null, message: null } (Return never deselects).
 *   - Several matches: `${n} ingredients match "${text}". Pick one below.`
 *   - None: `No ingredient matches "${text}".`
 */
import { describe, expect, it } from 'vitest';
import type { IngredientSummary } from '@/types/ingredient';
import {
  CATEGORY_ORDER,
  groupIngredients,
  resolveIngredientEnter,
} from '@/lib/ingredient-filter';

function ing(id: string, name: string, category: string | null, alternateNames: string[] = []): IngredientSummary {
  return { id, name, path: `/ingredients/${id}`, category, alternateNames };
}

// The 21 category names production returned on 2026-12-02, as app/page.tsx passes them.
const PRODUCTION_CATEGORIES = [
  'Spice', 'Vegetable', 'Dairy', 'Protein', 'Herb', 'Starch', 'Flavor base', 'Fruit', 'Other',
  'Fat', 'Legume', 'Nut', 'Allium', 'Sweetener', 'Seed', 'Condiment', 'Acid', 'Leavening',
  'Liquid', 'Alcohol', 'Thickener',
];

const TOMATOES = [
  ing('t1', 'crushed tomatoes', 'Vegetable'),
  ing('t2', 'tomato paste', 'Flavor base'),
  ing('t3', 'tomato sauce', 'Flavor base'),
  ing('t4', 'tomatoes', 'Vegetable'),
];
const COUNTS: Record<string, number> = { t1: 1, t2: 1, t3: 1, t4: 1, c1: 3, z0: 0 };
const POOL = [
  ...TOMATOES,
  ing('c1', 'coriander', 'Herb', ['cilantro']),
  ing('z0', 'tomatillo', 'Vegetable'),
];

describe('CATEGORY_ORDER', () => {
  it('is the panel list, unchanged', () => {
    expect([...CATEGORY_ORDER]).toEqual([
      'protein', 'legume', 'vegetable', 'fruit', 'allium', 'herb', 'spice', 'starch', 'dairy',
      'fat', 'flavor_base', 'acid', 'liquid', 'sweetener', 'condiment', 'nut', 'seed',
      'alcohol', 'leavening', 'thickener', 'other',
    ]);
  });
});

describe('groupIngredients (decision 299)', () => {
  it('production category names all appear, in the list order', () => {
    const ings = PRODUCTION_CATEGORIES.map((c, i) => ing(`p${i}`, `item ${i}`, c));
    const counts = Object.fromEntries(ings.map((x) => [x.id, 1]));
    const groups = groupIngredients(ings, counts, new Set(), '');
    expect(groups.map((g) => g.key)).toEqual([
      'protein', 'legume', 'vegetable', 'fruit', 'allium', 'herb', 'spice', 'starch', 'dairy',
      'fat', 'flavorbase', 'acid', 'liquid', 'sweetener', 'condiment', 'nut', 'seed',
      'alcohol', 'leavening', 'thickener', 'other',
    ]);
    expect(groups.flatMap((g) => g.items).length).toBe(21);
  });

  it('a category not on the list is kept and comes after the listed ones, sorted by key', () => {
    const ings = [
      ing('b', 'nori', 'Sea vegetable'),
      ing('a', 'shiitake', 'Mushroom'),
      ing('c', 'lemon', 'Fruit'),
      ing('d', 'mystery', null),
    ];
    const groups = groupIngredients(ings, { a: 1, b: 1, c: 1, d: 1 }, new Set(), '');
    expect(groups.map((g) => g.key)).toEqual(['fruit', 'other', 'mushroom', 'seavegetable']);
  });

  it("a null category and 'Other' share one group", () => {
    const ings = [ing('a', 'x', null), ing('b', 'y', 'Other')];
    const groups = groupIngredients(ings, { a: 1, b: 2 }, new Set(), '');
    expect(groups).toEqual([{ key: 'other', items: [ings[1], ings[0]] }]);
  });

  it('snake_case, sentence case and upper case land in one group', () => {
    const ings = [ing('a', 'x', 'flavor_base'), ing('b', 'y', 'Flavor base'), ing('c', 'z', 'FLAVOR BASE')];
    const groups = groupIngredients(ings, { a: 1, b: 1, c: 1 }, new Set(), '');
    expect(groups.map((g) => g.key)).toEqual(['flavorbase']);
    expect(groups[0].items.map((i) => i.id)).toEqual(['a', 'b', 'c']);
  });

  it('typing "tomato" lists the four tomato ingredients, not "No matching ingredients"', () => {
    const groups = groupIngredients(POOL, COUNTS, new Set(), 'tomato');
    expect(groups.map((g) => g.key)).toEqual(['vegetable', 'flavorbase']);
    expect(groups.flatMap((g) => g.items.map((i) => i.id))).toEqual(['t1', 't4', 't2', 't3']);
  });

  it('the filter ignores case and surrounding spaces', () => {
    const groups = groupIngredients(POOL, COUNTS, new Set(), '  TOMATO PASTE ');
    expect(groups.flatMap((g) => g.items.map((i) => i.id))).toEqual(['t2']);
  });

  it('an ingredient with no recipes is left out unless selected', () => {
    expect(groupIngredients(POOL, COUNTS, new Set(), 'tomatillo')).toEqual([]);
    const sel = groupIngredients(POOL, COUNTS, new Set(['z0']), 'tomatillo');
    expect(sel.flatMap((g) => g.items.map((i) => i.id))).toEqual(['z0']);
  });

  it('items are sorted by count, highest first, equal counts in input order', () => {
    const ings = [ing('a', 'a', 'Herb'), ing('b', 'b', 'Herb'), ing('c', 'c', 'Herb')];
    const groups = groupIngredients(ings, { a: 1, b: 5, c: 1 }, new Set(), '');
    expect(groups[0].items.map((i) => i.id)).toEqual(['b', 'a', 'c']);
  });
});

describe('resolveIngredientEnter (decision 300)', () => {
  const none = new Set<string>();

  it('empty or blank text does nothing', () => {
    expect(resolveIngredientEnter('', POOL, COUNTS, none)).toEqual({ select: null, message: null });
    expect(resolveIngredientEnter('   ', POOL, COUNTS, none)).toEqual({ select: null, message: null });
  });

  it('an exact name selects it even when other names contain the text', () => {
    expect(resolveIngredientEnter('tomatoes', POOL, COUNTS, none)).toEqual({ select: 't4', message: null });
  });

  it('an exact name ignores case and surrounding spaces', () => {
    expect(resolveIngredientEnter('  Tomato Paste ', POOL, COUNTS, none)).toEqual({ select: 't2', message: null });
  });

  it('an exact alternate name selects the ingredient', () => {
    expect(resolveIngredientEnter('Cilantro', POOL, COUNTS, none)).toEqual({ select: 'c1', message: null });
  });

  it('one partial match selects it', () => {
    expect(resolveIngredientEnter('crushed', POOL, COUNTS, none)).toEqual({ select: 't1', message: null });
  });

  it('several partial matches give the count message, with the text as typed (trimmed)', () => {
    expect(resolveIngredientEnter(' tomato ', POOL, COUNTS, none)).toEqual({
      select: null,
      message: '4 ingredients match "tomato". Pick one below.',
    });
  });

  it('several exact matches give the count message', () => {
    const dup = [ing('a', 'salt', 'Spice'), ing('b', 'Salt', 'Spice')];
    expect(resolveIngredientEnter('salt', dup, { a: 1, b: 1 }, none)).toEqual({
      select: null,
      message: '2 ingredients match "salt". Pick one below.',
    });
  });

  it('no match gives the none message', () => {
    expect(resolveIngredientEnter('saffron', POOL, COUNTS, none)).toEqual({
      select: null,
      message: 'No ingredient matches "saffron".',
    });
  });

  it('partial matches use names only, not alternate names (same rule as the list)', () => {
    expect(resolveIngredientEnter('cilan', POOL, COUNTS, none)).toEqual({
      select: null,
      message: 'No ingredient matches "cilan".',
    });
  });

  it('an ingredient with no recipes is not matched unless selected', () => {
    expect(resolveIngredientEnter('tomatillo', POOL, COUNTS, none)).toEqual({
      select: null,
      message: 'No ingredient matches "tomatillo".',
    });
  });

  it('Return on an already selected ingredient keeps it selected and says nothing', () => {
    expect(resolveIngredientEnter('tomatoes', POOL, COUNTS, new Set(['t4']))).toEqual({ select: null, message: null });
    expect(resolveIngredientEnter('tomatillo', POOL, COUNTS, new Set(['z0']))).toEqual({ select: null, message: null });
  });
});
