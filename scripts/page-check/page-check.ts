// Page check script: release check for accidentalrecipes.com.
//
// Decisions on the Linear decision log (2FI-626): 216 to 219 (release check),
// 238 to 245 (this script). It fetches every page in scope, records each
// page's attributes, saves a result file, and compares two results.
//
// Run (Node 22.18 or later runs TypeScript directly):
//   node scripts/page-check/page-check.ts run --out <file> [--base <url>]
//        [--bypass-cookie] [--compare <previous result>] [--replace-host <from>=<to>]
//   node scripts/page-check/page-check.ts compare <a.json> <b.json> [--replace-host <from>=<to>]
//
// Exit code: 0 when a comparison finds no differences (or none was asked
// for), 1 when it finds differences, 2 on a usage error.

import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const DEFAULT_BASE = 'https://accidentalrecipes.com';

// Decision 241: Googlebot's user agent, so Next.js renders metadata as it
// does for Google.
export const USER_AGENT =
  'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';

// Decision 192: the bypass cookie's name, as written in netlify.toml.
export const BYPASS_COOKIE = 'ar_maintenance_bypass';

// Decisions 243 and 247: a path no page uses. Its robots value, with no
// canonical, identifies a page showing the not-found page.
export const MISSING_PATH = '/page-check-missing-page';

// Decision 242: always checked, whatever else is found.
export const FIXED_PATHS = ['/', '/ingredients', '/robots.txt', '/sitemap.xml'];

export const CONCURRENCY = 4;
export const TIMEOUT_MS = 30_000;

export interface Tag {
  value: string;
  inHead: boolean;
}

export interface JsonLdBlock {
  parses: boolean;
  types: string[];
  inHead: boolean;
  error?: string;
}

export interface PageResult {
  status: number | null;
  location?: string;
  contentType?: string;
  title?: Tag[];
  metaDescription?: Tag[];
  robots?: Tag[];
  canonical?: Tag[];
  h1?: string[];
  jsonLd?: JsonLdBlock[];
  notFoundPage?: boolean;
  bodySha256?: string;
  error?: string;
}

export interface RunResult {
  meta: {
    base: string;
    startedAt: string;
    finishedAt: string;
    userAgent: string;
    bypassCookie: boolean;
    notFoundRobots: string[];
    pageCount: number;
    nodeVersion: string;
  };
  pages: Record<string, PageResult>;
}

export interface Difference {
  path: string;
  attribute: string;
  before: unknown;
  after: unknown;
}

// ---------- HTML extraction ----------

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (match, code: string) => {
    if (code[0] === '#') {
      const n = code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : match;
    }
    const named = ENTITIES[code.toLowerCase()];
    return named ?? match;
  });
}

function collapse(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

export function parseAttributes(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const inner = tag.replace(/^<\s*[a-z0-9-]+/i, '').replace(/\/?>$/, '');
  const re = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(inner)) !== null) {
    const name = m[1].toLowerCase();
    if (name in attrs) continue;
    attrs[name] = decodeEntities(m[2] ?? m[3] ?? m[4] ?? '');
  }
  return attrs;
}

function blank(text: string): string {
  // Same length, so positions stay valid for the inHead check.
  return text.replace(/[^\n]/g, ' ');
}

/**
 * Removes comments, and the contents of script, style, template and
 * noscript elements, keeping every character position. Tag-like text inside
 * them (the RSC payload, for example) is never read as markup.
 */
export function maskNonMarkup(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, blank)
    .replace(
      /(<(script|style|template|noscript)\b[^>]*>)([\s\S]*?)(<\/\2\s*>)/gi,
      (_m, open: string, _name: string, body: string, close: string) => open + blank(body) + close,
    );
}

function typesOf(node: unknown): string[] {
  if (Array.isArray(node)) return node.flatMap(typesOf);
  if (node === null || typeof node !== 'object') return [];
  const obj = node as Record<string, unknown>;
  const own = obj['@type'];
  const types = Array.isArray(own) ? own.map(String) : own === undefined ? [] : [String(own)];
  const graph = obj['@graph'];
  return graph === undefined ? types : [...types, ...typesOf(graph)];
}

