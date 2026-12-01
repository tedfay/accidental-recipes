import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  BYPASS_COOKIE,
  FIXED_PATHS,
  MISSING_PATH,
  USER_AGENT,
  buildPathList,
  compareResults,
  decodeEntities,
  extractLinks,
  extractPage,
  formatDifferences,
  main,
  markNotFound,
  parseArgs,
  replaceHost,
  runCheck,
  sitemapPaths,
  type Fetcher,
  type RunResult,
} from './page-check';

const HOSTS = ['accidentalrecipes.com'];
const BASE = 'https://accidentalrecipes.com';

describe('extractPage', () => {
  const page = `<!DOCTYPE html><html lang="en"><head>
    <meta charset="utf-8">
    <title>Fig &amp; Sesame Bars | Accidental Recipes</title>
    <meta name="description" content="Dense, chewy &quot;bars&quot;">
    <meta content="noindex, follow" name="ROBOTS">
    <link rel="canonical" href="https://accidentalrecipes.com/recipes/fig">
    <script type="application/ld+json">{"@context":"https://schema.org","@type":"Recipe","name":"a \\u003c b"}</script>
  </head><body>
    <h1 class="x">Fig <span>and</span>   Sesame</h1>
    <script>self.__next_f.push([1,"<title>Not a title</title><h1>No</h1>"])</script>
    <!-- <link rel="canonical" href="https://wrong.example/"> -->
  </body></html>`;

  it('records title, description, robots, canonical and H1, decoded, with head placement', () => {
    const r = extractPage(page);
    expect(r.title).toEqual([{ value: 'Fig & Sesame Bars | Accidental Recipes', inHead: true }]);
    expect(r.metaDescription).toEqual([{ value: 'Dense, chewy "bars"', inHead: true }]);
    expect(r.robots).toEqual([{ value: 'noindex, follow', inHead: true }]);
    expect(r.canonical).toEqual([{ value: 'https://accidentalrecipes.com/recipes/fig', inHead: true }]);
    expect(r.h1).toEqual(['Fig and Sesame']);
  });

  it('ignores markup inside scripts and comments', () => {
    const r = extractPage(page);
    expect(r.title).toHaveLength(1);
    expect(r.h1).toHaveLength(1);
    expect(r.canonical).toHaveLength(1);
  });

  it('parses JSON-LD and records its types', () => {
    expect(extractPage(page).jsonLd).toEqual([{ parses: true, types: ['Recipe'], inHead: true }]);
  });

  it('marks metadata streamed into the body as outside <head> (decision 241)', () => {
    const r = extractPage(
      '<html><head><meta charset="utf-8"></head><body><title>T</title><link rel="canonical" href="/x"><meta name="robots" content="index"></body></html>',
    );
    expect(r.title).toEqual([{ value: 'T', inHead: false }]);
    expect(r.canonical).toEqual([{ value: '/x', inHead: false }]);
    expect(r.robots).toEqual([{ value: 'index', inHead: false }]);
  });

  it('records every occurrence, so a duplicate canonical shows', () => {
    const r = extractPage(
      '<html><head><link rel="canonical" href="/a"></head><body><link href="/b" rel="canonical"></body></html>',
    );
    expect(r.canonical.map((c) => c.value)).toEqual(['/a', '/b']);
  });

  it('records JSON-LD that does not parse, and @graph and array types', () => {
    const r = extractPage(
      '<head><script type="application/ld+json">{"@type": </script>' +
        '<script type="application/ld+json">{"@graph":[{"@type":"Recipe"},{"@type":["Person","Thing"]}]}</script></head>',
    );
    expect(r.jsonLd[0].parses).toBe(false);
    expect(r.jsonLd[0].error).toBeTruthy();
    expect(r.jsonLd[1]).toEqual({ parses: true, types: ['Recipe', 'Person', 'Thing'], inHead: true });
  });

  it('returns empty lists for absent elements', () => {
    expect(extractPage('<html><head></head><body></body></html>')).toEqual({
      title: [],
      metaDescription: [],
      robots: [],
      canonical: [],
      h1: [],
      jsonLd: [],
    });
  });
});

describe('decodeEntities', () => {
  it('decodes named and numeric entities and leaves unknown ones', () => {
    expect(decodeEntities('&lt;a&gt; &#39;x&#x27; &unknown;')).toBe("<a> 'x' &unknown;");
  });
});

