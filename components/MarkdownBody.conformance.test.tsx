/**
 * Conformance tests, the author page: components/MarkdownBody.tsx renders a record's
 * narrative.body, which the schema defines as Markdown ("Long form, Markdown").
 * Written by Claude chat before implementation; Claude Code does not edit this file.
 *
 * Decision 278 (Ted, 2026-12-01, Biga decision log): the author page renders narrative.body
 * as Markdown, with a renderer that does not pass raw HTML through, in a component recipe
 * pages can reuse later.
 *
 * Interface: components/MarkdownBody.tsx, a default export, a server-renderable component
 * taking { markdown: string }. It uses the react-markdown package (version 10), with no
 * plugin that lets raw HTML through. Links get the site's content link class, link-content
 * (CLAUDE.md, WCAG link requirement). It renders nothing else around the Markdown's own
 * elements except one wrapping <div>.
 */
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

const MarkdownBody = (await import('@/components/MarkdownBody')).default as (p: { markdown: string }) => ReactElement;
const render = (markdown: string) => renderToStaticMarkup(MarkdownBody({ markdown }));

const BIO = [
  'Ted Fay is a cook, cyclist, gardener and digital marketer by trade.',
  'Outside of client work, he rides long-distance with [Chicago Rando](https://chicagorando.org/).',
].join('\n\n');

describe('MarkdownBody (decision 278)', () => {
  it('paragraphs become <p> elements', () => {
    const html = render(BIO);
    expect(html.match(/<p[ >]/g)).toHaveLength(2);
    expect(html).toContain('Ted Fay is a cook, cyclist, gardener and digital marketer by trade.');
  });

  it('a Markdown link becomes a link with its text and address, with the class link-content', () => {
    const html = render(BIO);
    expect(html).toMatch(/<a [^>]*href="https:\/\/chicagorando\.org\/"[^>]*>Chicago Rando<\/a>/);
    expect(html).toMatch(/<a [^>]*class="link-content"/);
    expect(html).not.toContain('](https://');
  });

  it('emphasis and lists render as elements', () => {
    const html = render('Some *sharp* salt.\n\n- one\n- two');
    expect(html).toContain('<em>sharp</em>');
    expect(html).toMatch(/<ul[ >]/);
    expect(html.match(/<li[ >]/g)).toHaveLength(2);
  });

  it('raw HTML in the text is not passed through as HTML', () => {
    const html = render('Before <script>alert(1)</script> after <b>bold</b>.');
    expect(html).not.toContain('<script');
    expect(html).not.toContain('<b>');
  });

  it('a javascript: link gets no javascript: address', () => {
    const html = render('[click](javascript:alert(1))');
    expect(html).not.toMatch(/href="javascript:/i);
  });

  it('one wrapping <div> around the Markdown elements', () => {
    const html = render('Just one line.');
    expect(html.startsWith('<div')).toBe(true);
    expect(html.endsWith('</div>')).toBe(true);
    expect(html.match(/<div[ >]/g)).toHaveLength(1);
  });
});
