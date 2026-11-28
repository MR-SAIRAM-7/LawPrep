import { useMemo, useSyncExternalStore } from 'react';

import { getDataVersion, subscribeDataChanged } from './events';

/**
 * Runs a synchronous repository query and re-runs it whenever data changes
 * (see `notifyDataChanged`) or a dependency changes. Dependencies should be
 * primitives (ids, filters), since they are compared by value.
 *
 * ```ts
 * const sets = useQuery(() => contentRepo.listSets({ kinds: ['mock'] }), []);
 * ```
 */
export function useQuery<T>(query: () => T, deps: readonly unknown[]): T {
  const version = useSyncExternalStore(subscribeDataChanged, getDataVersion, getDataVersion);
  const depsKey = JSON.stringify(deps);
  // `query` is intentionally excluded: it is a new closure every render, and
  // its inputs are captured by `depsKey`.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => query(), [version, depsKey]);
}
