import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getContent, getJsonLd, searchContent, McpNotFoundError } from '@/lib/mcp-client';
import { metaDescription, pageTitle, pagePath, recordUrlFor, robotsFor } from '@/lib/record-page';
import JsonLd from '@/components/JsonLd';
import McpError from '@/components/McpError';
import MarkdownBody from '@/components/MarkdownBody';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;

  try {
    const { record, siteDefaults } = await getContent({ url: recordUrlFor(`/about/${slug}`) });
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

export default async function AuthorPage({ params }: PageProps) {
  const { slug } = await params;
  const url = recordUrlFor(`/about/${slug}`);

  let record: Record<string, unknown>;
  let siteDefaults: Record<string, unknown>;
  let jsonLd: Record<string, unknown>;
  let recipes: { record: Record<string, unknown>; siteDefaults: Record<string, unknown> }[];

  try {
    const content = await getContent({ url });
    record = content.record;
    siteDefaults = content.siteDefaults;
    jsonLd = await getJsonLd({ url });
    recipes = await searchContent({ type: 'Recipe', linksTo: [record.id as string], limit: 200 });
  } catch (err) {
    if (err instanceof McpNotFoundError) notFound();
    return <McpError error={err instanceof Error ? err.message : 'Unknown error'} />;
  }

  const name = pageTitle(record) ?? '';
  const narrative = record.narrative as { body?: string } | undefined;
  const sameAs = record.sameAs as string[] | undefined;

  return (
    <>
      <JsonLd data={jsonLd} />

      <nav aria-label="Breadcrumb" className="mb-6 text-sm text-ink-muted">
        <ol className="flex items-center gap-1.5">
          <li>
            <Link href="/" className="link-secondary">Home</Link>
          </li>
          <li aria-hidden="true">/</li>
          <li aria-current="page">{name}</li>
        </ol>
      </nav>

      <article>
        <h1 className="text-3xl font-semibold tracking-tight">{name}</h1>

        {narrative?.body && (
          <section className="mt-6">
            <MarkdownBody markdown={narrative.body} />
          </section>
        )}

        {sameAs && sameAs.length > 0 && (
          <section className="mt-8" aria-labelledby="profiles-heading">
            <h2 id="profiles-heading" className="text-lg font-semibold tracking-tight">Other profiles</h2>
            <ul className="mt-3 space-y-1.5" role="list">
              {sameAs.map((addr) => (
                <li key={addr}>
                  <a href={addr} target="_blank" rel="noopener noreferrer" className="link-content">{addr}</a>
                </li>
              ))}
            </ul>
          </section>
        )}

        {recipes.length > 0 && (
          <section className="mt-8" aria-labelledby="recipes-heading">
            <h2 id="recipes-heading" className="text-lg font-semibold tracking-tight">Recipes by {name}</h2>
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
          </section>
        )}
      </article>
    </>
  );
}
