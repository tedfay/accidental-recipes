// Conformance tests for the JSON-LD escape (decision 196), written by
// Claude chat before implementation. Do not edit to make them pass.
import { describe, expect, it } from 'vitest';
import { serializeJsonLd } from './json-ld';

const BREAKOUT = '</script><script>alert(1)</script>';
// The JSON Unicode escape for '<' (backslash, u, 003c), built so the source
// holds no backslash-u sequence (Linear rewrites them in posted text).
const ESC = '\\' + 'u003c';

const sample = {
  '@context': 'https://schema.org',
  '@type': 'Recipe',
  name: `Muffins ${BREAKOUT}`,
  description: 'a <!-- comment opener and a < b > c & d',
  recipeIngredient: ['1 cup flour', '<UNKNOWN>', '2 < 3'],
  recipeInstructions: [{ '@type': 'HowToStep', text: `Mix. ${BREAKOUT}` }],
  author: { '@type': 'Person', name: 'Ted Fay' },
  nested: { deeper: [{ text: '</SCRIPT >' }] },
  unicode: [0xe9, 0x2028, 0x2029, 0x1f9c1].map((c) => String.fromCodePoint(c)).join(' '),
  count: 12,
  flag: true,
};

describe('serializeJsonLd', () => {
  it('leaves no "<" character in the output', () => {
    expect(serializeJsonLd(sample)).not.toContain('<');
  });

  it('is JSON.stringify with every "<" written as the JSON Unicode escape (backslash, u, 003c), and nothing else changed', () => {
    const expected = JSON.stringify(sample).split('<').join(ESC);
    expect(serializeJsonLd(sample)).toBe(expected);
  });

  it('keeps the meaning: parsing the output gives back the input', () => {
    expect(JSON.parse(serializeJsonLd(sample))).toEqual(sample);
  });

  it('returns exactly JSON.stringify when the data holds no "<"', () => {
    const plain = { '@type': 'Recipe', name: 'Plain > & " \\ text', n: 1 };
    expect(serializeJsonLd(plain)).toBe(JSON.stringify(plain));
  });

  it('escapes "<" in object keys as well as values', () => {
    const data = { '<key>': 'value' };
    const out = serializeJsonLd(data);
    expect(out).not.toContain('<');
    expect(JSON.parse(out)).toEqual(data);
  });

  it('escapes every "<", not only the first', () => {
    const data = { a: '<<<', b: ['<', '<'] };
    expect(serializeJsonLd(data)).toBe(`{"a":"${ESC}${ESC}${ESC}","b":["${ESC}","${ESC}"]}`);
  });
});