export function extractPage(html: string): Required<
  Pick<PageResult, 'title' | 'metaDescription' | 'robots' | 'canonical' | 'h1' | 'jsonLd'>
> {
  const masked = maskNonMarkup(html);
  const headEnd = masked.search(/<\/head\s*>/i);
  const inHead = (index: number) => headEnd !== -1 && index < headEnd;

  const title: Tag[] = [];
  for (const m of masked.matchAll(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/gi)) {
    title.push({ value: collapse(decodeEntities(m[1])), inHead: inHead(m.index!) });
  }

  const metaDescription: Tag[] = [];
  const robots: Tag[] = [];
  for (const m of masked.matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = parseAttributes(m[0]);
    const name = (attrs.name ?? '').toLowerCase();
    const entry = { value: attrs.content ?? '', inHead: inHead(m.index!) };
    if (name === 'description') metaDescription.push(entry);
    if (name === 'robots') robots.push(entry);
  }

  const canonical: Tag[] = [];
  for (const m of masked.matchAll(/<link\b[^>]*>/gi)) {
    const attrs = parseAttributes(m[0]);
    const rel = (attrs.rel ?? '').toLowerCase().split(/\s+/);
    if (rel.includes('canonical')) canonical.push({ value: attrs.href ?? '', inHead: inHead(m.index!) });
  }

  const h1: string[] = [];
  for (const m of masked.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1\s*>/gi)) {
    h1.push(collapse(decodeEntities(m[1].replace(/<[^>]*>/g, ' '))));
  }

  const jsonLd: JsonLdBlock[] = [];
  for (const m of masked.matchAll(/<script\b[^>]*>/gi)) {
    const attrs = parseAttributes(m[0]);
    if ((attrs.type ?? '').toLowerCase() !== 'application/ld+json') continue;
    const start = m.index! + m[0].length;
    const end = html.slice(start).search(/<\/script\s*>/i);
    const body = end === -1 ? html.slice(start) : html.slice(start, start + end);
    try {
      jsonLd.push({ parses: true, types: typesOf(JSON.parse(body)), inHead: inHead(m.index!) });
    } catch (e) {
      jsonLd.push({ parses: false, types: [], inHead: inHead(m.index!), error: (e as Error).message });
    }
  }

  return { title, metaDescription, robots, canonical, h1, jsonLd };
}

// ---------- page discovery ----------

export function toPath(href: string, base: string): string | null {
  let url: URL;
  try {
    url = new URL(href, base);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  return url.pathname;
}

export function parseSitemap(xml: string): string[] {
  return [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/gi)].map((m) => decodeEntities(m[1]));
}

/**
 * Same-site links whose path starts with one of the prefixes, as paths.
 * Sitemap and page links name the production host; a run against another
 * base keeps the path only, so the local copy checks the same pages.
 */
export function extractLinks(html: string, prefixes: string[], base: string, siteHosts: string[]): string[] {
  const found = new Set<string>();
  for (const m of maskNonMarkup(html).matchAll(/<a\b[^>]*>/gi)) {
    const href = parseAttributes(m[0]).href;
    if (!href) continue;
    let url: URL;
    try {
      url = new URL(href, base);
    } catch {
      continue;
    }
    if (!siteHosts.includes(url.host)) continue;
    if (prefixes.some((p) => url.pathname.startsWith(p))) found.add(url.pathname);
  }
  return [...found];
}

export function sitemapPaths(xml: string, siteHosts: string[]): string[] {
  const paths = new Set<string>();
  for (const loc of parseSitemap(xml)) {
    try {
      const url = new URL(loc);
      if (siteHosts.includes(url.host)) paths.add(url.pathname);
    } catch {
      // not a URL; ignored
    }
  }
  return [...paths];
}

/** Decision 242: the union, sorted. */
export function buildPathList(...lists: string[][]): string[] {
  return [...new Set([...FIXED_PATHS, ...lists.flat()])].sort();
}

// ---------- fetching ----------

export type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

export function requestHeaders(bypassCookie: boolean): Record<string, string> {
  const headers: Record<string, string> = { 'user-agent': USER_AGENT };
  if (bypassCookie) headers.cookie = `${BYPASS_COOKIE}=1`;
  return headers;
}

