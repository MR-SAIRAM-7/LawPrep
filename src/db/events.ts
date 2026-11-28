/**
 * A tiny change signal. Services call `notifyDataChanged()` after writes; the
 * `useQuery` hook re-runs its query when the version changes.
 */
type Listener = () => void;

let version = 0;
const listeners = new Set<Listener>();

export function notifyDataChanged() {
  version += 1;
  listeners.forEach((l) => l());
}

export function subscribeDataChanged(listener: Listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getDataVersion() {
  return version;
}
