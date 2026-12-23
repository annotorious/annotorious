import { useMemo, useSyncExternalStore, type DependencyList } from 'react';
import type { AnyAnnotator } from './annotorious-context';

export interface SnapshotSource<T> {

  /** Subscribes to change notifications from a vanilla store. Returns an unsubscribe function. */
  subscribe(onChange: () => void): () => void;

  /** Reads the current value from the vanilla store. */
  read(): T;

}

export interface SnapshotStore<T> {

  subscribe(onStoreChange: () => void): () => void;

  getSnapshot(): T;

}

/**
 * useSyncExternalStore requires getSnapshot to return the same reference until
 * the store has actually changed. But vanilla getters often return fresh copies.
 * This store caches the last value, re-reads it only after a change notification,
 * and keeps the previous reference if `isEqual` says nothing has changed.
 */
export const createSnapshotStore = <T>(
  source: SnapshotSource<T>,
  isEqual: (a: T, b: T) => boolean = Object.is
): SnapshotStore<T> => {
  let stale = true;
  let current: { value: T } | undefined;

  return {
    subscribe: onStoreChange => {
      // The vanilla store may have changed between render and subscription
      stale = true;

      return source.subscribe(() => {
        stale = true;
        onStoreChange();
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
}

const createConstantStore = <T>(value: T): SnapshotStore<T> => ({
  subscribe: () => () => {},
  getSnapshot: () => value
});

/**
 * @internal Bridges a vanilla annotator store into React. Re-renders only 
 * when the value read from the source has actually changed.
 * 
 * @param createSource called once per annotator (and whenever `deps` change)
 * @param fallback returned while no annotator is mounted. Must be stable.
 * @param isEqual must be stable
 */
export const useAnnotatorSnapshot = <T>(
  annotator: AnyAnnotator | undefined,
  createSource: (annotator: AnyAnnotator) => SnapshotSource<T>,
  fallback: T,
  isEqual: (a: T, b: T) => boolean = Object.is,
  deps: DependencyList = []
): T => {
  const store = useMemo(() => annotator 
    ? createSnapshotStore(createSource(annotator), isEqual)
    : createConstantStore(fallback),
  // `createSource`, `fallback` and `isEqual` are expected to be stable
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [annotator, ...deps]);

  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}
