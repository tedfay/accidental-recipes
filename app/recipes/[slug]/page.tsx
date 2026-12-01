import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getContent, getJsonLd, McpNotFoundError } from '@/lib/mcp-client';
import { metaDescription, pageTitle, pagePath, recordUrlFor, robotsFor } from '@/lib/record-page';
import type { ImagesJsonb } from '@/types/recipe';
import { getImageEntry, resolveImageUrl } from '@/lib/image-url';
import HeroPlaceholder from '@/components/HeroPlaceholder';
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
  const enrichment = record.enrichment as Record<string, unknown> | null;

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
                const hasLink = ref?.url;
                const linkPath = hasLink ? pagePath(ref.url!) : undefined;

                return (
                  <li key={comp.id ?? i} className="relative py-1 text-ink">
                    <span
                      className={`absolute -left-5 top-[0.55rem] inline-block h-[7px] w-[7px] rounded-full ${ref ? 'bg-ink-muted' : 'border border-ink-muted'}`}
                      aria-hidden="true"
                    />
                    <span>{comp.text}</span>
                    {ref && (
                      <span className="ml-2 text-sm text-ink-muted">
                        {hasLink ? (
                          <Link href={linkPath!} className="link-secondary">{ref.name}</Link>
                        ) : (
                          <span>{ref.name}</span>
                        )}
                        {ref.facets && Object.values(ref.facets).flat().map((term: unknown) => {
                          const t = term as { '@id'?: string; name?: string; url?: string };
                          return t.url ? (
                            <span key={t['@id']} className="ml-1 text-xs">
                              <Link href={pagePath(t.url)} className="link-secondary">{t.name}</Link>
                            </span>
                          ) : null;
                        })}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>

          <section aria-labelledby="steps-heading" className="mt-8">
            <h2 id="steps-heading" className="text-lg font-semibold tracking-tight">Instructions</h2>
            <ol role="list" className="mt-3 list-decimal space-y-4 pl-6 marker:text-ink-muted marker:font-medium">
              {steps.map((step, i) => (
                <li key={i} className="text-ink">
                  <p>{step.text}</p>
                </li>
              ))}
            </ol>
          </section>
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
