// Conformance tests for the JSON-LD escape (decision 196), written by
// Claude chat before implementation. Do not edit to make them pass.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import JsonLd from './JsonLd';

const BREAKOUT = '</script><script>alert(1)</script>';

const data = {
  '@context': 'https://schema.org',
  '@type': 'Recipe',
  name: `Muffins ${BREAKOUT}`,
  recipeIngredient: ['<UNKNOWN>', `flour ${BREAKOUT}`],
  recipeInstructions: [{ '@type': 'HowToStep', text: '<!-- <script>' }],
};

function countOf(haystack: string, needle: string): number {
  return haystack.toLowerCase().split(needle.toLowerCase()).length - 1;
}

describe('<JsonLd>', () => {
  const html = renderToStaticMarkup(<JsonLd data={data} />);

  it('renders exactly one script element, of type application/ld+json', () => {
    expect(countOf(html, '<script')).toBe(1);
    expect(countOf(html, '</script')).toBe(1);
    expect(html.startsWith('<script type="application/ld+json">')).toBe(true);
    expect(html.endsWith('</script>')).toBe(true);
  });

  it('holds the field text literally: the script body parses back to the input', () => {
    const body = html.slice('<script type="application/ld+json">'.length, -'</script>'.length);
    expect(body).not.toContain('<');
    expect(JSON.parse(body)).toEqual(data);
  });
});

// Source guard: JSON-LD reaches a page only through components/JsonLd.tsx.
const ROOT = join(__dirname, '..');
const SCANNED_DIRS = ['app', 'components', 'lib'];
const ALLOWED = join('components', 'JsonLd.tsx');

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...sourceFiles(full));
    else if (/\.(tsx?|jsx?|mjs|cjs)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(full);
  }
  return out;
}

const files = SCANNED_DIRS.flatMap((d) => sourceFiles(join(ROOT, d)));
const rel = (f: string) => relative(ROOT, f).split(sep).join('/');
const read = (f: string) => readFileSync(f, 'utf8');

describe('source guard', () => {
  it('scans the files it means to (control)', () => {
    const names = files.map(rel);
    expect(names).toContain('app/recipes/[slug]/page.tsx');
    expect(names).toContain(ALLOWED.split(sep).join('/'));
    expect(read(join(ROOT, ALLOWED))).toMatch(/dangerouslySetInnerHTML/);
    expect(read(join(ROOT, ALLOWED))).toMatch(/application\/ld\+json/);
  });

  it('only components/JsonLd.tsx writes an application/ld+json script', () => {
    const offenders = files
      .filter((f) => rel(f) !== ALLOWED.split(sep).join('/'))
      .filter((f) => /ld\+json/i.test(read(f)))
      .map(rel);
    expect(offenders).toEqual([]);
  });

  it('only components/JsonLd.tsx uses dangerouslySetInnerHTML', () => {
    const offenders = files
      .filter((f) => rel(f) !== ALLOWED.split(sep).join('/'))
      .filter((f) => /dangerouslySetInnerHTML/.test(read(f)))
      .map(rel);
    expect(offenders).toEqual([]);
  });

  it('components/JsonLd.tsx serializes with serializeJsonLd, not JSON.stringify', () => {
    const src = read(join(ROOT, ALLOWED));
    expect(src).toMatch(/serializeJsonLd\s*\(/);
    expect(src).not.toMatch(/JSON\.stringify/);
  });

  it('the recipe page renders its JSON-LD through <JsonLd>', () => {
    const page = read(join(ROOT, 'app', 'recipes', '[slug]', 'page.tsx'));
    expect(page).toMatch(/import\s+JsonLd\s+from\s+['"]@\/components\/JsonLd['"]/);
    expect(page).toMatch(/<JsonLd\s+data=\{seoData\}\s*\/>/);
  });
});
