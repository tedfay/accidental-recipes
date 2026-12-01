import type { Metadata } from 'next';
import Link from 'next/link';
import { searchContent } from '@/lib/mcp-client';
import { pagePath } from '@/lib/record-page';
import type { IngredientSummary } from '@/types/ingredient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Ingredients',
  description:
    'Browse all ingredients in the Accidental Recipes knowledge graph, linked to Wikidata entities.',
  alternates: { canonical: '/ingredients' },
};

export default async function IngredientsPage() {
  let ingredients: IngredientSummary[] = [];
  // Category name -> path of its Term page, from the url in references (decisions 228, 252).
  // null when the Term summary has no url: the heading stays plain (decision 220).
  const categoryPaths = new Map<string, string | null>();

  try {
    const results = await searchContent({ type: 'Entity', limit: 200 });
    ingredients = results.map((item) => {
      const r = item.record;
      const url = r.url as string | undefined;
      const refs = item.references as Record<string, { type?: string; name?: string; url?: string }>;
      const facets = r.facets as Record<string, string[]> | undefined;
      const catIris = facets?.ingredientCategory ?? [];
      const categoryRefs = catIris
        .map((iri: string) => refs[iri])
        .filter((ref): ref is { type?: string; name: string; url?: string } =>
          typeof ref?.name === 'string');
      const categoryNames = categoryRefs.map((ref) => ref.name);

      const firstCategory = categoryRefs[0];
      if (firstCategory && !categoryPaths.get(firstCategory.name)) {
        categoryPaths.set(
          firstCategory.name,
          typeof firstCategory.url === 'string' ? pagePath(firstCategory.url) : null,
        );
      }

      return {
        id: r.id as string,
        name: (r.name as string) ?? '',
        path: url ? pagePath(url) : null,
        category: categoryNames[0] ?? null,
        alternateNames: (r.alternateName as string[] | undefined) ?? [],
      };
    });
  } catch {
    // MCP server unreachable — render with empty data.
  }

  const sorted = [...ingredients].sort((a, b) =>
    a.name.localeCompare(b.name),
  );

  const { categorized, other } = groupByCategory(sorted);
  const categoryNames = Object.keys(categorized).sort();

  return (
    <>
      <nav
        aria-label="Breadcrumb"
        className="mb-6 text-sm text-ink-muted"
      >
        <ol className="flex items-center gap-1.5">
          <li>
            <Link href="/" className="link-secondary">Home</Link>
          </li>
          <li aria-hidden="true">/</li>
          <li aria-current="page">Ingredients</li>
        </ol>
      </nav>

      <h1 className="text-3xl font-semibold tracking-tight">Ingredients</h1>
      <p className="mt-2 text-sm text-ink-secondary">
        {ingredients.length} ingredients linked to Wikidata entities.
      </p>

      {categoryNames.map((category) => (
        <section
          key={category}
          className="mt-8"
          aria-labelledby={`category-${slugify(category)}`}
        >
          <h2
            id={`category-${slugify(category)}`}
            className="text-lg font-semibold tracking-tight capitalize"
          >
            {categoryPaths.get(category) ? (
              <Link href={categoryPaths.get(category)!} className="link-secondary">
                {category}
              </Link>
            ) : (
              category
            )}
          </h2>
          <IngredientGrid ingredients={categorized[category]} />
        </section>
      ))}

      {other.length > 0 && (
        <section
          className="mt-8"
          aria-labelledby={categoryNames.length > 0 ? 'category-other' : undefined}
        >
          {categoryNames.length > 0 && (
            <h2
              id="category-other"
              className="text-lg font-semibold tracking-tight"
            >
              Other
            </h2>
          )}
          <IngredientGrid ingredients={other} />
        </section>
      )}
    </>
  );
}

function IngredientGrid({
  ingredients,
}: {
  ingredients: IngredientSummary[];
}) {
  return (
    <ul
      role="list"
      className="mt-3 grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2 lg:grid-cols-3"
    >
      {ingredients.map((ingredient) => (
        <li key={ingredient.id} className="py-1">
          <IngredientEntry ingredient={ingredient} />
        </li>
      ))}
    </ul>
  );
}

function IngredientEntry({
  ingredient,
}: {
  ingredient: IngredientSummary;
}) {
  const hasAlternates = ingredient.alternateNames.length > 0;

  if (!ingredient.path) {
    return (
      <span className="text-ink-secondary">
        {ingredient.name}
        {hasAlternates && (
          <span className="text-ink-muted">
            {' '}
            / {ingredient.alternateNames.join(' / ')}
          </span>
        )}
      </span>
    );
  }

  return (
    <>
      <Link
        href={ingredient.path}
        className="link-content"
      >
        {ingredient.name}
      </Link>
      {hasAlternates && (
        <span className="text-ink-muted">
          {' '}
          / {ingredient.alternateNames.join(' / ')}
        </span>
      )}
    </>
  );
}

function groupByCategory(ingredients: IngredientSummary[]): {
  categorized: Record<string, IngredientSummary[]>;
  other: IngredientSummary[];
} {
  const categorized: Record<string, IngredientSummary[]> = {};
  const other: IngredientSummary[] = [];

  for (const ingredient of ingredients) {
    if (!ingredient.category || ingredient.category === 'other') {
      other.push(ingredient);
    } else {
      if (!categorized[ingredient.category]) {
        categorized[ingredient.category] = [];
      }
      categorized[ingredient.category].push(ingredient);
    }
  }

  return { categorized, other };
}

function slugify(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-');
}
