import { NextRequest, NextResponse } from 'next/server';
import { callMcpTool } from '@/lib/mcp-transport';

const ALLOWED = new Set(['search_content', 'count_links']);

export async function POST(request: NextRequest): Promise<NextResponse> {
  const body = (await request.json()) as { tool?: string; args?: Record<string, unknown> };
  const { tool, args = {} } = body;

  if (!tool || typeof tool !== 'string') {
    return NextResponse.json({ error: 'Missing tool name' }, { status: 400 });
  }

  if (!ALLOWED.has(tool)) {
    return NextResponse.json(
      { error: `Tool "${tool}" is not available through the browser proxy` },
      { status: 403 },
    );
  }

  try {
    const result = await callMcpTool(tool, args);
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error(`[MCP API] ${tool} failed:`, message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
