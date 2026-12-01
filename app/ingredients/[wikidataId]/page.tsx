import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getContent, getJsonLd, searchContent, McpNotFoundError } from '@/lib/mcp-client';
import { metaDescription, pageTitle, pagePath, recordUrlFor, robotsFor } from '@/lib/record-page';
import JsonLd from '@/components/JsonLd';
import McpError from '@/components/McpError';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ wikidataId: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { wikidataId } = await params;

  try {
    const { record, siteDefaults } = await getContent({ url: recordUrlFor('/ingredients/' + wikidataId) });
    const title = pageTitle(record);
    const description = metaDescription(record);
    const robots = robotsFor(record, siteDefaults);

    return {
      title,
      description: description ?? null,
      alternates: { canonical: record.canonical as string },
      ...(robots ? { robots } : {}),
    };
  } catch {
    return {};
  }
}

export default async function IngredientPage({ params }: PageProps) {
  const { wikidataId } = await params;
  const url = recordUrlFor('/ingredients/' + wikidataId);

  let record: Record<string, unknown>;
  let siteDefaults: Record<string, unknown>;
  let references: Record<string, unknown>;
  let jsonLd: Record<string, unknown>;
  let recipes: { record: Record<string, unknown>; siteDefaults: Record<string, unknown> }[];

  try {
    const content = await getContent({ url });
    record = content.record;
    siteDefaults = content.siteDefaults;
    references = content.references;
    jsonLd = await getJsonLd({ url });
    recipes = await searchContent({ type: 'Recipe', linksTo: [record.id as string], limit: 200 });
  } catch (err) {
    if (err instanceof McpNotFoundError) notFound();
    return <McpError error={err instanceof Error ? err.message : 'Unknown error'} />;
  }

  const name = (record.name as string) ?? '';
  const wikidataIdValue = record.wikidataId as string | undefined;
  const sameAs = record.sameAs as string[] | undefined;
  const alternateNames = (record.alternateName as string[] | undefined) ?? [];
  const hasAlternateNames = alternateNames.length > 0;

  const categoryTerms = Object.values(references).flatMap((ref: unknown) => {
    const r = ref as { type?: string; name?: string; url?: string };
    if (r.type === 'Term' && r.name && r.url) return [r];
    return [];
  });

  const wikipediaUrl = sameAs?.find((u) => u.includes('wikipedia.org')) ?? null;

  return (
    <>
      <JsonLd data={jsonLd} />

      <nav aria-label="Breadcrumb" className="mb-6 text-sm text-ink-muted">
        <ol className="flex items-center gap-1.5">
          <li>
            <Link href="/" className="link-secondary">Home</Link>
          </li>
          <li aria-hidden="true">/</li>
          <li>
            <Link href="/ingredients" className="link-secondary">Ingredients</Link>
          </li>
          <li aria-hidden="true">/</li>
          <li aria-current="page">{name}</li>
        </ol>
      </nav>

      <article>
        <header>
          <h1 className="text-3xl font-semibold tracking-tight">
            {name}
            {hasAlternateNames && (
              <span className="text-ink-muted"> / {alternateNames.join(' / ')}</span>
            )}
          </h1>

          <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-ink-secondary">
            {wikidataIdValue && (
              <div className="flex gap-1.5">
                <dt className="font-medium">Wikidata</dt>
                <dd>
                  <a
                    href={`https://www.wikidata.org/wiki/${wikidataIdValue}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="link-secondary"
                  >
                    {wikidataIdValue}
                  </a>
                </dd>
              </div>
            )}

            {categoryTerms.map((term) => (
              <div key={term.url} className="flex gap-1.5">
                <dt className="font-medium">Category</dt>
                <dd>
                  <Link href={pagePath(term.url!)} className="link-secondary">{term.name}</Link>
                </dd>
              </div>
            ))}

            {wikipediaUrl && (
              <div className="flex gap-1.5">
                <dt className="font-medium">Wikipedia</dt>
                <dd>
                  <a
                    href={wikipediaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="link-secondary"
                  >
                    {name} on Wikipedia
                  </a>
                </dd>
              </div>
            )}
          </dl>
        </header>

        <section className="mt-8" aria-labelledby="recipes-heading">
          <h2 id="recipes-heading" className="text-lg font-semibold tracking-tight">
            Recipes using {name}
          </h2>

          {recipes.length === 0 ? (
            <p className="mt-2 text-sm text-ink-muted">No published recipes use this ingredient yet.</p>
          ) : (
            <ul className="mt-3 space-y-1.5" role="list">
              {recipes.map(({ record: recipeRecord }) => {
                const recipeUrl = recipeRecord.url as string | undefined;
                const recipePath = recipeUrl ? pagePath(recipeUrl) : null;
                const recipeName = (recipeRecord.name as string) ?? '';

                return (
                  <li key={recipeRecord.id as string}>
                    {recipePath ? (
                      <Link href={recipePath} className="link-content">{recipeName}</Link>
                    ) : (
                      <span>{recipeName}</span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          <p className="mt-4 text-xs text-ink-muted">
            {recipes.length} {recipes.length === 1 ? 'recipe' : 'recipes'}
          </p>
        </section>

        <section className="mt-8">
          <details>
            <summary
              className="flex cursor-default items-center justify-between rounded-md border border-border bg-canvas-raised px-4 py-3 text-sm font-medium text-ink-secondary list-none [&::-webkit-details-marker]:hidden hover:bg-canvas-raised focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
              aria-controls="entity-details-panel"
            >
              <span>Entity data</span>
              <span aria-hidden="true" className="text-lg leading-none">+</span>
            </summary>
            <div
              id="entity-details-panel"
              role="region"
              aria-label="Wikidata entity details"
              className="mt-3 rounded-md border border-border bg-canvas-raised px-4 py-4 text-sm"
            >
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
                <dt className="font-medium text-ink-secondary">Canonical name</dt>
                <dd>{name}</dd>

                {hasAlternateNames && (
                  <>
                    <dt className="font-medium text-ink-secondary">Alternate names</dt>
                    <dd>{alternateNames.join(', ')}</dd>
                  </>
                )}

                {wikidataIdValue && (
                  <>
                    <dt className="font-medium text-ink-secondary">Wikidata ID</dt>
                    <dd>
                      <a
                        href={`https://www.wikidata.org/wiki/${wikidataIdValue}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="link-secondary"
                      >
                        {wikidataIdValue}
                      </a>
                    </dd>
                  </>
                )}

                {categoryTerms.map((term) => (
                  <span key={term.url}>
                    <dt className="font-medium text-ink-secondary">Category</dt>
                    <dd>
                      <Link href={pagePath(term.url!)} className="link-secondary">{term.name}</Link>
                    </dd>
                  </span>
                ))}
              </dl>
            </div>
          </details>
        </section>
      </article>
    </>
  );
}
