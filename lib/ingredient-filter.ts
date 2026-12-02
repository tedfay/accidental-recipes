import type { IngredientSummary } from '@/types/ingredient';

/**
 * Display order for ingredient categories in the home page panel (decision 299).
 * Sets order only: a category not on the list is shown after the listed ones.
 */
export const CATEGORY_ORDER: readonly string[] = [
  'protein',
  'legume',
  'vegetable',
  'fruit',
  'allium',
  'herb',
  'spice',
  'starch',
  'dairy',
  'fat',
  'flavor_base',
  'acid',
  'liquid',
  'sweetener',
  'condiment',
  'nut',
  'seed',
  'alcohol',
  'leavening',
  'thickener',
  'other',
];

/** Category name lowercased with spaces and underscores removed. */
function categoryKey(category: string | null): string {
  return (category || 'other').toLowerCase().replace(/[\s_]+/g, '');
}

const ORDER_INDEX = new Map(CATEGORY_ORDER.map((c, i) => [categoryKey(c), i]));

function isAvailable(
  ing: IngredientSummary,
  frequencyMap: Record<string, number>,
  selected: Set<string>,
): boolean {
  return (frequencyMap[ing.id] ?? 0) > 0 || selected.has(ing.id);
}

/** Name or any alternate name contains the lowercased text (decision 303). */
function containsText(ing: IngredientSummary, needle: string): boolean {
  return (
    ing.name.toLowerCase().includes(needle) ||
    ing.alternateNames.some((alt) => alt.toLowerCase().includes(needle))
  );
}

/**
 * Groups available ingredients whose name or alternate name contains the filter text
 * (decisions 299 and 303).
 */
export function groupIngredients(
  ingredients: IngredientSummary[],
  frequencyMap: Record<string, number>,
  selected: Set<string>,
  filterText: string,
): { key: string; items: IngredientSummary[] }[] {
  const needle = filterText.trim().toLowerCase();
  const groups = new Map<string, IngredientSummary[]>();

  for (const ing of ingredients) {
    if (!isAvailable(ing, frequencyMap, selected)) continue;
    if (needle && !containsText(ing, needle)) continue;
    const key = categoryKey(ing.category);
    const list = groups.get(key);
    if (list) list.push(ing);
    else groups.set(key, [ing]);
  }

  for (const list of groups.values()) {
    list.sort((a, b) => (frequencyMap[b.id] ?? 0) - (frequencyMap[a.id] ?? 0));
  }

  const keys = [...groups.keys()].sort((a, b) => {
    const ia = ORDER_INDEX.get(a);
    const ib = ORDER_INDEX.get(b);
    if (ia !== undefined && ib !== undefined) return ia - ib;
    if (ia !== undefined) return -1;
    if (ib !== undefined) return 1;
    return a < b ? -1 : a > b ? 1 : 0;
  });

  return keys.map((key) => ({ key, items: groups.get(key)! }));
}

/** What Return in the ingredient box does (decisions 300 and 303). */
export function resolveIngredientEnter(
  text: string,
  ingredients: IngredientSummary[],
  frequencyMap: Record<string, number>,
  selected: Set<string>,
): { select: string | null; message: string | null } {
  const typed = text.trim();
  if (!typed) return { select: null, message: null };
  const needle = typed.toLowerCase();

  const available = ingredients.filter((ing) => isAvailable(ing, frequencyMap, selected));
  const exact = available.filter(
    (ing) =>
      ing.name.toLowerCase() === needle ||
      ing.alternateNames.some((alt) => alt.toLowerCase() === needle),
  );
  const matches =
    exact.length > 0 ? exact : available.filter((ing) => containsText(ing, needle));

  if (matches.length === 1) {
    const id = matches[0].id;
    return { select: selected.has(id) ? null : id, message: null };
  }
  if (matches.length > 1) {
    return { select: null, message: `${matches.length} ingredients match "${typed}". Pick one below.` };
  }
  return { select: null, message: `No ingredient matches "${typed}".` };
}
