/**
 * Conformance tests, the home page ingredient panel uses lib/ingredient-filter.ts.
 * Written by Claude chat before implementation; Claude Code does not edit this file.
 *
 * Decisions 299 and 300 (Ted, 2026-12-02); rules and interface in
 * lib/ingredient-filter.conformance.test.ts. The repo's tests have no DOM, so this file
 * checks the panel's source; Claude chat checks the behavior in a browser at review.
 *
 * Interface: components/IngredientFilterPanel.tsx
 *   - imports groupIngredients and resolveIngredientEnter from '@/lib/ingredient-filter',
 *     and keeps no category list of its own;
 *   - its ingredient text box handles the Enter key (onKeyDown, comparing e.key with 'Enter') by calling
 *     resolveIngredientEnter; a non-null select is passed to onToggle; the message is shown;
 *   - the message is shown in an element with aria-live="polite" (CLAUDE.md: regions that
 *     update without navigation);
 *   - the props are unchanged: { ingredients, frequencyMap, selectedIngredients, onToggle }.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..');
const src = readFileSync(join(ROOT, 'components', 'IngredientFilterPanel.tsx'), 'utf8');
// Comments removed, so a rule can't be met by a comment.
const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

describe('IngredientFilterPanel wiring (decisions 299, 300)', () => {
  it('imports both functions from lib/ingredient-filter', () => {
    expect(code).toMatch(
      /import\s*\{[^}]*\bgroupIngredients\b[^}]*\}\s*from\s*'@\/lib\/ingredient-filter'/,
    );
    expect(code).toMatch(
      /import\s*\{[^}]*\bresolveIngredientEnter\b[^}]*\}\s*from\s*'@\/lib\/ingredient-filter'/,
    );
  });

  it('calls both functions', () => {
    expect(code).toMatch(/\bgroupIngredients\s*\(/);
    expect(code).toMatch(/\bresolveIngredientEnter\s*\(/);
  });

  it('keeps no category list of its own', () => {
    for (const name of ['flavor_base', 'leavening', 'thickener', 'sweetener']) {
      expect(code).not.toContain(`'${name}'`);
    }
    expect(code).not.toMatch(/\bCATEGORY_ORDER\s*=/);
  });

  it('handles the Enter key in the text box', () => {
    expect(code).toMatch(/onKeyDown\s*=/);
    expect(code).toMatch(/\.key\s*[!=]==\s*'Enter'/);
  });

  it('shows the message in a polite live region', () => {
    expect(code).toMatch(/aria-live\s*=\s*"polite"/);
  });

  it('keeps its props', () => {
    expect(code).toMatch(
      /interface IngredientFilterPanelProps\s*\{\s*ingredients: IngredientSummary\[\];\s*frequencyMap: Record<string, number>;\s*selectedIngredients: Set<string>;\s*onToggle: \(id: string\) => void;\s*\}/,
    );
  });
});

describe('the comment stripper (control)', () => {
  it('removes comments and keeps code, including URLs in strings', () => {
    const sample = "a(); // onKeyDown=\n/* aria-live=\"polite\" */ const u = 'https://x.org';";
    const out = sample.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
    expect(out).not.toMatch(/onKeyDown|aria-live/);
    expect(out).toContain("'https://x.org'");
    expect(out).toContain('a();');
  });
});