describe('page discovery (decision 242)', () => {
  it('reads sitemap paths for the site host only', () => {
    const xml = `<urlset><url><loc>https://accidentalrecipes.com/</loc></url>
      <url><loc> https://accidentalrecipes.com/recipes/a </loc></url>
      <url><loc>https://other.example/x</loc></url></urlset>`;
    expect(sitemapPaths(xml, HOSTS)).toEqual(['/', '/recipes/a']);
  });

  it('finds ingredient and Term links, same site only, without query or fragment', () => {
    const html = `<a href="/ingredients/Q1">a</a><a href="https://accidentalrecipes.com/terms/allium#x">b</a>
      <a href="/ingredients/Q1?y=1">dup</a><a href="https://other.example/ingredients/Q9">no</a>
      <a href="/recipes/r">no</a><script>"<a href=\\"/ingredients/Q7\\">"</script>`;
    expect(extractLinks(html, ['/ingredients/', '/terms/'], BASE, HOSTS).sort()).toEqual([
      '/ingredients/Q1',
      '/terms/allium',
    ]);
  });

  it('treats production-host links as same-site on another base', () => {
    const html = '<a href="https://accidentalrecipes.com/ingredients/Q2">x</a><a href="/ingredients/Q3">y</a>';
    expect(
      extractLinks(html, ['/ingredients/'], 'http://localhost:8888', ['localhost:8888', 'accidentalrecipes.com']).sort(),
    ).toEqual(['/ingredients/Q2', '/ingredients/Q3']);
  });

  it('builds a sorted union that always holds the fixed paths', () => {
    const list = buildPathList(['/recipes/b', '/gone'], ['/recipes/b', '/recipes/a']);
    expect(list).toEqual([...new Set([...FIXED_PATHS, '/gone', '/recipes/a', '/recipes/b'])].sort());
  });
});

describe('markNotFound (decision 247)', () => {
  const tag = (value: string) => [{ value, inHead: true }];
  const probe = ['noindex'];

  it('flags a page with the probe robots and no canonical, whatever its status, title or H1', () => {
    expect(markNotFound({ status: 200, title: tag('Accidental Recipes'), robots: tag('noindex'), h1: [] }, probe).notFoundPage).toBe(true);
    expect(markNotFound({ status: 404, robots: tag('noindex'), canonical: [], h1: ['Page not found'] }, probe).notFoundPage).toBe(true);
  });

  it('does not flag the home page, which shares the not-found title', () => {
    const home = { status: 200, title: tag('Accidental Recipes'), robots: [], canonical: tag('https://accidentalrecipes.com') };
    expect(markNotFound(home, probe).notFoundPage).toBeUndefined();
  });

  it('does not flag a noindex page that has a canonical (ingredient and Term pages)', () => {
    expect(markNotFound({ status: 200, robots: tag('noindex'), canonical: tag('/terms/allium') }, probe).notFoundPage).toBeUndefined();
  });

  it('needs the robots values to match exactly', () => {
    expect(markNotFound({ status: 200, robots: tag('noindex, follow'), canonical: [] }, probe).notFoundPage).toBeUndefined();
    expect(markNotFound({ status: 200, robots: [...tag('noindex'), ...tag('noindex')], canonical: [] }, probe).notFoundPage).toBeUndefined();
    expect(markNotFound({ status: 200, robots: [], canonical: [] }, probe).notFoundPage).toBeUndefined();
  });

  it('flags nothing when the probe has no robots value, and never a non-HTML file', () => {
    expect(markNotFound({ status: 200, robots: [], canonical: [] }, []).notFoundPage).toBeUndefined();
    expect(markNotFound({ status: 200, bodySha256: 'x' }, probe).notFoundPage).toBeUndefined();
  });
});

function result(pages: RunResult['pages'], base = BASE): RunResult {
  return {
    meta: {
      base,
      startedAt: '2026-12-01T00:00:00.000Z',
      finishedAt: '2026-12-01T00:01:00.000Z',
      userAgent: USER_AGENT,
      bypassCookie: false,
      notFoundRobots: [],
      pageCount: Object.keys(pages).length,
      nodeVersion: 'v22',
    },
    pages,
  };
}

