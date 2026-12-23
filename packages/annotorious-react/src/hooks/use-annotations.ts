import type { Annotation } from '@annotorious/core';
import type { AnyAnnotator } from '../internal/annotorious-context';
import { useAnnotatorSnapshot, type SnapshotSource } from '../internal/use-annotator-snapshot';
import { debounce } from '../internal/debounce';
import { useAnnotator } from './use-annotator';

const EMPTY: never[] = [];

const createAnnotationsSource = (anno: AnyAnnotator, debounceMs?: number): SnapshotSource<unknown[]> => ({
  subscribe: onChange => {
    const debounced = debounceMs ? debounce(onChange, debounceMs) : undefined;

    const observer = () => (debounced ?? onChange)();
    anno.store.observe(observer, { scope: 'annotations' });

    return () => {
      anno.store.unobserve(observer);
      debounced?.cancel();
    };
  },
  read: () => anno.getAnnotations()
});

/**
 * Returns all annotations, in the annotator's external format. Re-renders
 * on every committed store change (or at most once per `debounce` ms).
 * 
 * The most convenient hook, but O(n) per change: fine for thousands of 
 * annotations, not for very large sets. Use `useAnnotation`, `useSelection`
 * or `useStoreObserver` for those.
 * 
 * TODO: cache serialized annotations by internal object identity
 */
export const useAnnotations = <E = Annotation>(debounce?: number): E[] => {
  const anno = useAnnotator();

  return useAnnotatorSnapshot(
    anno, 
    a => createAnnotationsSource(a, debounce), 
    EMPTY, 
    Object.is, 
    [debounce]
  ) as E[];
}
