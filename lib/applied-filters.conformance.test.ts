/**
 * Conformance tests, the applied-filters row's logic (decisions 304, 305).
 * Written by Claude chat before implementation; Claude Code does not edit this file.
 *
 * Decision 304 (Ted, 2026-12-02): the home page shows one applied-filters row: each applied
 * filter as a button with its type and value ("Ingredient: tomatoes") and a remove mark, plus
 * "Clear all". Each entry carries its type label, so later facets and content types reuse it.
 * Decision 305: "Clear all" clears the filters only; the recipe search text stays.
 * Ticket: https://linear.app/2-find/issue/2FI-824 (done-when: keyboard focus is never lost;
 * after a removal it moves to the next filter's button, or the previous one if it was the
 * last; with no filters left it moves to the recipe search box).
 *
 * Interface: lib/applied-filters.ts, safe in the browser (imports types only), exports
 *   interface AppliedFilter { id: string; typeLabel: string; name: string }
 *   ingredientFilters(selected: Set<string>, ingredients: IngredientSummary[]): AppliedFilter[]
 *     - one entry per selected id, in the set's order (selection order), typeLabel
 *       'Ingredient', name from the matching ingredient;
 *     - a selected id with no matching ingredient is left out (render what you receive).
 *   focusAfterRemove(ids: string[], removedId: string): string | null
 *     - ids is the row's order before the removal; returns the id after removedId, else the
 *       one before it, else null (no filters left: focus goes to the recipe search box).
 *     - an id not in the list returns ids[0] ?? null.
 */
import { describe, expect, it } from 'vitest';
import type { IngredientSummary } from '@/types/ingredient';
import { focusAfterRemove, ingredientFilters } from '@/lib/applied-filters';

function ing(id: string, name: string): IngredientSummary {
  return { id, name, path: `/ingredients/${id}`, category: 'Vegetable', alternateNames: [] };
}

const INGS = [ing('a', 'basil'), ing('b', 'tomatoes'), ing('c', 'bay leaf')];

describe('ingredientFilters (decision 304)', () => {
  it('no selection gives no entries', () => {
    expect(ingredientFilters(new Set(), INGS)).toEqual([]);
  });

  it('entries follow selection order, not ingredient order, with the Ingredient type label', () => {
    expect(ingredientFilters(new Set(['b', 'c', 'a']), INGS)).toEqual([
      { id: 'b', typeLabel: 'Ingredient', name: 'tomatoes' },
      { id: 'c', typeLabel: 'Ingredient', name: 'bay leaf' },
      { id: 'a', typeLabel: 'Ingredient', name: 'basil' },
    ]);
  });

  it('a selected id with no matching ingredient is left out', () => {
    expect(ingredientFilters(new Set(['gone', 'b']), INGS)).toEqual([
      { id: 'b', typeLabel: 'Ingredient', name: 'tomatoes' },
    ]);
  });

  it('entries have exactly the three fields', () => {
    const [e] = ingredientFilters(new Set(['a']), INGS);
    expect(Object.keys(e!).sort()).toEqual(['id', 'name', 'typeLabel']);
  });
});

describe('focusAfterRemove (2FI-824 focus rule)', () => {
  it('moves to the next filter', () => {
    expect(focusAfterRemove(['a', 'b', 'c'], 'a')).toBe('b');
    expect(focusAfterRemove(['a', 'b', 'c'], 'b')).toBe('c');
  });

  it('moves to the previous filter when the last one is removed', () => {
    expect(focusAfterRemove(['a', 'b', 'c'], 'c')).toBe('b');
  });

  it('returns null when the only filter is removed', () => {
    expect(focusAfterRemove(['a'], 'a')).toBeNull();
    expect(focusAfterRemove([], 'a')).toBeNull();
  });

  it('an id not in the list gives the first filter', () => {
    expect(focusAfterRemove(['a', 'b'], 'z')).toBe('a');
  });
});
