'use client';

import type { IngredientSummary } from '@/types/ingredient';

interface IngredientTagStripProps {
  ingredients: IngredientSummary[];
  selected: Set<string>;
  onToggle: (id: string) => void;
}

export default function IngredientTagStrip({
  ingredients,
  selected,
  onToggle,
}: IngredientTagStripProps) {
  return (
    <div
      className="flex gap-2 overflow-x-auto pb-2 scrollbar-thin"
      role="group"
      aria-label="Filter by ingredient"
    >
      {ingredients.map((ing) => {
        const isSelected = selected.has(ing.id);

        return (
          <button
            key={ing.id}
            type="button"
            role="button"
            aria-pressed={isSelected}
            onClick={() => onToggle(ing.id)}
            className={`shrink-0 rounded-full border px-3 py-1 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current ${
              isSelected
                ? 'border-ink bg-ink text-canvas'
                : 'border-border text-ink-secondary hover:border-ink-muted hover:text-ink'
            }`}
          >
            {ing.name}
          </button>
        );
      })}
    </div>
  );
}
