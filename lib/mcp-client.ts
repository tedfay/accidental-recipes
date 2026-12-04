import { callMcpTool } from './mcp-transport';

export class McpNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'McpNotFoundError';
  }
}

export class McpToolError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'McpToolError';
  }
}

type RecordKey = { id: string } | { url: string } | { type: string; slug: string };

function checkError(body: unknown): void {
  if (body && typeof body === 'object' && 'error' in body) {
    const msg = String((body as { error: unknown }).error);
    if (msg === 'not found') throw new McpNotFoundError(msg);
    throw new McpToolError(msg);
  }
}

export async function getContent(key: RecordKey): Promise<{ record: Record<string, unknown>; siteDefaults: Record<string, unknown>; references: Record<string, unknown> }> {
  const body = await callMcpTool('get_content', key as Record<string, unknown>);
  checkError(body);
  return body as { record: Record<string, unknown>; siteDefaults: Record<string, unknown>; references: Record<string, unknown> };
}

export async function getJsonLd(key: RecordKey): Promise<Record<string, unknown>> {
  const body = await callMcpTool('get_jsonld', key as Record<string, unknown>);
  checkError(body);
  return (body as { jsonLd: Record<string, unknown> }).jsonLd;
}

export async function searchContent(args: {
  query?: string;
  type?: string;
  limit?: number;
  linksTo?: string[];
  notLinksTo?: string[];
}): Promise<{ record: Record<string, unknown>; siteDefaults: Record<string, unknown>; references: Record<string, unknown> }[]> {
  const clean: Record<string, unknown> = {};
  if (args.query !== undefined) clean.query = args.query;
  if (args.type !== undefined) clean.type = args.type;
  if (args.limit !== undefined) clean.limit = args.limit;
  if (args.linksTo !== undefined) clean.linksTo = args.linksTo;
  if (args.notLinksTo !== undefined) clean.notLinksTo = args.notLinksTo;
  const body = await callMcpTool('search_content', clean);
  checkError(body);
  return (body as { results: { record: Record<string, unknown>; siteDefaults: Record<string, unknown>; references: Record<string, unknown> }[] }).results;
}

export async function countLinks(type: string, sourceType?: string): Promise<Record<string, number>> {
  const body = await callMcpTool('count_links', sourceType === undefined ? { type } : { type, sourceType });
  checkError(body);
  return (body as { counts: Record<string, number> }).counts;
}
