/**
 * Conformance tests, step 2g2 (2FI-789): lib/mcp-client.ts on the generic tools of biga-mcp
 * PR #27. Written by Claude chat before implementation; Claude Code does not edit this file.
 *
 * Decisions (2FI-626): 199 (get_content by url), 203 (get_jsonld), 207 (search_content
 * linksTo / notLinksTo by record id), 208 (count_links), 222 (get_content references),
 * 230 (a tool's { error: 'not found' } is a 404; any other error is an error, not a 404).
 * biga-mcp answers HTTP 200 with an `error` key for not found and rejected arguments
 * (decision 130); lib/mcp-transport.ts returns that body as it is.
 *
 * Interface (Claude chat's choices within those decisions):
 *   getContent(key)    key is { id } | { url } | { type, slug }; calls 'get_content' with
 *                      exactly that key; returns the body { record, siteDefaults, references }.
 *   getJsonLd(key)     same keys; calls 'get_jsonld'; returns the body's jsonLd object.
 *   searchContent(args) args { query?, type?, limit?, linksTo?, notLinksTo? }; calls
 *                      'search_content' with the given keys only (no undefined values);
 *                      returns the body's results array ([{ record, siteDefaults }]).
 *   countLinks(type)   calls 'count_links' with { type }; returns the body's counts object.
 *   countLinks(type, sourceType)  2FI-834, decision 356: calls 'count_links' with
 *                      { type, sourceType }; with no sourceType the key is left out.
 *   McpNotFoundError   thrown when a body is { error: 'not found' }.
 *   McpToolError       thrown when a body has any other `error`; its message contains it.
 *                      The two are separate classes: a not-found is not an McpToolError.
 *   The old recipe-tool wrappers are gone.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const callMcpTool = vi.fn();
vi.mock('@/lib/mcp-transport', () => ({ callMcpTool: (...a: unknown[]) => callMcpTool(...a) }));

const client = await import('@/lib/mcp-client');
const { getContent, getJsonLd, searchContent, countLinks, McpNotFoundError, McpToolError } = client;

beforeEach(() => callMcpTool.mockReset());

describe('getContent', () => {
  it.each([
    [{ id: '11111111-1111-4111-8111-111111111111' }],
    [{ url: 'https://accidentalrecipes.com/recipes/fig-salad' }],
    [{ type: 'Recipe', slug: 'fig-salad' }],
  ])('calls get_content with exactly the key %j and returns the whole body', async (key) => {
    const body = { record: { name: 'Fig Salad' }, siteDefaults: {}, references: {} };
    callMcpTool.mockResolvedValueOnce(body);
    await expect(getContent(key as any)).resolves.toEqual(body);
    expect(callMcpTool).toHaveBeenCalledTimes(1);
    expect(callMcpTool).toHaveBeenCalledWith('get_content', key);
  });

  it("{ error: 'not found' } throws McpNotFoundError, which is not an McpToolError", async () => {
    callMcpTool.mockResolvedValueOnce({ error: 'not found' });
    const e = await getContent({ id: '11111111-1111-4111-8111-111111111111' }).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(McpNotFoundError);
    expect(e).not.toBeInstanceOf(McpToolError);
  });

  it('any other error throws McpToolError carrying the message, not McpNotFoundError', async () => {
    callMcpTool.mockResolvedValueOnce({ error: 'give exactly one of: id, url, or type and slug' });
    const e = await getContent({ url: 'x' }).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(McpToolError);
    expect(e).not.toBeInstanceOf(McpNotFoundError);
    expect(String((e as Error).message)).toContain('give exactly one of');
  });

  it('a transport failure is passed on as it is (not turned into not found)', async () => {
    callMcpTool.mockRejectedValueOnce(new Error('[MCP HTTP] get_content failed: 500'));
    const e = await getContent({ id: '11111111-1111-4111-8111-111111111111' }).catch((x: unknown) => x);
    expect(e).not.toBeInstanceOf(McpNotFoundError);
    expect(String((e as Error).message)).toContain('500');
  });
});

describe('getJsonLd', () => {
  it('calls get_jsonld with the key and returns the jsonLd object', async () => {
    const jsonLd = { '@context': 'https://schema.org', '@type': 'Recipe' };
    callMcpTool.mockResolvedValueOnce({ jsonLd });
    await expect(getJsonLd({ url: 'https://accidentalrecipes.com/recipes/fig-salad' })).resolves.toEqual(jsonLd);
    expect(callMcpTool).toHaveBeenCalledWith('get_jsonld', { url: 'https://accidentalrecipes.com/recipes/fig-salad' });
  });

  it("not found throws McpNotFoundError", async () => {
    callMcpTool.mockResolvedValueOnce({ error: 'not found' });
    await expect(getJsonLd({ id: '11111111-1111-4111-8111-111111111111' })).rejects.toBeInstanceOf(McpNotFoundError);
  });
});

describe('searchContent', () => {
  it('passes only the keys given and returns the results array', async () => {
    const results = [{ record: { name: 'Fig Salad' }, siteDefaults: {} }];
    callMcpTool.mockResolvedValueOnce({ results });
    const args = { type: 'Recipe', linksTo: ['22222222-2222-4222-8222-222222222222'], limit: 200 };
    await expect(searchContent(args)).resolves.toEqual(results);
    expect(callMcpTool).toHaveBeenCalledWith('search_content', args);
  });

  it('no undefined values reach the tool', async () => {
    callMcpTool.mockResolvedValueOnce({ results: [] });
    await searchContent({ query: undefined, type: 'Entity', notLinksTo: undefined } as any);
    expect(callMcpTool).toHaveBeenCalledWith('search_content', { type: 'Entity' });
  });

  it('an error body throws McpToolError', async () => {
    callMcpTool.mockResolvedValueOnce({ error: 'limit must be an integer from 1 to 200' });
    await expect(searchContent({ limit: 500 })).rejects.toBeInstanceOf(McpToolError);
  });
});

describe('countLinks', () => {
  it('calls count_links with { type } and returns the counts object', async () => {
    callMcpTool.mockResolvedValueOnce({ counts: { a: 2 } });
    await expect(countLinks('Entity')).resolves.toEqual({ a: 2 });
    expect(callMcpTool).toHaveBeenCalledWith('count_links', { type: 'Entity' });
  });

  it('2FI-834, decision 356: with a source type, calls count_links with { type, sourceType }', async () => {
    callMcpTool.mockResolvedValueOnce({ counts: { a: 1 } });
    await expect(countLinks('Entity', 'Recipe')).resolves.toEqual({ a: 1 });
    expect(callMcpTool).toHaveBeenCalledWith('count_links', { type: 'Entity', sourceType: 'Recipe' });
  });

  it('2FI-834: with no source type, the args hold no sourceType key at all', async () => {
    callMcpTool.mockResolvedValueOnce({ counts: {} });
    await countLinks('Entity');
    expect(Object.keys(callMcpTool.mock.calls[0]![1] as object)).toEqual(['type']);
  });

  it('2FI-834: an error body still throws McpToolError', async () => {
    callMcpTool.mockResolvedValueOnce({ error: 'unknown type "Recipie"' });
    await expect(countLinks('Entity', 'Recipie')).rejects.toBeInstanceOf(McpToolError);
  });
});

describe('the old recipe tools are gone', () => {
  it.each(['getRecipe', 'getSeoMetadata', 'getIngredient', 'listIngredients', 'getRecipesByIngredient', 'getIngredientFrequencies'])(
    'no export named %s',
    (name) => {
      expect(client).not.toHaveProperty(name);
    },
  );
});
