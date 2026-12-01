import { siteConfig } from './site-config';

export function recordUrlFor(path: string): string {
  return siteConfig.url + path;
}

export function pagePath(url: string): string {
  const siteOrigin = new URL(siteConfig.url).origin;
  if (url.startsWith(siteOrigin + '/') || url === siteOrigin) {
    return url.slice(siteOrigin.length);
  }
  return url;
}

export function pageTitle(record: Record<string, unknown>): string | undefined {
  if (typeof record.seoTitle === 'string') return record.seoTitle;
  if (typeof record.name === 'string') return record.name;
  return undefined;
}

export function metaDescription(record: Record<string, unknown>): string | undefined {
  const candidates: (unknown)[] = [
    record.metaDescription,
    (record.narrative as Record<string, unknown> | undefined)?.description,
    (record.narrative as Record<string, unknown> | undefined)?.summary,
    (record.narrative as Record<string, unknown> | undefined)?.body,
  ];

  for (const raw of candidates) {
    if (typeof raw !== 'string') continue;
    const stripped = stripMarkdown(raw);
    if (stripped) return stripped;
  }

  return undefined;
}

export function robotsFor(
  record: Record<string, unknown>,
  siteDefaults: Record<string, unknown>,
): { index: false; follow: true } | undefined {
  const noindex = record.noindex !== undefined ? record.noindex : siteDefaults.noindex;
  if (noindex === true) return { index: false, follow: true };
  return undefined;
}

function stripMarkdown(text: string): string {
  let s = text;
  s = s.replace(/^#{1,6}\s+/gm, '');
  s = s.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1');
  s = s.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');
  s = s.replace(/(\*\*|__)(.*?)\1/g, '$2');
  s = s.replace(/(\*|_)(.*?)\1/g, '$2');
  s = s.replace(/`([^`]*)`/g, '$1');
  s = s.replace(/\s+/g, ' ');
  return s.trim();
}