describe('compareResults', () => {
  const a = result({
    '/': { status: 200, title: [{ value: 'Home', inHead: true }] },
    '/gone': { status: 200 },
  });

  it('finds no differences between equal results, whatever the meta', () => {
    const b = structuredClone(a);
    b.meta.startedAt = '2027-01-01T00:00:00.000Z';
    expect(compareResults(a, b)).toEqual([]);
  });

  it('lists each attribute that differs and each page in only one result', () => {
    const b = result({
      '/': { status: 200, title: [{ value: 'Home', inHead: false }] },
      '/new': { status: 200 },
    });
    expect(compareResults(a, b)).toEqual([
      { path: '/', attribute: 'title', before: [{ value: 'Home', inHead: true }], after: [{ value: 'Home', inHead: false }] },
      { path: '/gone', attribute: 'page', before: 'present', after: 'absent' },
      { path: '/new', attribute: 'page', before: 'absent', after: 'present' },
    ]);
  });

  it('compares every recorded attribute', () => {
    const attrs = {
      status: [200, 503],
      location: ['/a', '/b'],
      contentType: ['text/html', 'text/plain'],
      metaDescription: [[], [{ value: 'd', inHead: true }]],
      robots: [[], [{ value: 'noindex', inHead: true }]],
      canonical: [[], [{ value: '/c', inHead: true }]],
      h1: [['a'], ['b']],
      jsonLd: [[], [{ parses: true, types: [], inHead: true }]],
      notFoundPage: [undefined, true],
      bodySha256: ['x', 'y'],
      error: [undefined, 'timeout'],
    } as const;
    for (const [attr, [before, after]] of Object.entries(attrs)) {
      const d = compareResults(result({ '/': { status: 200, [attr]: before } }), result({ '/': { status: 200, [attr]: after } }));
      expect(d.map((x) => x.attribute), attr).toEqual([attr]);
    }
  });

  it('applies a host replacement to every string (decision 245)', () => {
    const local = result({ '/': { status: 200, canonical: [{ value: 'http://localhost:8888/', inHead: true }] } }, 'http://localhost:8888');
    const prod = result({ '/': { status: 200, canonical: [{ value: 'https://accidentalrecipes.com/', inHead: true }] } });
    expect(compareResults(prod, local)).toHaveLength(1);
    expect(compareResults(prod, replaceHost(local, 'http://localhost:8888', 'https://accidentalrecipes.com'))).toEqual([]);
  });

  it('formats differences with a count line', () => {
    expect(formatDifferences([])).toBe('DIFFERENCES: 0');
    expect(formatDifferences([{ path: '/', attribute: 'status', before: 200, after: 503 }])).toBe(
      '/  status\n  before: 200\n  after:  503\nDIFFERENCES: 1',
    );
  });
});

