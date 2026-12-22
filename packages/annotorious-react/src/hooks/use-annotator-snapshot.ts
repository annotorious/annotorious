import { useMemo, useSyncExternalStore } from 'react';
import type { AnyAnnotator } from '../annotorious-provider';

export interface SnapshotSource<T> {

  /** Subscribe to change notifications from a vanilla store. Returns an unsubscribe function. */
  subscribe(onChange: () => void): () => void;

  /** Read the current value from the vanilla store. */
  read(): T;

}

const noopSubscribe = () => () => {};

/**
 * @internal Bridges a vanilla annotator store into React via useSyncExternalStore.
 * 
 * useSyncExternalStore requires getSnapshot to return the same reference 
 * until the store has actually changed. Vanilla getters often return fresh 
 * copies, so this caches the last value, re-reads it only after a change 
 * notification, and keeps the old reference if `isEqual` says nothing changed.
 * 
 * @param getSource must be a stable (module-level) function
 */
export const useAnnotatorSnapshot = <A extends AnyAnnotator, T>(
  annotator: A | undefined,
  getSource: (annotator: A) => SnapshotSource<T>,
  fallback: T,
  isEqual: (a: T, b: T) => boolean = Object.is
): T => {
  const store = useMemo(() => {
    if (!annotator)
      return { subscribe: noopSubscribe, getSnapshot: () => fallback };

    const source = getSource(annotator);

    let stale = true;
    let current: { value: T } | undefined;

    return {
      subscribe: (onChange: () => void) => {
        // The store may have changed between render and subscription
        stale = true;

        return source.subscribe(() => {
          stale = true;
          onChange();
        });
      },
      getSnapshot: () => {
        if (stale || !current) {
          const next = source.read();
          if (!current || !isEqual(current.value, next))
            current = { value: next };

          stale = false;
        }

        return current.value;
      }
    };
  // `getSource`, `fallback` and `isEqual` are expected to be stable
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [annotator]);

  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}
