/**
 * Conformance tests, step 2g2 (2FI-789): the identity route /id/{uuid}. Written by Claude
 * chat before implementation; Claude Code does not edit this file.
 *
 * Decisions (2FI-626): 200 (identity host https://accidentalrecipes.com/id/{uuid}), 201 (a
 * Next.js route here: reads the record by id with the read key; 303 to its url, or 200 with
 * its JSON-LD when it has no page; drafts and unknown ids 404), 229 (that 200 is the JSON-LD
 * as a JSON document, content type application/ld+json), 230 (not found is a 404; any other
 * error is not).
 *
 * Interface: app/id/[uuid]/route.ts exports GET(request, { params: Promise<{ uuid }> }).
 * It uses getContent({ id }) and, only when the record has no url, getJsonLd({ id }).
 * A uuid that is not a lowercase UUID answers 404 without calling biga-mcp (biga-mcp would
 * answer it as an argument error, not as not found). Any other error answers 500.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HOST, recipeRecord, RECIPE_DEFAULTS, RECIPE_ID } from '@/test-support/cutover-fixtures';

const getContent = vi.fn();
const getJsonLd = vi.fn();
vi.mock('@/lib/mcp-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/mcp-client')>()),
  getContent: (...a: unknown[]) => getContent(...a),
  getJsonLd: (...a: unknown[]) => getJsonLd(...a),
}));

const { McpNotFoundError, McpToolError } = await import('@/lib/mcp-client');
const { GET } = (await import('@/app/id/[uuid]/route')) as {
  GET: (r: Request, c: { params: Promise<{ uuid: string }> }) => Promise<Response>;
};

const get = (uuid: string) => GET(new Request(`${HOST}/id/${uuid}`), { params: Promise.resolve({ uuid }) });
const JSONLD = { '@context': 'https://schema.org', '@type': 'Person', name: 'Ann Cook' };

beforeEach(() => {
  getContent.mockReset();
  getJsonLd.mockReset();
});

describe('/id/{uuid}', () => {
  it('a record with a page: 303 to its url (absolute), and no JSON-LD call', async () => {
    getContent.mockResolvedValue({ record: recipeRecord(), siteDefaults: RECIPE_DEFAULTS, references: {} });
    const res = await get(RECIPE_ID);
    expect(getContent).toHaveBeenCalledWith({ id: RECIPE_ID });
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toBe(`${HOST}/recipes/fig-salad`);
    expect(getJsonLd).not.toHaveBeenCalled();
  });

  it('a record with no page: 200, application/ld+json, the JSON-LD as the body', async () => {
    getContent.mockResolvedValue({ record: recipeRecord({ url: undefined, canonical: undefined }), siteDefaults: {}, references: {} });
    getJsonLd.mockResolvedValue(JSONLD);
    const res = await get(RECIPE_ID);
    expect(getJsonLd).toHaveBeenCalledWith({ id: RECIPE_ID });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toMatch(/^application\/ld\+json/);
    expect(JSON.parse(await res.text())).toEqual(JSONLD);
  });

  it('a draft or unknown id (biga-mcp: not found): 404', async () => {
    getContent.mockRejectedValue(new McpNotFoundError('not found'));
    expect((await get(RECIPE_ID)).status).toBe(404);
  });

  it.each(['not-a-uuid', 'ABCDEF12-3456-4789-8ABC-DEF123456789', `${RECIPE_ID}x`, ''])('a malformed id %j: 404, biga-mcp not called', async (bad) => {
    expect((await get(bad)).status).toBe(404);
    expect(getContent).not.toHaveBeenCalled();
  });

  it('any other error is not a 404: 500', async () => {
    getContent.mockRejectedValue(new McpToolError('database unavailable'));
    expect((await get(RECIPE_ID)).status).toBe(500);
  });
});