export async function fetchPage(
  fetcher: Fetcher,
  base: string,
  path: string,
  bypassCookie: boolean,
): Promise<{ result: PageResult; body: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetcher(new URL(path, base).toString(), {
      headers: requestHeaders(bypassCookie),
      redirect: 'manual',
      signal: controller.signal,
    });
    const body = await res.text();
    const result: PageResult = { status: res.status };
    const location = res.headers.get('location');
    if (location !== null) result.location = location;
    const contentType = res.headers.get('content-type');
    if (contentType !== null) result.contentType = contentType;
    if ((contentType ?? '').toLowerCase().includes('text/html')) {
      Object.assign(result, extractPage(body));
    } else {
      result.bodySha256 = createHash('sha256').update(body).digest('hex');
    }
    return { result, body };
  } catch (e) {
    return { result: { status: null, error: (e as Error).message }, body: '' };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Decision 247 (revises 243): flag a page whose robots values equal the
 * missing page's and that has no canonical. A probe with no robots value
 * flags nothing. Only HTML pages carry robots, so other files never match.
 */
export function markNotFound(page: PageResult, notFoundRobots: string[]): PageResult {
  if (notFoundRobots.length === 0 || !page.robots) return page;
  const robots = page.robots.map((r) => r.value);
  const same = robots.length === notFoundRobots.length && robots.every((r, i) => r === notFoundRobots[i]);
  return same && (page.canonical ?? []).length === 0 ? { ...page, notFoundPage: true } : page;
}

export interface RunOptions {
  base?: string;
  bypassCookie?: boolean;
  previous?: RunResult;
  fetcher?: Fetcher;
  now?: () => Date;
}

export async function runCheck(options: RunOptions = {}): Promise<RunResult> {
  const base = (options.base ?? DEFAULT_BASE).replace(/\/$/, '');
  const fetcher = options.fetcher ?? ((url, init) => fetch(url, init));
  const bypass = options.bypassCookie ?? false;
  const now = options.now ?? (() => new Date());
  const startedAt = now().toISOString();
  const siteHosts = [...new Set([new URL(base).host, new URL(DEFAULT_BASE).host])];

  const probe = await fetchPage(fetcher, base, MISSING_PATH, bypass);
  const notFoundRobots = (probe.result.robots ?? []).map((r) => r.value);

  const sitemap = await fetchPage(fetcher, base, '/sitemap.xml', bypass);
  const ingredients = await fetchPage(fetcher, base, '/ingredients', bypass);

  const paths = buildPathList(
    Object.keys(options.previous?.pages ?? {}),
    sitemapPaths(sitemap.body, siteHosts),
    extractLinks(ingredients.body, ['/ingredients/', '/terms/'], base, siteHosts),
  );

  const pages: Record<string, PageResult> = {};
  let next = 0;
  async function worker() {
    while (next < paths.length) {
      const path = paths[next++];
      const { result } = await fetchPage(fetcher, base, path, bypass);
      pages[path] = markNotFound(result, notFoundRobots);
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, paths.length) }, worker));

  const sorted: Record<string, PageResult> = {};
  for (const path of paths) sorted[path] = pages[path];

  return {
    meta: {
      base,
      startedAt,
      finishedAt: now().toISOString(),
      userAgent: USER_AGENT,
      bypassCookie: bypass,
      notFoundRobots,
      pageCount: paths.length,
      nodeVersion: process.version,
    },
    pages: sorted,
  };
}

// ---------- comparison ----------

/** Decision 245: replace one host with another in every string value. */
export function replaceHost<T>(value: T, from: string, to: string): T {
  if (typeof value === 'string') return value.split(from).join(to) as T;
  if (Array.isArray(value)) return value.map((v) => replaceHost(v, from, to)) as T;
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = replaceHost(v, from, to);
    return out as T;
  }
  return value;
}

export const COMPARED_ATTRIBUTES: (keyof PageResult)[] = [
  'status',
  'location',
  'contentType',
  'title',
  'metaDescription',
  'robots',
  'canonical',
  'h1',
  'jsonLd',
  'notFoundPage',
  'bodySha256',
  'error',
];

