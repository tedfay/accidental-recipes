/**
 * Conformance tests, 2FI-841 (decision 387): the recipe page passes `enrichment` to the
 * Enrichment details panel as `null` when the record has none (absent or null), and as
 * stored otherwise. Written by Claude chat; Claude Code does not edit this file.
 */
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { JSONLD, RECIPE_DEFAULTS, recipeRecord, recipeReferences } from '@/test-support/cutover-fixtures';

const getContent = vi.fn();
const getJsonLd = vi.fn();
vi.mock('@/lib/mcp-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/mcp-client')>()),
  getContent: (...a: unknown[]) => getContent(...a),
  getJsonLd: (...a: unknown[]) => getJsonLd(...a),
}));

const seen: unknown[] = [];
vi.mock('@/components/SignalZone', () => ({
  default: (props: { enrichment: unknown }) => {
    seen.push(props.enrichment);
    return null;
  },
}));

const page = await import('@/app/recipes/[slug]/page');
const RecipePage = page.default as (p: { params: Promise<{ slug: string }> }) => Promise<ReactElement>;

async function enrichmentPassedFor(record: Record<string, unknown>): Promise<unknown> {
  getContent.mockReset().mockResolvedValue({ record, siteDefaults: RECIPE_DEFAULTS, references: recipeReferences() });
  seen.length = 0;
  renderToStaticMarkup(await RecipePage({ params: Promise.resolve({ slug: 'fig-salad' }) }));
  expect(seen.length, 'the panel renders once').toBe(1);
  return seen[0];
}

beforeEach(() => {
  getJsonLd.mockReset().mockResolvedValue(JSONLD);
});

describe('recipe page: enrichment passed to the panel', () => {
  it('record with no enrichment key: null', async () => {
    const record = recipeRecord() as Record<string, unknown>;
    delete record.enrichment;
    expect('enrichment' in record).toBe(false);
    expect(await enrichmentPassedFor(record)).toBeNull();
  });

  it('record with enrichment null: null', async () => {
    expect(await enrichmentPassedFor(recipeRecord({ enrichment: null }) as Record<string, unknown>)).toBeNull();
  });

  it('record with enrichment: the same object', async () => {
    const enrichment = { signals: [], lastEnrichedAt: '2026-03-30T12:00:00.000Z', enrichmentVersion: 7 };
    expect(await enrichmentPassedFor(recipeRecord({ enrichment }) as Record<string, unknown>)).toEqual(enrichment);
  });
});
