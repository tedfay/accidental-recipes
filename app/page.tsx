import type { Metadata } from 'next';
import { searchContent, countLinks } from '@/lib/mcp-client';
import { pagePath } from '@/lib/record-page';
import type { SearchResult } from '@/types/recipe';
import type { IngredientSummary } from '@/types/ingredient';
import HomePageClient from '@/components/HomePageClient';
import McpError from '@/components/McpError';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  alternates: { canonical: '/' },
};

export default async function HomePage() {
  let recipes: SearchResult[] = [];
  let ingredients: IngredientSummary[] = [];
  let frequencyMap: Record<string, number> = {};
  let loadError: string | null = null;

  try {
    const [recipeResults, entityResults, counts] = await Promise.all([
      searchContent({ type: 'Recipe', limit: 200 }),
      searchContent({ type: 'Entity', limit: 200 }),
      countLinks('Entity', 'Recipe'),
    ]);

    recipes = recipeResults.map((item) => {
      const r = item.record;
      const url = r.url as string | undefined;
      const narrative = r.narrative as Record<string, unknown> | undefined;
      return {
        path: url ? pagePath(url) : '/',
        name: (r.name as string) ?? '',
        headnote: (narrative?.body as string) ?? null,
        ingredientCount: Array.isArray(r.components) ? r.components.length : 0,
      };
    });

    ingredients = entityResults.map((item) => {
      const r = item.record;
      const url = r.url as string | undefined;
      const refs = item.references as Record<string, { type?: string; name?: string }>;
      const facets = r.facets as Record<string, string[]> | undefined;
      const catIris = facets?.ingredientCategory ?? [];
      const categoryNames = catIris
        .map((iri: string) => refs[iri]?.name)
        .filter((n): n is string => typeof n === 'string');

      return {
        id: r.id as string,
        name: (r.name as string) ?? '',
        path: url ? pagePath(url) : null,
        category: categoryNames[0] ?? null,
        alternateNames: (r.alternateName as string[] | undefined) ?? [],
      };
    });

    frequencyMap = counts;
  } catch (err) {
    loadError = err instanceof Error ? err.message : 'MCP server unreachable';
    console.error('[MCP] Home page data load failed:', loadError);
  }

  if (loadError && recipes.length === 0) {
    return <McpError error={loadError} />;
  }

  return (
    <HomePageClient
      initialRecipes={recipes}
      ingredients={ingredients}
      frequencyMap={frequencyMap}
    />
  );
}
