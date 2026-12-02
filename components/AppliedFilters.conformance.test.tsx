/**
 * Conformance tests, the applied-filters row and its place on the home page
 * (decisions 304, 305). Written by Claude chat before implementation; Claude Code does not
 * edit this file. Logic rules: lib/applied-filters.conformance.test.ts.
 * Ticket: https://linear.app/2-find/issue/2FI-824
 *
 * Interface: components/AppliedFilters.tsx, a client component ('use client'), default export,
 * props { filters: AppliedFilter[]; onRemove: (id: string) => void; onClearAll: () => void;
 * emptyFocusId: string }.
 *   - No filters: renders nothing.
 *   - Otherwise one element with role="group" and aria-label="Applied filters" holding, in
 *     order, one <button type="button"> per filter and then a "Clear all" <button>.
 *   - A filter button's visible text is `${typeLabel}: ${name}` followed by a remove mark in
 *     an aria-hidden span; its aria-label is `Remove ${typeLabel}: ${name}` (contains the
 *     visible text: WCAG 2.5.3 Label in Name). Pressing it calls onRemove(id).
 *   - "Clear all" has the visible text Clear all and no aria-label; pressing it calls onClearAll.
 *   - Every button has the Tailwind classes min-h-6 and min-w-6 (24 by 24 CSS px, WCAG 2.2
 *     SC 2.5.8), a focus-visible outline, and colours from the site tokens only (no hex).
 *   - Focus: after onRemove, focus moves to the button of focusAfterRemove(...) from
 *     lib/applied-filters.ts; when that is null, or after Clear all, to the element with
 *     id emptyFocusId.
 * components/SearchInput.tsx: the input has id="recipe-search".
 * components/HomePageClient.tsx: renders <AppliedFilters> between the SearchInput and the
 *   ingredient panel, with filters from ingredientFilters(selectedIngredients, ingredients)
 *   and emptyFocusId "recipe-search"; onRemove deselects that ingredient; onClearAll clears
 *   the selections and refetches with the current search text (decision 305). The
 *   "Clear filters" button is gone.
 * components/IngredientFilterPanel.tsx: the "Filtering:" summary is gone.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { AppliedFilter } from '@/lib/applied-filters';

const AppliedFilters = (await import('@/components/AppliedFilters')).default;
const SearchInput = (await import('@/components/SearchInput')).default;
const ROOT = join(__dirname, '..');
const noop = () => {};
const FILTERS: AppliedFilter[] = [
  { id: 'b', typeLabel: 'Ingredient', name: 'tomatoes' },
  { id: 'c', typeLabel: 'Ingredient', name: 'bay leaf' },
];
const render = (filters: AppliedFilter[]) =>
  renderToStaticMarkup(
    createElement(AppliedFilters, { filters, onRemove: noop, onClearAll: noop, emptyFocusId: 'recipe-search' }),
  );
/** Source with comments removed, so a rule can't be met by a comment. */
const code = (rel: string) =>
  readFileSync(join(ROOT, rel), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');

function buttons(html: string): string[] {
  return [...html.matchAll(/<button\b[^>]*>[\s\S]*?<\/button>/g)].map((m) => m[0]);
}
const text = (h: string) => h.replace(/<span[^>]*aria-hidden="true"[^>]*>[\s\S]*?<\/span>/g, '').replace(/<[^>]+>/g, '').trim();
const attr = (h: string, name: string) => new RegExp(`\\b${name}="([^"]*)"`).exec(h)?.[1];

describe('AppliedFilters render (decision 304)', () => {
  it('renders nothing with no filters', () => {
    expect(render([])).toBe('');
  });

  it('one labelled group: a button per filter in order, then Clear all', () => {
    const html = render(FILTERS);
    expect(html).toMatch(/role="group"/);
    expect(attr(html, 'aria-label')).toBe('Applied filters');
    const b = buttons(html);
    expect(b.length).toBe(3);
    expect(b.map(text)).toEqual(['Ingredient: tomatoes', 'Ingredient: bay leaf', 'Clear all']);
  });

  it('filter buttons: accessible name contains the visible text; the remove mark is aria-hidden', () => {
    const b = buttons(render(FILTERS));
    expect(attr(b[0]!, 'aria-label')).toBe('Remove Ingredient: tomatoes');
    expect(attr(b[1]!, 'aria-label')).toBe('Remove Ingredient: bay leaf');
    for (const f of b.slice(0, 2)) expect(f).toMatch(/<span[^>]*aria-hidden="true"[^>]*>[^<]+<\/span>/);
  });

  it('Clear all has no aria-label', () => {
    expect(attr(buttons(render(FILTERS))[2]!, 'aria-label')).toBeUndefined();
  });

  it('every button: type="button", 24 by 24 minimum, focus-visible outline, no hex colours', () => {
    for (const b of buttons(render(FILTERS))) {
      expect(attr(b, 'type')).toBe('button');
      const cls = attr(b, 'class') ?? '';
      expect(cls.split(/\s+/)).toEqual(expect.arrayContaining(['min-h-6', 'min-w-6']));
      expect(cls).toMatch(/focus-visible:outline/);
      expect(cls).not.toMatch(/#[0-9a-fA-F]{3,8}/);
    }
  });

  it('any type label renders the same way (later facets)', () => {
    const b = buttons(render([{ id: 't', typeLabel: 'Category', name: 'Soup' }]));
    expect(text(b[0]!)).toBe('Category: Soup');
    expect(attr(b[0]!, 'aria-label')).toBe('Remove Category: Soup');
  });
});

describe('AppliedFilters source', () => {
  const src = code('components/AppliedFilters.tsx');
  it("is a client component that uses focusAfterRemove and the emptyFocusId", () => {
    expect(src).toMatch(/^\s*['"]use client['"]/);
    expect(src).toMatch(/import\s*\{[^}]*\bfocusAfterRemove\b[^}]*\}\s*from\s*'@\/lib\/applied-filters'/);
    expect(src).toMatch(/\bfocusAfterRemove\s*\(/);
    expect(src).toMatch(/\bemptyFocusId\b/);
    // Both focus paths: a filter button (next or previous) and the emptyFocusId element.
    expect(src).toMatch(/getElementById\(\s*emptyFocusId\s*\)[\s\S]{0,40}\.focus\(\)/);
    expect((src.match(/\.focus\(\)/g) ?? []).length).toBeGreaterThanOrEqual(2);
  });
});

describe('home page wiring (decisions 304, 305)', () => {
  it('the recipe search input has id="recipe-search"', () => {
    const html = renderToStaticMarkup(createElement(SearchInput, { value: '', onChange: noop }));
    expect(attr(html, 'id')).toBe('recipe-search');
  });

  it('HomePageClient renders AppliedFilters from ingredientFilters, focus fallback recipe-search', () => {
    const src = code('components/HomePageClient.tsx');
    expect(src).toMatch(/import AppliedFilters from '\.\/AppliedFilters'|import AppliedFilters from '@\/components\/AppliedFilters'/);
    expect(src).toMatch(/<AppliedFilters\b/);
    expect(src).toMatch(/import\s*\{[^}]*\bingredientFilters\b[^}]*\}\s*from\s*'@\/lib\/applied-filters'/);
    expect(src).toMatch(/\bingredientFilters\s*\(\s*selectedIngredients\s*,\s*ingredients\s*\)/);
    expect(src).toMatch(/emptyFocusId\s*=\s*"recipe-search"/);
  });

  it('AppliedFilters sits after the SearchInput and before the ingredient panel', () => {
    const src = code('components/HomePageClient.tsx');
    const s = src.indexOf('<SearchInput');
    const a = src.indexOf('<AppliedFilters');
    const p = src.indexOf('<IngredientFilterPanel');
    expect(s).toBeGreaterThan(-1);
    expect(a).toBeGreaterThan(s);
    expect(p).toBeGreaterThan(a);
  });

  it('the "Clear filters" button is gone, and nothing clears the recipe search text (decision 305)', () => {
    const src = code('components/HomePageClient.tsx');
    expect(src).not.toMatch(/Clear filters/);
    expect(src).not.toMatch(/setSearchText\(\s*(''|"")\s*\)/);
  });

  it('Clear all refetches with the current search text, not an empty query (decision 305)', () => {
    const src = code('components/HomePageClient.tsx');
    expect(src).not.toMatch(/fetchResults\(\s*(''|"")\s*,\s*new Set/);
    expect(src).toMatch(/fetchResults\(\s*searchText\s*,\s*new Set/);
  });

  it('the "Filtering:" summary is gone from the ingredient panel', () => {
    const src = code('components/IngredientFilterPanel.tsx');
    expect(src).not.toMatch(/Filtering:/);
    expect(src).not.toMatch(/\bfilterSummary\b/);
  });
});
