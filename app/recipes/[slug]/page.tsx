import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getContent, getJsonLd, McpNotFoundError } from '@/lib/mcp-client';
import { metaDescription, pageTitle, pagePath, recordUrlFor, robotsFor } from '@/lib/record-page';
import type { ReactNode } from 'react';
import type { ImagesJsonb } from '@/types/recipe';
import { getImageEntry, resolveImageUrl } from '@/lib/image-url';
import HeroPlaceholder from '@/components/HeroPlaceholder';
import StepList from '@/components/StepList';
import SignalZone from '@/components/SignalZone';
import JsonLd from '@/components/JsonLd';
import McpError from '@/components/McpError';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;

  try {
    const { record, siteDefaults } = await getContent({ url: recordUrlFor('/recipes/' + slug) });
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

export default async function RecipePage({ params }: PageProps) {
  const { slug } = await params;
  const url = recordUrlFor('/recipes/' + slug);

  let record: Record<string, unknown>;
  let siteDefaults: Record<string, unknown>;
  let references: Record<string, unknown>;
  let jsonLd: Record<string, unknown>;

  try {
    const content = await getContent({ url });
    record = content.record;
    siteDefaults = content.siteDefaults;
    references = content.references;
    jsonLd = await getJsonLd({ url });
  } catch (err) {
    if (err instanceof McpNotFoundError) notFound();
    return <McpError error={err instanceof Error ? err.message : 'Unknown error'} />;
  }

  const title = pageTitle(record) ?? '';
  const components = (record.components ?? []) as { id?: string; text?: string; item?: string; qualifiers?: string[] }[];
  const procedure = (record.procedure ?? []) as { steps: { text: string }[] }[];
  const steps = procedure.flatMap((group) => group.steps ?? []);

  const heroEntry = getImageEntry(record.images as ImagesJsonb | null, 'hero');
  const heroSrc = heroEntry ? resolveImageUrl(heroEntry.storage_path) : null;
  const heroAlt = heroEntry?.alt ?? null;

  const narrative = record.narrative as { body?: string } | undefined;
  const enrichment = (record.enrichment ?? null) as Record<string, unknown> | null;

  const totalIngredients = components.length;
  const resolvedIngredients = components.filter((c) => {
    if (!c.item) return false;
    const ref = references[c.item] as { url?: string } | undefined;
    return ref !== undefined;
  }).length;

  return (
    <>
      <JsonLd data={jsonLd} />

      <nav aria-label="Breadcrumb" className="mb-6 text-sm text-ink-muted">
        <ol className="flex items-center gap-1.5">
          <li>
            <Link href="/" className="link-secondary">Recipes</Link>
          </li>
          <li aria-hidden="true">/</li>
          <li aria-current="page">{title}</li>
        </ol>
      </nav>

      <article>
        <HeroPlaceholder title={title} imageSrc={heroSrc} imageAlt={heroAlt} />

        {(() => {
          const credits = record.credits as { role?: string; who?: string }[] | undefined;
          const authors: ReactNode[] = [];
          if (credits) {
            for (const credit of credits) {
              if (credit.role !== 'author' || !credit.who) continue;
              const ref = references[credit.who] as { name?: string; url?: string } | undefined;
              if (!ref?.name) continue;
              const authorPath = ref.url ? pagePath(ref.url) : null;
              authors.push(
                authorPath
                  ? <Link key={credit.who} href={authorPath} className="link-secondary">{ref.name}</Link>
                  : <span key={credit.who}>{ref.name}</span>
              );
            }
          }
          if (authors.length === 0) return null;
          return (
            <p className="mt-4 text-ink-secondary">
              By {authors.length === 2 ? <>{authors[0]} and {authors[1]}</> : authors[0]}
            </p>
          );
        })()}

        {narrative?.body && (
          <p className="mt-6 text-ink-secondary leading-relaxed">
            {narrative.body}
          </p>
        )}

        <div className="mt-8">
          <section aria-labelledby="ingredients-heading">
            <h2 id="ingredients-heading" className="text-lg font-semibold tracking-tight">Ingredients</h2>
            <ul role="list" className="mt-3 pl-6">
              {components.map((comp, i) => {
                const ref = comp.item ? references[comp.item] as { type?: string; name?: string; url?: string; wikidataId?: string; facets?: Record<string, unknown> } | undefined : undefined;
                const panelId = 'ingredient-panel-' + (comp.id ?? i);

                if (!ref) {
                  return (
                    <li key={comp.id ?? i} className="relative py-1 text-ink">
                      <span
                        className="absolute -left-5 top-[0.55rem] inline-block h-[7px] w-[7px] rounded-full border border-ink-muted"
                        aria-hidden="true"
                      />
                      <span>{comp.text}</span>
                    </li>
                  );
                }

                const categoryTerms = ref.facets
                  ? Object.values(ref.facets).flat().filter((t: unknown) => {
                      const term = t as { name?: string };
                      return typeof term.name === 'string';
                    }) as { '@id'?: string; name?: string; url?: string }[]
                  : [];

                return (
                  <li key={comp.id ?? i} className="relative py-1 text-ink">
                    <span
                      className="absolute -left-5 top-[0.55rem] inline-block h-[7px] w-[7px] rounded-full bg-ink-muted"
                      aria-hidden="true"
                    />
                    <details>
                      <summary
                        className="cursor-default list-none [&::-webkit-details-marker]:hidden"
                        aria-controls={panelId}
                      >
                        {comp.text}
                      </summary>
                      <div
                        id={panelId}
                        role="region"
                        aria-label={'Details for ' + (ref.name ?? comp.text)}
                        className="mt-1 rounded border border-border bg-canvas-raised px-3 py-2 text-sm text-ink-secondary"
                      >
                        <span className="font-medium">{ref.name}</span>
                        {categoryTerms.map((term) => (
                          <span key={term['@id']} className="ml-2 text-xs">{term.name}</span>
                        ))}
                        {ref.wikidataId && (
                          <span className="ml-2 text-xs text-ink-muted">{ref.wikidataId}</span>
                        )}
                        {ref.url && (
                          <Link href={pagePath(ref.url)} className="ml-2 text-xs link-secondary">View ingredient</Link>
                        )}
                      </div>
                    </details>
                  </li>
                );
              })}
            </ul>
          </section>

          <StepList steps={steps} />
        </div>

        <SignalZone
          resolved={resolvedIngredients}
          total={totalIngredients}
          entityLabel="ingredients"
          enrichment={enrichment as import('@/types/enrichment').ContentEnrichment | null}
        />
      </article>
    </>
  );
}
