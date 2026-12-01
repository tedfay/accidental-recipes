import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getContent, getJsonLd, searchContent, McpNotFoundError } from '@/lib/mcp-client';
import { metaDescription, pageTitle, pagePath, recordUrlFor, robotsFor } from '@/lib/record-page';
import JsonLd from '@/components/JsonLd';
import McpError from '@/components/McpError';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;

  try {
    const { record, siteDefaults } = await getContent({ url: recordUrlFor(`/terms/${slug}`) });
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

export default async function TermPage({ params }: PageProps) {
  const { slug } = await params;
  const url = recordUrlFor(`/terms/${slug}`);

  let record: Record<string, unknown>;
  let siteDefaults: Record<string, unknown>;
  let jsonLd: Record<string, unknown>;
  let entities: { record: Record<string, unknown>; siteDefaults: Record<string, unknown> }[];

  try {
    const content = await getContent({ url });
    record = content.record;
    siteDefaults = content.siteDefaults;
    jsonLd = await getJsonLd({ url });
    entities = await searchContent({ type: 'Entity', linksTo: [record.id as string], limit: 200 });
  } catch (err) {
    if (err instanceof McpNotFoundError) notFound();
    return <McpError error={err instanceof Error ? err.message : 'Unknown error'} />;
  }

  const title = pageTitle(record) ?? '';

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
          <li aria-current="page">{title}</li>
        </ol>
      </nav>

      <article>
        <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>

        <section className="mt-8" aria-labelledby="entities-heading">
          <h2 id="entities-heading" className="text-lg font-semibold tracking-tight">
            Ingredients in this category
          </h2>

          {entities.length === 0 ? (
            <p className="mt-2 text-sm text-ink-muted">No ingredients in this category yet.</p>
          ) : (
            <ul className="mt-3 space-y-1.5" role="list">
              {entities.map(({ record: entity }) => {
                const entityUrl = entity.url as string | undefined;
                const entityPath = entityUrl ? pagePath(entityUrl) : null;
                const entityName = (entity.name as string) ?? '';

                return (
                  <li key={entity.id as string}>
                    {entityPath ? (
                      <Link href={entityPath} className="link-content">{entityName}</Link>
                    ) : (
                      <span className="text-ink-secondary">{entityName}</span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          <p className="mt-4 text-xs text-ink-muted">
            {entities.length} {entities.length === 1 ? 'ingredient' : 'ingredients'}
          </p>
        </section>
      </article>
    </>
  );
}
