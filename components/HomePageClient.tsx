'use client';

import { useState, useCallback, useRef, useEffect, lazy, Suspense } from 'react';
import type { SearchResult } from '@/types/recipe';
import type { IngredientSummary } from '@/types/ingredient';
import SearchInput from './SearchInput';
import RecipeGrid from './RecipeGrid';

const IngredientFilterPanel = lazy(() => import('./IngredientFilterPanel'));

const SESSION_KEY = 'biga_session_filter';
const DEBOUNCE_MS = 300;

interface SessionFilter {
  selectedIngredients: string[];
}

function loadSession(): SessionFilter | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as SessionFilter;
  } catch {
    return null;
  }
}

function saveSession(selected: Set<string>) {
  if (typeof window === 'undefined') return;
  const data: SessionFilter = { selectedIngredients: [...selected] };
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(data));
}

function clearSession() {
  if (typeof window === 'undefined') return;
  sessionStorage.removeItem(SESSION_KEY);
}

function toPath(url: string): string {
  try { return new URL(url).pathname; } catch { return url; }
}

function mapResult(item: { record: Record<string, unknown> }): SearchResult {
  const r = item.record;
  const url = r.url as string | undefined;
  const narrative = r.narrative as Record<string, unknown> | undefined;
  return {
    path: url ? toPath(url) : '/',
    name: (r.name as string) ?? '',
    headnote: (narrative?.body as string) ?? null,
    ingredientCount: Array.isArray(r.components) ? r.components.length : 0,
  };
}

interface HomePageClientProps {
  initialRecipes: SearchResult[];
  ingredients: IngredientSummary[];
  frequencyMap: Record<string, number>;
}

export default function HomePageClient({
  initialRecipes,
  ingredients,
  frequencyMap,
}: HomePageClientProps) {
  const [recipes, setRecipes] = useState<SearchResult[]>(initialRecipes);
  const [searchText, setSearchText] = useState('');
  const [selectedIngredients, setSelectedIngredients] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const restoredRef = useRef(false);

  const fetchResults = useCallback(async (query: string, ids: Set<string>) => {
    setLoading(true);
    setError(null);
    try {
      const args: Record<string, unknown> = { type: 'Recipe', limit: 56 };
      const trimmed = query.trim();
      if (trimmed.length > 0) args.query = trimmed;
      if (ids.size > 0) args.linksTo = [...ids];

      const res = await fetch('/api/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tool: 'search_content', args }),
      });
      if (res.ok) {
        const raw = await res.json();
        const results = Array.isArray(raw) ? raw : (raw?.results ?? []);
        setRecipes(results.map(mapResult));
      }
    } catch {
      setRecipes([]);
      setError('Failed to load recipes. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (restoredRef.current) return;
    restoredRef.current = true;

    const session = loadSession();
    if (session && session.selectedIngredients.length > 0) {
      const ids = new Set(session.selectedIngredients);
      setSelectedIngredients(ids);
      fetchResults('', ids);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSearchChange = useCallback(
    (value: string) => {
      setSearchText(value);

      if (debounceRef.current) clearTimeout(debounceRef.current);

      debounceRef.current = setTimeout(() => {
        fetchResults(value, selectedIngredients);
      }, DEBOUNCE_MS);
    },
    [selectedIngredients, fetchResults],
  );

  const handleIngredientToggle = useCallback(
    (id: string) => {
      setSelectedIngredients((prev) => {
        const next = new Set(prev);
        if (next.has(id)) {
          next.delete(id);
        } else {
          next.add(id);
        }

        if (next.size === 0) {
          clearSession();
        } else {
          saveSession(next);
        }

        fetchResults(searchText, next);
        return next;
      });
    },
    [searchText, fetchResults],
  );

  const handleClearFilters = useCallback(() => {
    setSearchText('');
    setSelectedIngredients(new Set());
    clearSession();
    fetchResults('', new Set());
  }, [fetchResults]);

  const hasActiveFilters = searchText.trim().length > 0 || selectedIngredients.size > 0;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="flex-1">
          <SearchInput value={searchText} onChange={handleSearchChange} />
        </div>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={handleClearFilters}
            className="shrink-0 rounded-lg border border-border px-3 py-2 text-sm text-ink-secondary hover:border-ink-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
          >
            Clear filters
          </button>
        )}
      </div>

      {error && (
        <p className="text-sm text-red-600" role="alert">
          {error}
        </p>
      )}

      <div className="flex gap-6">
        <Suspense fallback={null}>
          <IngredientFilterPanel
            ingredients={ingredients}
            frequencyMap={frequencyMap}
            selectedIngredients={selectedIngredients}
            onToggle={handleIngredientToggle}
          />
        </Suspense>

        <div
          className={`min-w-0 flex-1 transition-opacity duration-150 ${loading ? 'opacity-60' : ''}`}
        >
          <RecipeGrid recipes={recipes} resultCount={recipes.length} />
        </div>
      </div>
    </div>
  );
}
