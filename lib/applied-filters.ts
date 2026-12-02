/**
 * The applied-filters row's logic (decisions 304, 305). Safe in the browser: imports types only.
 */
import type { IngredientSummary } from '@/types/ingredient';

/** One applied filter: its id, its type label ("Ingredient") and its value's name. */
export interface AppliedFilter {
  id: string;
  typeLabel: string;
  name: string;
}

/**
 * One entry per selected ingredient id, in selection order. A selected id with no matching
 * ingredient is left out.
 */
export function ingredientFilters(
  selected: Set<string>,
  ingredients: IngredientSummary[],
): AppliedFilter[] {
  const byId = new Map(ingredients.map((ing) => [ing.id, ing.name]));
  const out: AppliedFilter[] = [];
  for (const id of selected) {
    const name = byId.get(id);
    if (name !== undefined) out.push({ id, typeLabel: 'Ingredient', name });
  }
  return out;
}

/**
 * The id to focus after removedId is removed from ids (the row's order before the removal):
 * the next one, else the previous one, else null. An id not in the list gives ids[0] ?? null.
 */
export function focusAfterRemove(ids: string[], removedId: string): string | null {
  const i = ids.indexOf(removedId);
  if (i === -1) return ids[0] ?? null;
  return ids[i + 1] ?? ids[i - 1] ?? null;
}
