import type { IntelligencePipelineResult } from '../types/domain.js';

interface CacheEntry {
  key: string;
  value: IntelligencePipelineResult;
  createdAt: number;
}

/**
 * Snapshot-keyed in-memory cache so repeated dashboard, inventory, forecast,
 * and network calls reuse deterministic pipeline results without recomputing.
 */
export class SnapshotCache {
  private entry: CacheEntry | null = null;
  private hits = 0;
  private misses = 0;

  get(snapshotKey: string): IntelligencePipelineResult | null {
    if (this.entry && this.entry.key === snapshotKey) {
      this.hits += 1;
      return this.entry.value;
    }
    this.misses += 1;
    return null;
  }

  set(snapshotKey: string, value: IntelligencePipelineResult): void {
    this.entry = {
      key: snapshotKey,
      value,
      createdAt: Date.now(),
    };
  }

  invalidate(): void {
    this.entry = null;
  }

  stats(): { enabled: boolean; entries: number; hits: number; misses: number } {
    return {
      enabled: true,
      entries: this.entry ? 1 : 0,
      hits: this.hits,
      misses: this.misses,
    };
  }
}
