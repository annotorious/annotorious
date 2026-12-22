import type { Annotation } from '@annotorious/core';
import type { AnyAnnotator } from '../annotorious-provider';
import { useAnnotatorSnapshot, type SnapshotSource } from './use-annotator-snapshot';
import { useResolvedAnnotator } from './use-annotator';

const EMPTY: never[] = [];

const annotationsSource = (anno: AnyAnnotator): SnapshotSource<unknown[]> => ({
  subscribe: onChange => {
    anno.store.observe(onChange, { scope: 'annotations' });
    return () => anno.store.unobserve(onChange);
  },
  read: () => anno.getAnnotations()
});

/**
 * Returns all annotations (in the annotator's external format), and re-renders 
 * when the annotation store changes.
 * 
 * TODO: debounce option, selector support
 */
export const useAnnotations = <E = Annotation>(annotator?: AnyAnnotator): E[] => {
  const anno = useResolvedAnnotator(annotator);
  return useAnnotatorSnapshot(anno, annotationsSource, EMPTY) as E[];
}
