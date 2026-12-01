import type { MetadataRoute } from 'next';
import { searchContent } from '@/lib/mcp-client';
import { robotsFor } from '@/lib/record-page';
import { siteConfig } from '@/lib/site-config';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteConfig.url;

  const results = await searchContent({ type: 'Recipe', limit: 200 }).catch((err) => {
    console.error('[sitemap] MCP searchContent (Recipe) failed:', err);
    return [] as { record: Record<string, unknown>; siteDefaults: Record<string, unknown> }[];
  });

  const people = await searchContent({ type: 'Person', limit: 200 }).catch((err) => {
    console.error('[sitemap] MCP searchContent (Person) failed:', err);
    return [] as { record: Record<string, unknown>; siteDefaults: Record<string, unknown> }[];
  });

  let latestDate: string | null = null;
  const recipeEntries: MetadataRoute.Sitemap = [];

  for (const { record, siteDefaults } of results) {
    const robots = robotsFor(record, siteDefaults);
    if (robots) continue;

    const url = record.url as string | undefined;
    const canonical = record.canonical as string | undefined;
    if (!url || !canonical || canonical !== url) continue;

    const ts = (record.dateModified as string) ?? (record.datePublished as string) ?? null;
    if (ts && (!latestDate || ts > latestDate)) latestDate = ts;

    recipeEntries.push({
      url,
      ...(ts ? { lastModified: new Date(ts) } : {}),
    });
  }

  const personEntries: MetadataRoute.Sitemap = [];

  for (const { record, siteDefaults } of people) {
    const robots = robotsFor(record, siteDefaults);
    if (robots) continue;

    const url = record.url as string | undefined;
    const canonical = record.canonical as string | undefined;
    if (!url || !canonical || canonical !== url) continue;

    const ts = (record.dateModified as string) ?? (record.datePublished as string) ?? null;

    personEntries.push({
      url,
      ...(ts ? { lastModified: new Date(ts) } : {}),
    });
  }

  return [
    { url: base, ...(latestDate ? { lastModified: new Date(latestDate) } : {}) },
    { url: `${base}/ingredients`, ...(latestDate ? { lastModified: new Date(latestDate) } : {}) },
    ...recipeEntries,
    ...personEntries,
  ];
}
