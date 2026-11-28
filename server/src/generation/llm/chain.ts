/**
 * Several providers behind one interface: each request goes to the first provider and moves
 * to the next if it fails (rate limit, outage, declined request, bad output). A provider whose
 * key is rejected is skipped for the rest of the chain's life.
 */
import { LlmError, type LlmProvider, type LlmRequest, type LlmResponse } from './types';

export function chainProviders(providers: readonly LlmProvider[]): LlmProvider | null {
  if (!providers.length) return null;
  if (providers.length === 1) return providers[0];
  const dead = new Set<string>();
  return {
    id: providers.map((p) => p.id).join('→'),
    label: providers.map((p) => p.label).join(' → '),
    async complete(req: LlmRequest): Promise<LlmResponse> {
      const notes: string[] = [];
      let allFatal = true;
      for (const p of providers) {
        if (dead.has(p.label)) continue;
        try {
          const res = await p.complete(req);
          return notes.length ? { ...res, notes: [...(res.notes ?? []), ...notes] } : res;
        } catch (e) {
          const message = e instanceof Error ? e.message : String(e);
          const fatal = e instanceof LlmError && e.fatal;
          if (fatal) dead.add(p.label);
          else allFatal = false;
          notes.push(`${p.label} failed${fatal ? ' (disabled for this run)' : ''}: ${message}`);
        }
      }
      throw new LlmError(`Every model failed for ${req.purpose}: ${notes.join(' | ')}`, allFatal);
    },
  };
}
