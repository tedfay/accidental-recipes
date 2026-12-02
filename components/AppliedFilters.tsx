'use client';

import { useEffect, useRef } from 'react';
import { focusAfterRemove, type AppliedFilter } from '@/lib/applied-filters';

interface AppliedFiltersProps {
  filters: AppliedFilter[];
  onRemove: (id: string) => void;
  onClearAll: () => void;
  emptyFocusId: string;
}

const FOCUS_CLASSES =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current';

/** Pending focus after a removal: a filter id, or null for the emptyFocusId element. */
type PendingFocus = { target: string | null } | null;

export default function AppliedFilters({
  filters,
  onRemove,
  onClearAll,
  emptyFocusId,
}: AppliedFiltersProps) {
  const buttonRefs = useRef(new Map<string, HTMLButtonElement>());
  const pendingFocus = useRef<PendingFocus>(null);

  useEffect(() => {
    const pending = pendingFocus.current;
    if (pending === null) return;
    pendingFocus.current = null;
    const button = pending.target === null ? undefined : buttonRefs.current.get(pending.target);
    if (button) {
      button.focus();
    } else {
      document.getElementById(emptyFocusId)?.focus();
    }
  }, [filters, emptyFocusId]);

  if (filters.length === 0) return null;

  const handleRemove = (id: string) => {
    pendingFocus.current = {
      target: focusAfterRemove(
        filters.map((f) => f.id),
        id,
      ),
    };
    onRemove(id);
  };

  const handleClearAll = () => {
    pendingFocus.current = { target: null };
    onClearAll();
  };

  return (
    <div role="group" aria-label="Applied filters" className="flex flex-wrap items-center gap-2">
      {filters.map((f) => (
        <button
          key={f.id}
          ref={(el) => {
            if (el) buttonRefs.current.set(f.id, el);
            else buttonRefs.current.delete(f.id);
          }}
          type="button"
          aria-label={`Remove ${f.typeLabel}: ${f.name}`}
          onClick={() => handleRemove(f.id)}
          className={`inline-flex min-h-6 min-w-6 items-center gap-1 rounded-full border border-border px-2.5 py-1 text-xs text-ink-secondary hover:border-ink-muted hover:text-ink ${FOCUS_CLASSES}`}
        >
          {`${f.typeLabel}: ${f.name}`}
          <span aria-hidden="true">×</span>
        </button>
      ))}
      <button
        type="button"
        onClick={handleClearAll}
        className={`inline-flex min-h-6 min-w-6 items-center rounded-full border border-transparent px-2.5 py-1 text-xs text-ink-secondary underline hover:text-ink ${FOCUS_CLASSES}`}
      >
        Clear all
      </button>
    </div>
  );
}