/** Every page attribute that differs, and every page found in only one result. */
export function compareResults(a: RunResult, b: RunResult): Difference[] {
  const diffs: Difference[] = [];
  const paths = [...new Set([...Object.keys(a.pages), ...Object.keys(b.pages)])].sort();
  for (const path of paths) {
    const pa = a.pages[path];
    const pb = b.pages[path];
    if (!pa || !pb) {
      diffs.push({ path, attribute: 'page', before: pa ? 'present' : 'absent', after: pb ? 'present' : 'absent' });
      continue;
    }
    for (const attr of COMPARED_ATTRIBUTES) {
      if (JSON.stringify(pa[attr]) !== JSON.stringify(pb[attr])) {
        diffs.push({ path, attribute: attr, before: pa[attr], after: pb[attr] });
      }
    }
  }
  return diffs;
}

export function formatDifferences(diffs: Difference[]): string {
  const lines = diffs.map(
    (d) => `${d.path}  ${d.attribute}\n  before: ${JSON.stringify(d.before)}\n  after:  ${JSON.stringify(d.after)}`,
  );
  return [...lines, `DIFFERENCES: ${diffs.length}`].join('\n');
}

// ---------- command line ----------

export interface Args {
  command: 'run' | 'compare';
  positional: string[];
  out?: string;
  base?: string;
  bypassCookie: boolean;
  compare?: string;
  replaceHost?: { from: string; to: string };
}

export function parseArgs(argv: string[]): Args {
  const [command, ...rest] = argv;
  if (command !== 'run' && command !== 'compare') throw new Error('first argument must be "run" or "compare"');
  const args: Args = { command, positional: [], bypassCookie: false };
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    const value = () => {
      const v = rest[++i];
      if (v === undefined) throw new Error(`${a} needs a value`);
      return v;
    };
    if (a === '--out') args.out = value();
    else if (a === '--base') args.base = value();
    else if (a === '--bypass-cookie') args.bypassCookie = true;
    else if (a === '--compare') args.compare = value();
    else if (a === '--replace-host') {
      const [from, to] = value().split('=');
      if (!from || !to) throw new Error('--replace-host takes <from>=<to>');
      args.replaceHost = { from, to };
    } else if (a.startsWith('--')) throw new Error(`unknown option ${a}`);
    else args.positional.push(a);
  }
  if (args.command === 'run' && !args.out) throw new Error('run needs --out <file>');
  if (args.command === 'compare' && args.positional.length !== 2) throw new Error('compare needs two result files');
  return args;
}

function readResult(file: string): RunResult {
  return JSON.parse(readFileSync(file, 'utf8')) as RunResult;
}

function report(a: RunResult, b: RunResult, swap?: { from: string; to: string }): number {
  const after = swap ? replaceHost(b, swap.from, swap.to) : b;
  const diffs = compareResults(a, after);
  console.log(formatDifferences(diffs));
  return diffs.length === 0 ? 0 : 1;
}

export async function main(argv: string[]): Promise<number> {
  let args: Args;
  try {
    args = parseArgs(argv);
  } catch (e) {
    console.error(`page-check: ${(e as Error).message}`);
    return 2;
  }
  if (args.command === 'compare') {
    return report(readResult(args.positional[0]), readResult(args.positional[1]), args.replaceHost);
  }
  const previous = args.compare ? readResult(args.compare) : undefined;
  const result = await runCheck({ base: args.base, bypassCookie: args.bypassCookie, previous });
  const text = JSON.stringify(result, null, 2) + '\n';
  writeFileSync(args.out!, text);
  const sha = createHash('sha256').update(text).digest('hex');
  const errors = Object.values(result.pages).filter((p) => p.error).length;
  console.log(
    `PAGES: ${result.meta.pageCount}  ERRORS: ${errors}  NOT-FOUND PAGES: ${
      Object.values(result.pages).filter((p) => p.notFoundPage).length
    }\nRESULT: ${args.out}  SHA-256: ${sha}`,
  );
  if (!previous) return 0;
  return report(previous, result, args.replaceHost);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then((code) => process.exit(code));
}
