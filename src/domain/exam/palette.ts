/** Question palette states, matching the CBT convention. */

export const PALETTE_STATES = [
  'NOT_VISITED',
  'NOT_ANSWERED',
  'ANSWERED',
  'MARKED',
  'ANSWERED_AND_MARKED',
] as const;
export type PaletteState = (typeof PALETTE_STATES)[number];

export interface PaletteInput {
  visited: boolean;
  flagged: boolean;
  selectedKey: string | null;
}

export function paletteState(r: PaletteInput | undefined): PaletteState {
  if (!r || (!r.visited && r.selectedKey == null && !r.flagged)) return 'NOT_VISITED';
  const answered = r.selectedKey != null;
  if (r.flagged) return answered ? 'ANSWERED_AND_MARKED' : 'MARKED';
  return answered ? 'ANSWERED' : 'NOT_ANSWERED';
}

export function paletteCounts(
  questionIds: readonly string[],
  responses: ReadonlyMap<string, PaletteInput>,
): Record<PaletteState, number> {
  const counts = Object.fromEntries(PALETTE_STATES.map((s) => [s, 0])) as Record<PaletteState, number>;
  for (const id of questionIds) counts[paletteState(responses.get(id))] += 1;
  return counts;
}

export interface SubmitSummary {
  total: number;
  answered: number;
  unanswered: number;
  marked: number;
}

export function submitSummary(
  questionIds: readonly string[],
  responses: ReadonlyMap<string, PaletteInput>,
): SubmitSummary {
  let answered = 0;
  let marked = 0;
  for (const id of questionIds) {
    const r = responses.get(id);
    if (r?.selectedKey != null) answered += 1;
    if (r?.flagged) marked += 1;
  }
  return { total: questionIds.length, answered, unanswered: questionIds.length - answered, marked };
}