describe('runCheck', () => {
  const pages: Record<string, { status: number; type: string; body: string; location?: string }> = {
    [MISSING_PATH]: { status: 404, type: 'text/html', body: '<head><title>Site</title><meta name="robots" content="noindex"></head>' },
    '/sitemap.xml': {
      status: 200,
      type: 'application/xml',
      body: '<urlset><url><loc>https://accidentalrecipes.com/</loc></url><url><loc>https://accidentalrecipes.com/recipes/a</loc></url></urlset>',
    },
    '/ingredients': {
      status: 200,
      type: 'text/html; charset=utf-8',
      body: '<head><title>Ingredients</title></head><a href="/ingredients/Q1">x</a><a href="/terms/allium">y</a>',
    },
    '/': { status: 200, type: 'text/html', body: '<head><title>Site</title><link rel="canonical" href="https://accidentalrecipes.com"></head>' },
    '/recipes/a': { status: 200, type: 'text/html', body: '<head><title>Site</title><meta name="robots" content="noindex"></head>' },
    '/ingredients/Q1': { status: 301, type: 'text/html', body: '', location: '/ingredients/Q2' },
    '/terms/allium': { status: 200, type: 'text/html', body: '<head><title>Allium</title></head>' },
    '/robots.txt': { status: 200, type: 'text/plain', body: 'User-agent: *' },
  };
  const calls: { url: string; init: RequestInit }[] = [];
  const fetcher: Fetcher = async (url, init) => {
    calls.push({ url, init });
    const p = pages[new URL(url).pathname] ?? { status: 404, type: 'text/html', body: '' };
    const headers = new Headers({ 'content-type': p.type });
    if (p.location) headers.set('location', p.location);
    return new Response(p.body, { status: p.status, headers });
  };

  it('checks the union of pages and records each one', async () => {
    calls.length = 0;
    const previous = result({ '/old': { status: 200 } });
    const r = await runCheck({ fetcher, previous });
    expect(Object.keys(r.pages)).toEqual(
      ['/', '/ingredients', '/ingredients/Q1', '/old', '/recipes/a', '/robots.txt', '/sitemap.xml', '/terms/allium'],
    );
    expect(r.meta.pageCount).toBe(8);
    expect(r.meta.notFoundRobots).toEqual(['noindex']);
    expect(r.pages['/recipes/a'].notFoundPage).toBe(true);
    expect(r.pages['/'].notFoundPage).toBeUndefined();
    expect(r.pages['/ingredients/Q1']).toMatchObject({ status: 301, location: '/ingredients/Q2' });
    expect(r.pages['/robots.txt'].bodySha256).toMatch(/^[0-9a-f]{64}$/);
    expect(r.pages['/robots.txt'].title).toBeUndefined();
    expect(r.pages['/old'].status).toBe(404);
  });

  it('never follows redirects and always sends the Googlebot user agent', async () => {
    calls.length = 0;
    await runCheck({ fetcher });
    expect(calls.length).toBeGreaterThan(0);
    for (const c of calls) {
      expect(c.init.redirect).toBe('manual');
      expect((c.init.headers as Record<string, string>)['user-agent']).toBe(USER_AGENT);
      expect((c.init.headers as Record<string, string>).cookie).toBeUndefined();
    }
  });

  it('sends the bypass cookie on every request only when asked', async () => {
    calls.length = 0;
    const r = await runCheck({ fetcher, bypassCookie: true });
    expect(r.meta.bypassCookie).toBe(true);
    for (const c of calls) expect((c.init.headers as Record<string, string>).cookie).toBe(`${BYPASS_COOKIE}=1`);
  });

  it('records a failed request as an error, not a crash', async () => {
    const failing: Fetcher = async (url, init) => {
      if (new URL(url).pathname === '/') throw new Error('connection reset');
      return fetcher(url, init);
    };
    const r = await runCheck({ fetcher: failing });
    expect(r.pages['/']).toEqual({ status: null, error: 'connection reset' });
  });

  it('uses the given base for requests', async () => {
    calls.length = 0;
    await runCheck({ fetcher, base: 'http://localhost:8888/' });
    expect(calls.every((c) => c.url.startsWith('http://localhost:8888/'))).toBe(true);
  });
});

describe('parseArgs', () => {
  it('reads run options', () => {
    expect(parseArgs(['run', '--out', 'r.json', '--bypass-cookie', '--compare', 'p.json', '--replace-host', 'a=b'])).toEqual({
      command: 'run',
      positional: [],
      out: 'r.json',
      bypassCookie: true,
      compare: 'p.json',
      replaceHost: { from: 'a', to: 'b' },
    });
  });
  it('rejects bad usage', () => {
    expect(() => parseArgs([])).toThrow();
    expect(() => parseArgs(['run'])).toThrow(/--out/);
    expect(() => parseArgs(['compare', 'a.json'])).toThrow(/two/);
    expect(() => parseArgs(['run', '--out', 'x', '--nope'])).toThrow(/unknown/);
  });
});

describe('main compare (exit codes)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'page-check-'));
  const write = (name: string, r: RunResult) => {
    const file = join(dir, name);
    writeFileSync(file, JSON.stringify(r));
    return file;
  };
  const a = write('a.json', result({ '/': { status: 200 } }));
  const same = write('same.json', result({ '/': { status: 200 } }));
  const other = write('other.json', result({ '/': { status: 503 } }));

  it('returns 0 with no differences, 1 with differences, 2 on bad usage', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await main(['compare', a, same])).toBe(0);
    expect(await main(['compare', a, other])).toBe(1);
    expect(await main(['compare', a])).toBe(2);
    expect(log.mock.calls.map((c) => c[0])).toEqual(['DIFFERENCES: 0', '/  status\n  before: 200\n  after:  503\nDIFFERENCES: 1']);
    log.mockRestore();
    err.mockRestore();
  });
});
