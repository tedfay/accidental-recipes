/**
 * Conformance tests, step 2g2 (2FI-789): the two API routes. Written by Claude chat before
 * implementation; Claude Code does not edit this file.
 *
 * Decisions (2FI-626):
 *   231 [J] /api/mcp allows only the read tools the browser uses (search_content,
 *           count_links); every other name is refused with 403
 *   232 [K] /api/indexnow accepts { urls } only and refuses any URL whose host is not the
 *           site's own (400, nothing submitted)
 *   209     biga-mcp posts { urls } to pageHost + /api/indexnow (createIndexNowNotifier)
 *
 * Interface: app/api/mcp/route.ts POST (unchanged signature): body { tool, args }; missing
 * tool 400; a tool outside the allowlist 403 without calling the transport; an allowed tool
 * is forwarded to callMcpTool(tool, args) and its result returned as JSON.
 * app/api/indexnow/route.ts POST: auth unchanged (Bearer INDEXNOW_SUBMIT_KEY, 401 without;
 * 503 when the key is not configured); body { urls: string[] } non-empty, every entry an
 * absolute https URL on siteConfig.url's host, else 400; on success 202 { accepted: n } and
 * submitToIndexNow(urls) from lib/indexnow.ts is called with the urls as given.
 * lib/indexnow.ts no longer exports submitSlugsToIndexNow.
 */
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const callMcpTool = vi.fn();
vi.mock('@/lib/mcp-transport', () => ({ callMcpTool: (...a: unknown[]) => callMcpTool(...a) }));
const submitToIndexNow = vi.fn();
vi.mock('@/lib/indexnow', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/indexnow')>()),
  submitToIndexNow: (...a: unknown[]) => submitToIndexNow(...a),
}));

process.env['INDEXNOW_SUBMIT_KEY'] = 'test-submit-key';
const mcpRoute = await import('@/app/api/mcp/route');
const indexNowRoute = await import('@/app/api/indexnow/route');
const indexNowLib = await import('@/lib/indexnow');

const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  new NextRequest(`https://accidentalrecipes.com${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });

beforeEach(() => {
  callMcpTool.mockReset().mockResolvedValue({ results: [] });
  submitToIndexNow.mockReset().mockResolvedValue(undefined);
});

describe('decision 231: /api/mcp allowlist', () => {
  it.each(['search_content', 'count_links'])('%s is forwarded with its args', async (tool) => {
    const res = await mcpRoute.POST(post('/api/mcp', { tool, args: { type: 'Entity' } }));
    expect(res.status).toBe(200);
    expect(callMcpTool).toHaveBeenCalledWith(tool, { type: 'Entity' });
    expect(await res.json()).toEqual({ results: [] });
  });

  it.each([
    'create_content', 'update_content', 'publish_content', 'unpublish_content',
    'get_content', 'get_jsonld', 'health_check', 'get_recipe', 'create_recipe', 'update_recipe_image', 'anything',
  ])('%s is refused with 403 and never reaches the transport', async (tool) => {
    const res = await mcpRoute.POST(post('/api/mcp', { tool, args: {} }));
    expect(res.status).toBe(403);
    expect(callMcpTool).not.toHaveBeenCalled();
  });

  it('a missing tool name is 400', async () => {
    const res = await mcpRoute.POST(post('/api/mcp', { args: {} }));
    expect(res.status).toBe(400);
    expect(callMcpTool).not.toHaveBeenCalled();
  });
});

describe('decision 232: /api/indexnow takes urls on the site', () => {
  const AUTH = { authorization: 'Bearer test-submit-key' };
  const urls = ['https://accidentalrecipes.com/recipes/fig-salad', 'https://accidentalrecipes.com/ingredients/Q23400'];

  it('202 and submitToIndexNow called with the urls as given', async () => {
    const res = await indexNowRoute.POST(post('/api/indexnow', { urls }, AUTH));
    expect(res.status).toBe(202);
    expect(await res.json()).toEqual({ accepted: 2 });
    expect(submitToIndexNow).toHaveBeenCalledWith(urls);
  });

  it('no or wrong key: 401, nothing submitted', async () => {
    expect((await indexNowRoute.POST(post('/api/indexnow', { urls }))).status).toBe(401);
    expect((await indexNowRoute.POST(post('/api/indexnow', { urls }, { authorization: 'Bearer nope' }))).status).toBe(401);
    expect(submitToIndexNow).not.toHaveBeenCalled();
  });

  it.each([
    ['slugs instead of urls', { slugs: ['fig-salad'] }],
    ['empty urls', { urls: [] }],
    ['not an array', { urls: 'https://accidentalrecipes.com/recipes/x' }],
    ['another host', { urls: ['https://accidentalrecipes.com/recipes/x', 'https://example.org/recipes/x'] }],
    ['a look-alike host', { urls: ['https://accidentalrecipes.com.example.org/recipes/x'] }],
    ['the www host', { urls: ['https://www.accidentalrecipes.com/recipes/x'] }],
    ['http, not https', { urls: ['http://accidentalrecipes.com/recipes/x'] }],
    ['a path, not a url', { urls: ['/recipes/x'] }],
    ['a non-string entry', { urls: [42] }],
  ])('%s: 400, nothing submitted', async (_label, body) => {
    const res = await indexNowRoute.POST(post('/api/indexnow', body, AUTH));
    expect(res.status).toBe(400);
    expect(submitToIndexNow).not.toHaveBeenCalled();
  });

  it('lib/indexnow.ts no longer builds recipe urls from slugs', () => {
    expect(Object.keys(indexNowLib)).not.toContain('submitSlugsToIndexNow');
  });
});
