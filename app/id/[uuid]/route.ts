import { getContent, getJsonLd, McpNotFoundError } from '@/lib/mcp-client';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ uuid: string }> },
): Promise<Response> {
  const { uuid } = await params;

  if (!UUID_RE.test(uuid)) {
    return new Response(null, { status: 404 });
  }

  try {
    const { record } = await getContent({ id: uuid });
    const url = record.url as string | undefined;

    if (url) {
      return new Response(null, { status: 303, headers: { location: url } });
    }

    const jsonLd = await getJsonLd({ id: uuid });
    return new Response(JSON.stringify(jsonLd), {
      status: 200,
      headers: { 'content-type': 'application/ld+json; charset=utf-8' },
    });
  } catch (err) {
    if (err instanceof McpNotFoundError) {
      return new Response(null, { status: 404 });
    }
    return new Response(null, { status: 500 });
  }
}
