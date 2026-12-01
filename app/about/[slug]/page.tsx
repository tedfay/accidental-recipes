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

export default async function PersonPage({ params }: PageProps) {
  const { slug } = await params;
  const url = recordUrlFor(`/about/${slug}`);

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
    recipes = await searchContent({ type: 'Recipe', limit: 200 });
  } catch (err) {
    if (err instanceof McpNotFoundError) notFound();
    return <McpError error={err instanceof Error ? err.message : 'Unknown error'} />;
  }

  const name = (record.name as string) ?? '';
  const givenName = record.givenName as string | undefined;
  const familyName = record.familyName as string | undefined;
  const jobTitle = record.jobTitle as string | undefined;
  const narrative = record.narrative as { body?: string; description?: string; summary?: string } | undefined;
  const bio = narrative?.body ?? narrative?.description ?? narrative?.summary ?? null;
  const sameAs = (record.sameAs as string[] | undefined) ?? [];
  const skills = (record.skills as string[] | undefined) ?? [];
  const knowsLanguage = (record.knowsLanguage as string[] | undefined) ?? [];

  const authoredRecipes = recipes.filter(({ record: r }) => {
    const credits = r.credits as { role?: string; who?: string }[] | undefined;
    if (!credits) return false;
    return credits.some((c) => c.who === record['@id']);
  });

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
        <header>
          <h1 className="text-3xl font-semibold tracking-tight">{name}</h1>

          {jobTitle && (
            <p className="mt-1 text-ink-secondary">{jobTitle}</p>
          )}
        </header>

        {bio && (
          <section className="mt-6" aria-labelledby="bio-heading">
            <h2 id="bio-heading" className="sr-only">About</h2>
            <div className="text-ink-secondary leading-relaxed whitespace-pre-line">
              {bio}
            </div>
          </section>
        )}

        {sameAs.length > 0 && (
          <section className="mt-6" aria-labelledby="links-heading">
            <h2 id="links-heading" className="text-lg font-semibold tracking-tight">Links</h2>
            <ul className="mt-2 space-y-1" role="list">
              {sameAs.map((link) => (
                <li key={link}>
                  <a
                    href={link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="link-secondary text-sm"
                  >
                    {linkLabel(link)}
                    <span className="sr-only"> (opens in new tab)</span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        {skills.length > 0 && (
          <section className="mt-6" aria-labelledby="skills-heading">
            <h2 id="skills-heading" className="text-lg font-semibold tracking-tight">Interests</h2>
            <ul className="mt-2 flex flex-wrap gap-2" role="list">
              {skills.map((skill) => (
                <li
                  key={skill}
                  className="rounded-full border border-border px-3 py-1 text-sm text-ink-secondary"
                >
                  {skill}
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="mt-8" aria-labelledby="recipes-heading">
          <h2 id="recipes-heading" className="text-lg font-semibold tracking-tight">
            Recipes by {givenName ?? name}
          </h2>

          {authoredRecipes.length === 0 ? (
            <p className="mt-2 text-sm text-ink-muted">No published recipes yet.</p>
          ) : (
            <ul className="mt-3 space-y-1.5" role="list">
              {authoredRecipes.map(({ record: recipeRecord }) => {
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
            {authoredRecipes.length} {authoredRecipes.length === 1 ? 'recipe' : 'recipes'}
          </p>
        </section>

        {knowsLanguage.length > 0 && (
          <dl className="mt-6 text-sm text-ink-secondary">
            <dt className="font-medium">Languages</dt>
            <dd>{knowsLanguage.join(', ')}</dd>
          </dl>
        )}
      </article>
    </>
  );
}

function linkLabel(url: string): string {
  try {
    const hostname = new URL(url).hostname.replace(/^www\./, '');
    return hostname;
  } catch {
    return url;
  }
}
