/**
 * Conformance tests, 2FI-841 (decision 387): the Enrichment details panel treats an absent
 * `enrichment` exactly as `null`. Written by Claude chat; Claude Code does not edit this file.
 *
 * The bug: get_content leaves out a null field, so the recipe page passed `undefined`; the
 * panel checked `enrichment === null` and read `undefined.lastEnrichedAt` when opened.
 *
 * The panel opens on a click (useState(false)); these tests render it open by making that
 * one useState(false) call return true. No other behaviour of React is changed.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>();
  return {
    ...actual,
    useState: (initial: unknown) => (initial === false ? [true, () => {}] : actual.useState(initial)),
  };
});

const { default: SignalZone } = await import('@/components/SignalZone');
type Props = Parameters<typeof SignalZone>[0];

const renderOpen = (enrichment: unknown) =>
  renderToStaticMarkup(
    createElement(SignalZone, { resolved: 3, total: 5, entityLabel: 'ingredients', enrichment } as unknown as Props),
  );

describe('Enrichment details panel, opened', () => {
  it('enrichment null: "Not yet enriched."', () => {
    const html = renderOpen(null);
    expect(html).toContain('Not yet enriched.');
    expect(html).not.toContain('Last enriched');
  });

  it('enrichment absent (undefined): "Not yet enriched.", no error', () => {
    let html = '';
    expect(() => { html = renderOpen(undefined); }).not.toThrow();
    expect(html).toContain('Not yet enriched.');
    expect(html).not.toContain('Last enriched');
  });

  it('enrichment present: last enriched date and version, not "Not yet enriched."', () => {
    const html = renderOpen({ signals: [], lastEnrichedAt: '2026-03-30T12:00:00.000Z', enrichmentVersion: 7 });
    expect(html).toContain('Last enriched');
    expect(html).toContain('2026');
    expect(html).toContain('>7<');
    expect(html).not.toContain('Not yet enriched.');
  });
});
