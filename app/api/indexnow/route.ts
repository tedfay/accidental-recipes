import { NextRequest, NextResponse } from 'next/server';
import { siteConfig } from '@/lib/site-config';
import { submitToIndexNow } from '@/lib/indexnow';

export async function POST(request: NextRequest) {
  const { submitKey } = siteConfig.indexNow;

  if (!submitKey) {
    return NextResponse.json(
      { error: 'IndexNow submit key not configured' },
      { status: 503 },
    );
  }

  const auth = request.headers.get('authorization');
  if (auth !== `Bearer ${submitKey}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const urls = body.urls;
  if (!Array.isArray(urls) || urls.length === 0) {
    return NextResponse.json({ error: 'urls must be a non-empty array' }, { status: 400 });
  }

  const siteOrigin = new URL(siteConfig.url).origin;

  for (const entry of urls) {
    if (typeof entry !== 'string') {
      return NextResponse.json({ error: 'each url must be a string' }, { status: 400 });
    }
    let parsed: URL;
    try {
      parsed = new URL(entry);
    } catch {
      return NextResponse.json({ error: `invalid url: ${entry}` }, { status: 400 });
    }
    if (parsed.origin !== siteOrigin || parsed.protocol !== 'https:') {
      return NextResponse.json({ error: `url not on this site: ${entry}` }, { status: 400 });
    }
  }

  submitToIndexNow(urls as string[]).catch((err) => {
    console.error('[api/indexnow] Background submission failed:', err);
  });

  return NextResponse.json({ accepted: urls.length }, { status: 202 });
}
