import { useMemo, useSyncExternalStore, type DependencyList } from 'react';
import type { AnyAnnotator } from '@annotorious/core';
import { useAnnotator } from '../use-annotator';

export interface SnapshotSource<T> {

  /** Subscribes to change notifications from a vanilla store. Returns an unsubscribe function. **/
  subscribe(onChange: () => void): () => void;

  /** Reads the current value from the vanilla store. **/
  read(): T;

}

/**
 * useSyncExternalStore requires getSnapshot to return the same reference until
 * the store has actually changed. But vanilla getters often return fresh copies.
 * This store caches the last value, re-reads it only after a change notification,
 * and keeps the previous reference if `isEqual` says nothing has changed.
 * 
 * @param initial the value that the first read is compared against
 */
export const createSnapshotStore = <T>(
  source: SnapshotSource<T>,
  initial: T,
  isEqual: (a: T, b: T) => boolean = Object.is
) => {
  let current = initial;
  let stale = true;

  return {
    subscribe: (onStoreChange: () => void) => {
      // The vanilla store may have changed between render and subscription
      stale = true;

      return source.subscribe(() => {
        stale = true;
        onStoreChange();
      });
    },

    getSnapshot: () => {
      if (stale) {
        const next = source.read();
        if (!isEqual(current, next))
          current = next;

        stale = false;
      }

      return current;
    }
  };
}

/**
 * Bridges a vanilla annotator store into React. Re-renders only 
 * when the value read from the source has actually changed.
 * 
 * @param createSource called once per annotator (and whenever `deps` change)
 * @param fallback returned while no annotator is mounted. Must be stable.
 * @param isEqual must be stable
 */
export const useAnnotatorSnapshot = <T>(
  createSource: (annotator: AnyAnnotator) => SnapshotSource<T>,
  fallback: T,
  isEqual: (a: T, b: T) => boolean = Object.is,
  deps: DependencyList = []
): T => {
  const annotator = useAnnotator<AnyAnnotator>();

  const { subscribe, getSnapshot } = useMemo(() => annotator 
    ? createSnapshotStore(createSource(annotator), fallback, isEqual)
    : { subscribe: () => () => {}, getSnapshot: () => fallback },
  // `createSource`, `fallback` and `isEqual` are expected to be stable
  [annotator, ...deps]);

  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
