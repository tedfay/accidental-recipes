// Enrichment types are platform-generic — canonical home is types/enrichment.ts.
// Re-exported here so existing callers can keep importing from '@/types/recipe'.
import type { ContentEnrichment } from './enrichment';
export type { ContentEnrichment, EnrichmentSignal } from './enrichment';

/** View model for recipe cards on the home page and search results. */
export interface SearchResult {
  path: string;
  name: string;
  headnote: string | null;
  ingredientCount: number;
}

// ─── Images (2FI-215) ──────────────────────────────────────────────────────
// Mirrors Biga-MCP/src/types/images.ts. Keep these in sync.

export type ImageSourceType = 'ai_generated' | 'stock' | 'original' | 'imported';

export interface ImageSource {
  type: ImageSourceType;
  model?: string;
  provider?: string;
  prompt?: string;
  generated_at?: string;
  generated_by?: string;
  credit?: string;
  license?: string;
}

export interface ImageAttribution {
  text: string;
  display: boolean;
}

export interface ImageEmbeddedMetadata {
  credit: string;
  source: string;
  copyright: string;
}

export interface ImageEntry {
  /** Path within the storage bucket — public URL composed at read time. */
  storage_path: string;
  filename: string;
  alt: string;
  width: number;
  height: number;
  mime_type: string;
  sha256: string;
  source: ImageSource;
  attribution: ImageAttribution;
  embedded_metadata?: ImageEmbeddedMetadata;
  embedded_metadata_skipped?: boolean;
  uploaded_at: string;
}

/** Keyed by role — "hero" today; "thumb" / "og" reserved for future use. */
export type ImagesJsonb = Record<string, ImageEntry>;
