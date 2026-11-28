/**
 * Clearly fictional in-app ranks. Real professional titles ("Advocate", "Judge")
 * are deliberately not used.
 */

export interface LevelDef {
  id: string;
  title: string;
  minXp: number;
}

export interface LevelProgress {
  level: LevelDef;
  index: number;
  next: LevelDef | null;
  /** 0..1 progress toward the next level (1 at the top level). */
  progress: number;
}

export function levelForXp(xp: number, levels: readonly LevelDef[]): LevelProgress {
  if (levels.length === 0) throw new Error('No levels configured');
  const sorted = [...levels].sort((a, b) => a.minXp - b.minXp);
  let index = 0;
  for (let i = 0; i < sorted.length; i++) if (xp >= sorted[i].minXp) index = i;
  const level = sorted[index];
  const next = sorted[index + 1] ?? null;
  const progress = next ? (xp - level.minXp) / (next.minXp - level.minXp) : 1;
  return { level, index, next, progress: Math.max(0, Math.min(1, progress)) };
}
